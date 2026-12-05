import { getAISettings } from './settings-storage';
import { getSystemConfig } from '@/lib/admin/config-actions';
import { logAiUsage } from '@/lib/cloudflare/admin-metrics';

export interface AIMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface StreamCallback {
  onToken: (token: string) => void;
  onComplete: () => void;
  onError: (error: string) => void;
}

const GEMINI_CHAT_MODEL = 'gemini-2.5-flash';
const OPENAI_CHAT_MODEL = 'gpt-4o-mini';
const CLAUDE_CHAT_MODEL = 'claude-sonnet-4-20250514';

/**
 * Main AI client that enforces admin kill switch, routes to the configured provider,
 * streams tokens back to the UI, and logs usage telemetry to Cloudflare D1.
 */
export async function generateAIResponse(
  _userId: string,
  messages: AIMessage[],
  callbacks: StreamCallback
): Promise<void> {
  const startMs = Date.now();
  const inputChars = messages.reduce((acc, m) => acc + (m.content?.length || 0), 0);
  let activeProvider = 'gemini';
  let activeModel = GEMINI_CHAT_MODEL;

  const trackSuccess = (outputChars: number) => {
    void logAiUsage({
      provider: activeProvider,
      model: activeModel,
      action: 'chat',
      inputChars,
      outputChars,
      latencyMs: Date.now() - startMs,
      status: 'success',
    });
    callbacks.onComplete();
  };

  const trackError = (errMsg: string) => {
    void logAiUsage({
      provider: activeProvider,
      model: activeModel,
      action: 'chat',
      inputChars,
      outputChars: 0,
      latencyMs: Date.now() - startMs,
      status: 'error',
      errorMessage: errMsg,
    });
    callbacks.onError(errMsg);
  };

  try {
    const config = await getSystemConfig();
    if (config.aiEnabled === false) {
      trackError('AI Spiritual Guide is currently paused by an administrator.');
      return;
    }

    const settings = await getAISettings(_userId);
    if (!settings || !settings.apiKey) {
      trackError('No API key configured. Please add your Gemini, OpenAI, or Claude key in Settings -> AI.');
      return;
    }

    activeProvider = settings.provider;

    switch (settings.provider) {
      case 'gemini':
        activeModel = GEMINI_CHAT_MODEL;
        await generateWithGeminiSSE(settings.apiKey, messages, callbacks.onToken, trackSuccess, trackError);
        break;
      case 'openai':
        activeModel = OPENAI_CHAT_MODEL;
        await generateWithOpenAI(settings.apiKey, messages, callbacks.onToken, trackSuccess, trackError);
        break;
      case 'claude':
        activeModel = CLAUDE_CHAT_MODEL;
        await generateWithClaude(settings.apiKey, messages, callbacks.onToken, trackSuccess, trackError);
        break;
      default:
        trackError('Unknown AI provider');
    }
  } catch (error: any) {
    console.error('AI generation error:', error);
    trackError(error?.message || 'Failed to generate response');
  }
}

async function generateWithGeminiSSE(
  apiKey: string,
  messages: AIMessage[],
  onToken: (token: string) => void,
  onDone: (outputChars: number) => void,
  onFail: (err: string) => void
): Promise<void> {
  try {
    const systemMsg = messages.find((m) => m.role === 'system')?.content;
    const contents = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_CHAT_MODEL}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey.trim())}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(systemMsg ? { systemInstruction: { parts: [{ text: systemMsg }] } } : {}),
        contents,
      }),
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody?.error?.message || `Gemini HTTP ${res.status}`);
    }

    if (!res.body) {
      throw new Error('Empty response stream from Gemini');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let outputChars = 0;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr || jsonStr === '[DONE]') continue;
        try {
          const parsed = JSON.parse(jsonStr);
          const parts = parsed?.candidates?.[0]?.content?.parts || [];
          for (const part of parts) {
            if (part?.text) {
              outputChars += part.text.length;
              onToken(part.text);
            }
          }
        } catch {
          // Ignore partial SSE JSON frame
        }
      }
    }

    onDone(outputChars);
  } catch (error: any) {
    onFail(error?.message || 'Gemini API error');
  }
}

async function generateWithOpenAI(
  apiKey: string,
  messages: AIMessage[],
  onToken: (token: string) => void,
  onDone: (outputChars: number) => void,
  onFail: (err: string) => void
): Promise<void> {
  try {
    const OpenAI = (await import('openai')).default;
    const openai = new OpenAI({
      apiKey: apiKey.trim(),
      dangerouslyAllowBrowser: true,
    });

    const stream = await openai.chat.completions.create({
      model: OPENAI_CHAT_MODEL,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      stream: true,
    });

    let outputChars = 0;
    for await (const chunk of stream) {
      const text = chunk.choices[0]?.delta?.content || '';
      if (text) {
        outputChars += text.length;
        onToken(text);
      }
    }

    onDone(outputChars);
  } catch (error: any) {
    onFail(error?.message || 'OpenAI API error');
  }
}

async function generateWithClaude(
  apiKey: string,
  messages: AIMessage[],
  onToken: (token: string) => void,
  onDone: (outputChars: number) => void,
  onFail: (err: string) => void
): Promise<void> {
  try {
    const Anthropic = (await import('@anthropic-ai/sdk')).default;
    const client = new Anthropic({
      apiKey: apiKey.trim(),
      dangerouslyAllowBrowser: true,
    });

    const systemMsg = messages.find((m) => m.role === 'system')?.content;
    const chatMessages = messages
      .filter((m): m is { role: 'user' | 'assistant'; content: string } => m.role !== 'system')
      .map((m) => ({ role: m.role, content: m.content }));

    const stream = await client.messages.create({
      model: CLAUDE_CHAT_MODEL,
      max_tokens: 1024,
      ...(systemMsg ? { system: systemMsg } : {}),
      messages: chatMessages,
      stream: true,
    });

    let outputChars = 0;
    for await (const event of stream) {
      if (event.type === 'content_block_delta' && 'delta' in event && 'text' in event.delta) {
        outputChars += event.delta.text.length;
        onToken(event.delta.text);
      }
    }

    onDone(outputChars);
  } catch (error: any) {
    onFail(error?.message || 'Claude API error');
  }
}
