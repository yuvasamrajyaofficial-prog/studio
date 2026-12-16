import type { AuthUser, Env } from './types';
import { HttpError } from './utils';

const GOOGLE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

interface JwkResponse {
  keys: Array<JsonWebKey & { kid?: string; alg?: string; use?: string }>;
}

interface JwtHeader {
  alg?: string;
  kid?: string;
  typ?: string;
}

interface FirebaseJwtPayload {
  iss?: string;
  aud?: string;
  sub?: string;
  user_id?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
  exp?: number;
  iat?: number;
  auth_time?: number;
}

function base64UrlToUint8Array(base64Url: string): Uint8Array {
  const padding = '='.repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const bytes = base64UrlToUint8Array(segment);
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text) as T;
}

async function getGoogleJwks(env: Env, forceRefresh = false): Promise<JwkResponse['keys']> {
  const cacheKey = 'firebase:jwks:v1';
  if (!forceRefresh) {
    const cached = (await env.KV.get(cacheKey, 'json')) as JwkResponse['keys'] | null;
    if (cached && Array.isArray(cached) && cached.length > 0) {
      return cached;
    }
  }

  const response = await fetch(GOOGLE_JWKS_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch Firebase JWKs: ${response.status}`);
  }
  const data = (await response.json()) as JwkResponse;
  const keys = data.keys || [];
  if (keys.length > 0) {
    await env.KV.put(cacheKey, JSON.stringify(keys), { expirationTtl: 3600 });
  }
  return keys;
}

/**
 * Verifies a Firebase Auth ID token (RS256) using Web Crypto API and returns the authenticated user.
 */
export async function verifyFirebaseToken(request: Request, env: Env): Promise<AuthUser | null> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header: JwtHeader;
  let payload: FirebaseJwtPayload;
  try {
    header = decodeBase64UrlJson<JwtHeader>(headerB64);
    payload = decodeBase64UrlJson<FirebaseJwtPayload>(payloadB64);
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || !header.kid) {
    return null;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp <= nowSec) {
    return null;
  }
  if (!payload.iat || payload.iat > nowSec + 300) {
    return null;
  }
  if (payload.aud !== env.FIREBASE_PROJECT_ID) {
    return null;
  }
  if (payload.iss !== `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`) {
    return null;
  }

  const uid = payload.sub || payload.user_id;
  if (!uid) {
    return null;
  }

  let keys = await getGoogleJwks(env);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await getGoogleJwks(env, true);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) {
    return null;
  }

  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );

  const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signatureBytes = base64UrlToUint8Array(signatureB64);

  const isValid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    signatureBytes,
    signingInput
  );

  if (!isValid) {
    return null;
  }

  return {
    uid,
    email: payload.email || '',
    emailVerified: payload.email_verified === true,
    name: payload.name,
    picture: payload.picture,
  };
}

/** True when the email is in ADMIN_EMAIL. Callers must only pass a VERIFIED email (see isUserAdmin). */
export function isConfiguredAdminEmail(email: string | undefined, env: Env): boolean {
  if (!email || !env.ADMIN_EMAIL) return false;
  const target = email.trim().toLowerCase();
  return env.ADMIN_EMAIL.split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(target);
}

/** Admin by configured email: only for tokens whose email Google/Firebase has verified. */
export function isVerifiedAdminEmail(user: AuthUser, env: Env): boolean {
  return user.emailVerified && isConfiguredAdminEmail(user.email, env);
}

/**
 * The single source of truth for admin rights. Route guards and the profile endpoint
 * (which the UI reads) both derive from this function.
 */
export async function isUserAdmin(user: AuthUser, env: Env): Promise<boolean> {
  if (isVerifiedAdminEmail(user, env)) {
    return true;
  }
  const row = await env.DB.prepare('SELECT role, is_admin FROM users WHERE uid = ?')
    .bind(user.uid)
    .first<{ role?: string; is_admin?: number }>();
  return row?.role === 'admin' || row?.is_admin === 1;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Suspended accounts may still read, export their data and delete their own account,
 * but cannot create or change anything else. Throws 403 ACCOUNT_SUSPENDED.
 */
export async function assertAccountMayWrite(user: AuthUser, env: Env, method: string, path: string): Promise<void> {
  if (!MUTATING_METHODS.has(method)) return;
  if (method === 'DELETE' && path === `/api/users/${encodeURIComponent(user.uid)}`) return;
  const row = await env.DB.prepare('SELECT status FROM users WHERE uid = ?')
    .bind(user.uid)
    .first<{ status?: string }>();
  if (row?.status === 'suspended') {
    throw new HttpError(403, 'This account is suspended', 'ACCOUNT_SUSPENDED');
  }
}
