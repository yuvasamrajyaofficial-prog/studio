/**
 * Encryption at rest for users' AI provider API keys.
 *
 * - Key material: the AI_KEY_ENCRYPTION_SECRET Worker secret (never in the client bundle or D1),
 *   stretched with HKDF-SHA256 into an AES-256-GCM key.
 * - Each ciphertext is bound to its owner via AES-GCM additional data (the uid), so a value
 *   copied into another user's row fails to decrypt.
 * - Stored format: "v2:" + base64(iv[12] || ciphertext+tag). Values without the prefix are
 *   legacy client-side ciphertexts that only the browser can read (see settings-storage.ts).
 */
import { HttpError } from './utils';

export const SEALED_PREFIX = 'v2:';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function requireSecret(secret: string | undefined): string {
  if (!secret || secret.length < 32) {
    throw new HttpError(
      503,
      'API key storage is not configured on the server. Set the AI_KEY_ENCRYPTION_SECRET secret (32+ characters).',
      'NOT_CONFIGURED'
    );
  }
  return secret;
}

async function deriveKey(secret: string): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', encoder.encode(secret), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: encoder.encode('malola/ai-provider-key/v2'), info: encoder.encode('aes-gcm') },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function sealApiKey(plainKey: string, uid: string, secret: string | undefined): Promise<string> {
  const key = await deriveKey(requireSecret(secret));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(uid) }, key, encoder.encode(plainKey))
  );
  const combined = new Uint8Array(iv.length + ciphertext.length);
  combined.set(iv, 0);
  combined.set(ciphertext, iv.length);
  return SEALED_PREFIX + toBase64(combined);
}

export async function openApiKey(sealed: string, uid: string, secret: string | undefined): Promise<string> {
  if (!sealed.startsWith(SEALED_PREFIX)) throw new Error('Not a sealed value');
  const key = await deriveKey(requireSecret(secret));
  const combined = fromBase64(sealed.slice(SEALED_PREFIX.length));
  const iv = combined.slice(0, 12);
  const ciphertext = combined.slice(12);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(uid) }, key, ciphertext);
  return decoder.decode(plain);
}
