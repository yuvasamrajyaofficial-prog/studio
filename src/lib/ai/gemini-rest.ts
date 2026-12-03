const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType?: string;
    data?: string;
  };
}

interface GeminiGenerateOptions {
  model: string;
  prompt: string;
  responseMimeType?: string;
  generationConfig?: Record<string, unknown>;
}

/**
 * Resolves a server-side Gemini API key from environment variables.
 */
export function getServerGeminiApiKey(): string | null {
  const key =
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_GENAI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    '';
  return key.trim() || null;
}

/**
 * Calls Gemini REST generateContent without Node-only or dynamic-eval dependencies (Workers-safe).
 */
export async function callGeminiGenerateContent(options: GeminiGenerateOptions): Promise<{
  text: string | null;
  parts: GeminiPart[];
}> {
  const apiKey = getServerGeminiApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(options.model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const generationConfig: Record<string, unknown> = {
    ...(options.generationConfig || {}),
    ...(options.responseMimeType ? { responseMimeType: options.responseMimeType } : {}),
  };

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: options.prompt }] }],
      ...(Object.keys(generationConfig).length > 0 ? { generationConfig } : {}),
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Gemini API HTTP ${response.status}: ${errText || response.statusText}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: GeminiPart[] } }>;
  };

  const parts = data.candidates?.[0]?.content?.parts || [];
  const text =
    parts
      .map((part) => part.text || '')
      .join('')
      .trim() || null;

  return { text, parts };
}

function decodeBase64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function encodeBytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Wraps raw signed 16-bit linear PCM bytes in a standard RIFF/WAV header for browser playback.
 */
export function pcm16Base64ToWavDataUri(
  pcmBase64: string,
  sampleRate = 24000,
  channels = 1,
  bitsPerSample = 16
): string {
  const pcmBytes = decodeBase64ToBytes(pcmBase64);
  const blockAlign = (channels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const headerSize = 44;
  const wavBytes = new Uint8Array(headerSize + pcmBytes.length);
  const view = new DataView(wavBytes.buffer);

  const writeAscii = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytes.length, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM subchunk size
  view.setUint16(20, 1, true); // AudioFormat = 1 (PCM)
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(36, 'data');
  view.setUint32(40, pcmBytes.length, true);
  wavBytes.set(pcmBytes, headerSize);

  return `data:audio/wav;base64,${encodeBytesToBase64(wavBytes)}`;
}
