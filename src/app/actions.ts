'use server';

import {
  SummarizeScriptureInputSchema,
  SummarizeScriptureOutputSchema,
  TranslateTextInputSchema,
  type SummarizeScriptureInput,
  type TranslateTextInput,
} from '@/ai/schemas';
import {
  callGeminiGenerateContent,
  getServerGeminiApiKey,
  pcm16Base64ToWavDataUri,
} from '@/lib/ai/gemini-rest';
import { getCloudflareApiBase } from '@/lib/cloudflare/client';
import { z } from 'zod';

const EmotionResultSchema = z.object({
  title: z.string(),
  tradition: z.string(),
  verse: z.string(),
  verseRef: z.string(),
  reason: z.string(),
  yuga: z.string(),
});

const EmotionSearchOutputSchema = z.object({
  results: z.array(EmotionResultSchema).min(1).max(5),
  emotionSummary: z.string(),
});

function parseJsonSafe(raw: string | null): unknown {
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

export async function getScriptureSummaryAction(input: SummarizeScriptureInput) {
  try {
    const validatedInput = SummarizeScriptureInputSchema.parse(input);

    if (!getServerGeminiApiKey()) {
      return {
        error: 'Server AI key is not configured yet. Please configure your own AI key in Settings -> AI.',
        summary: null,
        biasContext: null,
      };
    }

    let scriptureContent = validatedInput.scriptureContent;
    const pathMatch = validatedInput.pageContext?.path?.match(/\/scriptures\/([^/]+)/);
    if (pathMatch?.[1]) {
      try {
        const apiBase = getCloudflareApiBase();
        const res = await fetch(
          `${apiBase}/api/scriptures/${encodeURIComponent(pathMatch[1])}?withContent=1`
        );
        if (res.ok) {
          const data = (await res.json()) as {
            scripture?: { title?: { en?: string }; author?: string; category?: string };
            verses?: Array<{ number: number; translations?: { en?: string }; meaning?: string }>;
          };
          const title = data.scripture?.title?.en || pathMatch[1];
          const verseSample = (data.verses || [])
            .slice(0, 6)
            .map((v) => `Verse ${v.number}: ${v.translations?.en || ''} (${v.meaning || ''})`)
            .join('\n');
          if (verseSample) {
            scriptureContent = `Context from ${title}:\n${verseSample}\n\nUser Query: ${scriptureContent}`;
          }
        }
      } catch {
        // Proceed with user-supplied content
      }
    }

    const userLines = [
      validatedInput.userContext?.name ? `Name: ${validatedInput.userContext.name}` : '',
      validatedInput.userContext?.soulId ? `Soul ID: ${validatedInput.userContext.soulId}` : '',
      validatedInput.userContext?.interests?.length
        ? `Interests: ${validatedInput.userContext.interests.join(', ')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    const pageLines = [
      validatedInput.pageContext?.path ? `Current Page: ${validatedInput.pageContext.path}` : '',
      validatedInput.pageContext?.title ? `Page Title: ${validatedInput.pageContext.title}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const prompt = `You are an expert in ancient scriptures and spiritual wisdom. Provide a concise summary or answer tailored to the selected era and category, plus thoughtful bias/context notes.

${userLines ? `User Context:\n${userLines}\n` : ''}${pageLines ? `Page Context:\n${pageLines}\n` : ''}Scripture Content / User Query: ${scriptureContent}
Era: ${validatedInput.era}
Category: ${validatedInput.category}

Return JSON matching:
{
  "summary": "Your concise summary or answer here",
  "biasContext": "Your historical/philosophical perspective and bias analysis here"
}`;

    const { text } = await callGeminiGenerateContent({
      model: 'gemini-2.5-flash',
      prompt,
      responseMimeType: 'application/json',
    });

    const parsed = SummarizeScriptureOutputSchema.safeParse(parseJsonSafe(text));
    if (!parsed.success) {
      return {
        error: 'The AI failed to generate a valid summary. Please try again.',
        summary: null,
        biasContext: null,
      };
    }

    return {
      error: null,
      summary: parsed.data.summary,
      biasContext: parsed.data.biasContext,
    };
  } catch (error) {
    console.error('Error in getScriptureSummaryAction:', error);

    if (error instanceof z.ZodError) {
      return {
        error: 'Invalid input provided. Please refresh and try again.',
        summary: null,
        biasContext: null,
      };
    }

    return {
      error: 'An unexpected error occurred while generating the summary.',
      summary: null,
      biasContext: null,
    };
  }
}

export async function translateTextAction(input: TranslateTextInput) {
  try {
    const validatedInput = TranslateTextInputSchema.parse(input);

    if (!getServerGeminiApiKey()) {
      return {
        error: 'Server AI key is not configured yet.',
        translatedText: null,
      };
    }

    const prompt = `Translate the following text from ${validatedInput.sourceLang} to ${validatedInput.targetLang}.\n\nInput Text:\n${validatedInput.text}\n\nOnly return the translated text, with no additional commentary or explanations.`;
    const { text } = await callGeminiGenerateContent({
      model: 'gemini-2.5-flash',
      prompt,
    });

    if (!text) {
      return {
        error: 'The AI failed to generate a valid translation.',
        translatedText: null,
      };
    }

    return { error: null, translatedText: text };
  } catch (error) {
    console.error('Error in translateTextAction:', error);

    if (error instanceof z.ZodError) {
      return {
        error: 'Invalid input provided for translation.',
        translatedText: null,
      };
    }

    return {
      error: 'An unexpected error occurred while translating the text.',
      translatedText: null,
    };
  }
}

export async function emotionSearchAction(query: string) {
  try {
    if (!query || query.trim().length === 0) {
      return { error: 'Please enter a feeling or situation.', data: null };
    }

    if (!getServerGeminiApiKey()) {
      return {
        error: 'Server AI key is not configured yet. Please try keyword search or configure GEMINI_API_KEY.',
        data: null,
      };
    }

    const prompt = `You are MALOLA — a wise, compassionate guide drawing from 5,000 years of universal wisdom across all human civilizations.

A seeker has come to you with this feeling or situation:
"${query.trim().slice(0, 500)}"

Your task:
1. Acknowledge their emotional state with empathy (2-3 sentences).
2. Find 3 to 5 passages from world scriptures (Vedic, Buddhist, Stoic, Taoist, Biblical, Quranic, Indigenous, etc.) that speak directly to this emotion.
3. For each passage, provide: title, tradition, verse (translated to English), verseRef, reason, and yuga ("satya", "treta", "dwapara", or "kali").

Return JSON matching:
{
  "emotionSummary": "...",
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

    const { text } = await callGeminiGenerateContent({
      model: 'gemini-2.5-flash',
      prompt,
      responseMimeType: 'application/json',
    });

    const parsed = EmotionSearchOutputSchema.safeParse(parseJsonSafe(text));
    if (!parsed.success) {
      return {
        error: 'Unable to search scriptures right now. Please try again.',
        data: null,
      };
    }

    return { error: null, data: parsed.data };
  } catch (error) {
    console.error('Error in emotionSearchAction:', error);
    return {
      error: 'Unable to search scriptures right now. Please try again.',
      data: null,
    };
  }
}

export async function generateVerseAudioAction(text: string) {
  try {
    if (!text || text.trim().length === 0) {
      return { error: 'No text provided for narration.', audio: null };
    }

    if (!getServerGeminiApiKey()) {
      return {
        error: 'Server AI audio narration requires GEMINI_API_KEY configuration.',
        audio: null,
      };
    }

    const truncated = text.trim().slice(0, 1000);
    const { parts } = await callGeminiGenerateContent({
      model: 'gemini-2.5-flash-preview-tts',
      prompt: truncated,
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Algenib' },
          },
        },
      },
    });

    const inlineAudio = parts.find((p) => p.inlineData?.data)?.inlineData;
    if (!inlineAudio?.data) {
      return { error: 'Audio narration was not returned by the model.', audio: null };
    }

    const mimeType = inlineAudio.mimeType || '';
    const audio = mimeType.includes('wav')
      ? `data:${mimeType};base64,${inlineAudio.data}`
      : pcm16Base64ToWavDataUri(inlineAudio.data);

    return { error: null, audio };
  } catch (error) {
    console.error('Error in generateVerseAudioAction:', error);
    return {
      error: 'Unable to generate audio narration right now.',
      audio: null,
    };
  }
}
