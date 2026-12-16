import { cfFetch } from '@/lib/cloudflare/client';

export type Provider = 'gemini' | 'openai' | 'claude';

export interface AISettings {
  provider: Provider;
  apiKey: string;
  isValid: boolean;
  lastTested?: Date;
}

/**
 * Legacy (pre-v2) key handling.
 *
 * Keys used to be "encrypted" in the browser with a key derived from the user's uid and a salt
 * that ships in this bundle, so anyone with the database could decrypt them. Keys are now sealed
 * by the API with a server-only secret. The code below is kept only to read legacy values once,
 * so they can be re-saved in the new format. Do not use it to store anything new.
 */
const ENCRYPTION_ALGORITHM = 'AES-GCM';
const SALT = 'malola-cosmic-salt-2026';

async function getCryptoKey(userId: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  
  // Create a base key material from user ID and salt
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(userId + SALT),
    'PBKDF2',
    false,
    ['deriveBits', 'deriveKey']
  );

  // Derive an AES-GCM key
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: enc.encode(SALT),
      iterations: 100000,
      hash: 'SHA-256'
    },
    keyMaterial,
    { name: ENCRYPTION_ALGORITHM, length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

async function decryptLegacyKey(encrypted: string, userId: string): Promise<string> {
  if (!encrypted) return encrypted;

  try {
    // Check if it's the basic fallback encoding
    if (encrypted.startsWith('b64::')) {
       return atob(encrypted.replace('b64::', ''));
    }
    // Check for legacy encoding (just pure base64 without our new scheme length)
    // A secure base64 string will be much longer. If not AES, fallback to old way.
    
    const combined = new Uint8Array(
      atob(encrypted).split('').map(char => char.charCodeAt(0))
    );

    if (combined.length < 12) {
        // Likely legacy base64 encoding from before migration
        return atob(encrypted);
    }

    const iv = combined.slice(0, 12);
    const data = combined.slice(12);
    const cryptoKey = await getCryptoKey(userId);

    const decrypted = await crypto.subtle.decrypt(
      { name: ENCRYPTION_ALGORITHM, iv },
      cryptoKey,
      data
    );

    const dec = new TextDecoder();
    return dec.decode(decrypted);
  } catch (err) {
    console.warn('Failed to decrypt as AES, attempting legacy fallback:', err);
    try {
      return atob(encrypted); // Try legacy plain base64
    } catch {
      return encrypted;
    }
  }
}

/**
 * Save AI settings. The key travels over HTTPS and is sealed by the API with a server-only
 * secret (AES-256-GCM, bound to this user); it is never stored in plaintext.
 */
export async function saveAISettings(
  _userId: string,
  settings: AISettings
): Promise<void> {
  await cfFetch('/api/ai-settings', {
    method: 'POST',
    body: {
      provider: settings.provider,
      apiKey: settings.apiKey.trim(),
      isValid: settings.isValid,
    },
    requireAuth: true,
  });
}

interface StoredSettingsResponse {
  settings: {
    provider: Provider;
    isValid: boolean;
    lastTested?: string | null;
    /** Present for server-sealed keys (null if the key must be re-entered). */
    apiKey?: string | null;
    needsReentry?: boolean;
    /** Present for legacy client-encrypted keys. */
    encryptedApiKey?: string;
    legacy?: boolean;
  } | null;
}

/**
 * Get AI settings. Legacy client-encrypted keys are decrypted here once and immediately
 * re-saved in the sealed format.
 */
export async function getAISettings(userId: string): Promise<AISettings | null> {
  try {
    const res = await cfFetch<StoredSettingsResponse>('/api/ai-settings', { requireAuth: true });
    const stored = res.settings;
    if (!stored) return null;

    let apiKey = stored.apiKey ?? null;
    if (!apiKey && stored.legacy && stored.encryptedApiKey) {
      apiKey = await decryptLegacyKey(stored.encryptedApiKey, userId);
      if (apiKey) {
        // Best effort: if the server can't seal yet (secret not configured) we retry next load.
        void saveAISettings(userId, { provider: stored.provider, apiKey, isValid: stored.isValid }).catch(
          (err) => console.warn('Could not migrate legacy AI key to sealed storage:', err)
        );
      }
    }
    if (!apiKey) return null;

    return {
      provider: stored.provider,
      apiKey,
      isValid: stored.isValid,
      lastTested: stored.lastTested ? new Date(stored.lastTested) : undefined,
    };
  } catch (error) {
    console.error('Failed to get AI settings from Cloudflare:', error);
    return null;
  }
}

/**
 * Test API key validity
 */
export async function testAPIKey(
  provider: Provider,
  apiKey: string
): Promise<{ success: boolean; message: string }> {
  try {
    if (provider === 'gemini') {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey.trim())}`
      );
      if (response.ok) {
        return { success: true, message: 'Gemini API key is valid!' };
      }
      const errJson = await response.json().catch(() => ({}));
      return {
        success: false,
        message: errJson?.error?.message || 'Invalid Gemini API key',
      };
    } else if (provider === 'openai') {
      const response = await fetch('https://api.openai.com/v1/models', {
        headers: {
          Authorization: `Bearer ${apiKey.trim()}`,
        },
      });
      if (response.ok) {
        return { success: true, message: 'OpenAI API key is valid!' };
      }
      return { success: false, message: 'Invalid OpenAI API key' };
    } else if (provider === 'claude') {
      const response = await fetch('https://api.anthropic.com/v1/models', {
        headers: {
          'x-api-key': apiKey.trim(),
          'anthropic-version': '2023-06-01',
        },
      });
      if (response.ok) {
        return { success: true, message: 'Claude API key is valid!' };
      }
      return { success: false, message: 'Invalid Claude API key' };
    }
    
    return { success: false, message: 'Unknown provider' };
  } catch (error: any) {
    console.error('API key test error:', error);
    return {
      success: false,
      message: error.message || 'Failed to test API key',
    };
  }
}

/**
 * Delete AI settings in Cloudflare D1
 */
export async function deleteAISettings(_userId: string): Promise<void> {
  await cfFetch('/api/ai-settings', {
    method: 'DELETE',
    requireAuth: true,
  });
}
