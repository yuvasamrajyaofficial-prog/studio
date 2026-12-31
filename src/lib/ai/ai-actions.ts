import type { SummarizeScriptureInput, TranslateTextInput } from '@/ai/schemas';
import { getAISettings } from '@/lib/ai/settings-storage';
import { pcm16Base64ToWavDataUri, type GeminiPart } from '@/lib/ai/gemini-rest';
import { getCloudflareApiBase } from '@/lib/cloudflare/client';
import { logAiUsage } from '@/lib/cloudflare/admin-metrics';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

function parseJsonSafe(raw: string | null): any {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

async function resolveCurrentUid(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  try {
    const { auth } = await import('@/lib/firebase/config');
    return auth?.currentUser?.uid || null;
  } catch {
    return null;
  }
}

async function runTextPrompt(
  prompt: string,
  action: string,
  jsonMode = false
): Promise<{ text: string | null; error: string | null }> {
  const uid = await resolveCurrentUid();
  if (!uid) {
    return {
      text: null,
      error: 'Please sign in and add your API key in Settings -> AI to use AI insights.',
    };
  }

  const settings = await getAISettings(uid);
  if (!settings?.apiKey) {
    return {
      text: null,
      error: 'Please configure your Gemini, OpenAI, or Claude API key in Settings -> AI.',
    };
  }

  const startMs = Date.now();
  try {
    let text: string | null = null;
    if (settings.provider === 'gemini') {
      const endpoint = `${GEMINI_API_BASE}/gemini-2.5-flash:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          ...(jsonMode ? { generationConfig: { responseMimeType: 'application/json' } } : {}),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message || `Gemini HTTP ${res.status}`);
      }
      const data = (await res.json()) as { candidates?: Array<{ content?: { parts?: GeminiPart[] } }> };
      text =
        data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || '')
          .join('')
          .trim() || null;
    } else if (settings.provider === 'openai') {
      const OpenAI = (await import('openai')).default;
      const client = new OpenAI({ apiKey: settings.apiKey.trim(), dangerouslyAllowBrowser: true });
      const comp = await client.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      });
      text = comp.choices[0]?.message?.content?.trim() || null;
    } else if (settings.provider === 'claude') {
      const Anthropic = (await import('@anthropic-ai/sdk')).default;
      const client = new Anthropic({ apiKey: settings.apiKey.trim(), dangerouslyAllowBrowser: true });
      const msg = await client.messages.create({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1024,
        messages: [{ role: 'user', content: prompt }],
      });
      const firstBlock = msg.content.find((b) => b.type === 'text');
      text = firstBlock && 'text' in firstBlock ? firstBlock.text.trim() : null;
    }

    void logAiUsage({
      provider: settings.provider,
      model:
        settings.provider === 'gemini'
          ? 'gemini-2.5-flash'
          : settings.provider === 'openai'
            ? 'gpt-4o-mini'
            : 'claude-sonnet-4-20250514',
      action,
      inputChars: prompt.length,
      outputChars: text?.length || 0,
      latencyMs: Date.now() - startMs,
      status: 'success',
    });

    return { text, error: null };
  } catch (err: any) {
    void logAiUsage({
      provider: settings.provider,
      model: settings.provider,
      action,
      inputChars: prompt.length,
      outputChars: 0,
      latencyMs: Date.now() - startMs,
      status: 'error',
      errorMessage: err?.message || 'AI action failed',
    });
    return { text: null, error: err?.message || 'AI request failed.' };
  }
}

export async function getScriptureSummaryAction(input: SummarizeScriptureInput) {
  let scriptureContent = input.scriptureContent;
  const rawPath = input.pageContext?.path || '';
  let scriptureId: string | null = null;
  if (rawPath.startsWith('/scriptures/view')) {
    const qIdx = rawPath.indexOf('?');
    if (qIdx >= 0) {
      scriptureId = new URLSearchParams(rawPath.slice(qIdx + 1)).get('id');
    }
  } else {
    const pathMatch = rawPath.match(/\/scriptures\/([^/?#]+)/);
    if (pathMatch?.[1] && pathMatch[1] !== 'view') {
      scriptureId = pathMatch[1];
    }
  }
  if (scriptureId) {
    try {
      const res = await fetch(
        `${getCloudflareApiBase()}/api/scriptures/${encodeURIComponent(scriptureId)}?withContent=1`
      );
      if (res.ok) {
        const data = (await res.json()) as {
          scripture?: { title?: { en?: string } };
          verses?: Array<{ number: number; translations?: { en?: string }; meaning?: string }>;
        };
        const title = data.scripture?.title?.en || scriptureId;
        const verseSample = (data.verses || [])
          .slice(0, 6)
          .map((v) => `Verse ${v.number}: ${v.translations?.en || ''} (${v.meaning || ''})`)
          .join('\n');
        if (verseSample) {
          scriptureContent = `Context from ${title}:\n${verseSample}\n\nUser Query: ${scriptureContent}`;
        }
      }
    } catch {
      // Proceed with input content
    }
  }

  const userLines = [
    input.userContext?.name ? `Name: ${input.userContext.name}` : '',
    input.userContext?.soulId ? `Soul ID: ${input.userContext.soulId}` : '',
    input.userContext?.interests?.length
      ? `Interests: ${input.userContext.interests.join(', ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const prompt = `You are an expert in ancient scriptures and spiritual wisdom. Provide a concise summary or answer tailored to the selected era and category, plus thoughtful bias/context notes.

${userLines ? `User Context:\n${userLines}\n` : ''}Scripture Content / User Query: ${scriptureContent}
Era: ${input.era}
Category: ${input.category}

Return strictly valid JSON:
{
  "summary": "Your concise summary or answer here",
  "biasContext": "Your historical/philosophical perspective and bias analysis here"
}`;

  const { text, error } = await runTextPrompt(prompt, 'summary', true);
  if (error) return { error, summary: null, biasContext: null };

  const parsed = parseJsonSafe(text);
  if (!parsed?.summary) {
    return {
      error: 'The AI failed to generate a valid summary. Please try again.',
      summary: null,
      biasContext: null,
    };
  }
  return {
    error: null,
    summary: String(parsed.summary),
    biasContext: String(parsed.biasContext || ''),
  };
}

export async function translateTextAction(input: TranslateTextInput) {
  const prompt = `Translate the following text from ${input.sourceLang} to ${input.targetLang}.\n\nInput Text:\n${input.text}\n\nOnly return the translated text, with no additional commentary.`;
  const { text, error } = await runTextPrompt(prompt, 'translate', false);
  if (error || !text) {
    return { error: error || 'Translation failed.', translatedText: null };
  }
  return { error: null, translatedText: text };
}

export async function emotionSearchAction(query: string) {
  if (!query?.trim()) {
    return { error: 'Please enter a feeling or situation.', data: null };
  }

  const prompt = `You are MALOLA — a wise, compassionate guide drawing from 5,000 years of universal wisdom across all human civilizations.

A seeker has come with this feeling or situation:
"${query.trim().slice(0, 500)}"

Return strictly valid JSON:
{
  "emotionSummary": "2-3 empathetic sentences",
  "results": [
    {
      "title": "...",
      "tradition": "...",
      "verse": "...",
      "verseRef": "...",
      "reason": "...",
      "yuga": "kali"
    }
  ]
}`;

  const { text, error } = await runTextPrompt(prompt, 'emotion_search', true);
  if (error) return { error, data: null };

  const parsed = parseJsonSafe(text);
  if (!parsed?.results || !Array.isArray(parsed.results) || !parsed?.emotionSummary) {
    return { error: 'Unable to parse spiritual recommendations. Please try again.', data: null };
  }
  return { error: null, data: parsed };
}

export async function generateVerseAudioAction(text: string) {
  if (!text?.trim()) {
    return { error: 'No text provided for narration.', audio: null };
  }

  const uid = await resolveCurrentUid();
  if (!uid) {
    return { error: 'Sign in and configure a Gemini API key in Settings -> AI for voice narration.', audio: null };
  }

  const settings = await getAISettings(uid);
  if (!settings?.apiKey || settings.provider !== 'gemini') {
    return { error: 'Audio synthesis uses a Gemini API key in Settings -> AI.', audio: null };
  }

  try {
    const endpoint = `${GEMINI_API_BASE}/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: text.trim().slice(0, 1000) }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Algenib' } },
          },
        },
      }),
    });

    if (!res.ok) {
      return { error: `Audio generation HTTP ${res.status}`, audio: null };
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: GeminiPart[] } }>;
    };
    const parts = data.candidates?.[0]?.content?.parts || [];
    const inlineAudio = parts.find((p) => p.inlineData?.data)?.inlineData;
    if (!inlineAudio?.data) {
      return { error: 'Audio narration was not returned by Gemini.', audio: null };
    }

    const mime = inlineAudio.mimeType || '';
    const audio = mime.includes('wav')
      ? `data:${mime};base64,${inlineAudio.data}`
      : pcm16Base64ToWavDataUri(inlineAudio.data);
    return { error: null, audio };
  } catch {
    return { error: 'Unable to generate audio narration right now.', audio: null };
  }
}
