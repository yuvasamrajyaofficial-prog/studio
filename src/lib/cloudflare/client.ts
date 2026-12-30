const DEFAULT_API_BASE =
  process.env.NEXT_PUBLIC_CLOUDFLARE_API_URL ||
  process.env.CLOUDFLARE_API_URL ||
  'https://malola-api.yuvasamrajyaofficial.workers.dev';

interface CacheEntry {
  data: unknown;
  expiresAt: number;
}

const MEMORY_CACHE = new Map<string, CacheEntry>();
const INFLIGHT_REQUESTS = new Map<string, Promise<unknown>>();
const STORAGE_PREFIX = 'malola_cf_v1:';
const PUBLIC_TTL_MS = 60_000;
const AUTH_TTL_MS = 15_000;

export function getCloudflareApiBase(): string {
  return DEFAULT_API_BASE.replace(/\/+$/, '');
}

async function getFirebaseIdToken(): Promise<string | null> {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const { auth } = await import('@/lib/firebase/config');
    const currentUser = auth?.currentUser;
    if (!currentUser) {
      return null;
    }
    return await currentUser.getIdToken();
  } catch {
    return null;
  }
}

function getCacheKey(normalizedPath: string, hasAuth: boolean): string {
  return `${hasAuth ? 'auth' : 'pub'}:${normalizedPath}`;
}

function getResourcePrefix(normalizedPath: string): string {
  const withoutQuery = normalizedPath.split('?')[0];
  const segments = withoutQuery.split('/').filter(Boolean);
  if (segments.length >= 2 && segments[0] === 'api') {
    return `/api/${segments[1]}`;
  }
  return withoutQuery;
}

function readCachedEntry(cacheKey: string, allowStale = false): CacheEntry | null {
  const now = Date.now();
  const mem = MEMORY_CACHE.get(cacheKey);
  if (mem && (allowStale || mem.expiresAt > now)) {
    return mem;
  }

  if (typeof window !== 'undefined' && cacheKey.startsWith('pub:')) {
    try {
      const raw = window.sessionStorage.getItem(`${STORAGE_PREFIX}${cacheKey}`);
      if (raw) {
        const parsed = JSON.parse(raw) as CacheEntry;
        if (parsed && (allowStale || parsed.expiresAt > now)) {
          MEMORY_CACHE.set(cacheKey, parsed);
          return parsed;
        }
      }
    } catch {
      // Ignore storage quota or serialization errors
    }
  }

  return null;
}

function writeCachedEntry(cacheKey: string, data: unknown, ttlMs: number): void {
  const entry: CacheEntry = { data, expiresAt: Date.now() + ttlMs };
  MEMORY_CACHE.set(cacheKey, entry);

  if (typeof window !== 'undefined' && cacheKey.startsWith('pub:')) {
    try {
      window.sessionStorage.setItem(`${STORAGE_PREFIX}${cacheKey}`, JSON.stringify(entry));
    } catch {
      // Ignore storage quota errors
    }
  }
}

export function invalidateCfCache(prefix?: string): void {
  if (!prefix) {
    MEMORY_CACHE.clear();
    if (typeof window !== 'undefined') {
      try {
        for (let i = window.sessionStorage.length - 1; i >= 0; i--) {
          const key = window.sessionStorage.key(i);
          if (key?.startsWith(STORAGE_PREFIX)) {
            window.sessionStorage.removeItem(key);
          }
        }
      } catch {
        // Ignore storage errors
      }
    }
    return;
  }

  for (const key of Array.from(MEMORY_CACHE.keys())) {
    const rawPath = key.slice(key.indexOf(':') + 1);
    if (rawPath.startsWith(prefix)) {
      MEMORY_CACHE.delete(key);
    }
  }

  if (typeof window !== 'undefined') {
    try {
      for (let i = window.sessionStorage.length - 1; i >= 0; i--) {
        const key = window.sessionStorage.key(i);
        if (key?.startsWith(STORAGE_PREFIX)) {
          const rawPath = key.slice(STORAGE_PREFIX.length);
          const pathPart = rawPath.slice(rawPath.indexOf(':') + 1);
          if (pathPart.startsWith(prefix)) {
            window.sessionStorage.removeItem(key);
          }
        }
      }
    } catch {
      // Ignore storage errors
    }
  }
}

/**
 * Error thrown by cfFetch for any non-2xx response. `code` mirrors the API's machine-readable
 * error code (VALIDATION_ERROR, ACCOUNT_SUSPENDED, RATE_LIMITED, ...); `message` is safe to show.
 */
export class CfApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly requestId?: string
  ) {
    super(message);
    this.name = 'CfApiError';
  }
}

/** Human-friendly text for an error thrown by cfFetch (or anything else). */
export function describeApiError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof CfApiError) {
    if (error.code === 'ACCOUNT_SUSPENDED') return 'Your account is suspended. Contact support if you think this is a mistake.';
    if (error.code === 'RATE_LIMITED') return 'Too many attempts. Please wait a minute and try again.';
    if (error.status >= 500) return fallback;
    return error.message;
  }
  return fallback;
}

export interface CfFetchOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  requireAuth?: boolean;
  token?: string;
  cacheTtlMs?: number;
}

export async function cfFetch<T = any>(path: string, options: CfFetchOptions = {}): Promise<T> {
  const { body, requireAuth = false, token, cacheTtlMs, headers: customHeaders, ...rest } = options;
  const method = (rest.method ?? 'GET').toUpperCase();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  const headers = new Headers(customHeaders);
  if (body !== undefined && !(body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const authToken = token ?? (await getFirebaseIdToken());
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  } else if (requireAuth) {
    throw new Error('Authentication required');
  }

  const isCacheableGet = method === 'GET' && rest.cache !== 'no-store' && typeof window !== 'undefined';
  const cacheKey = getCacheKey(normalizedPath, Boolean(authToken));
  const ttlMs = cacheTtlMs ?? (authToken ? AUTH_TTL_MS : PUBLIC_TTL_MS);

  if (isCacheableGet) {
    const fresh = readCachedEntry(cacheKey, false);
    if (fresh) {
      return fresh.data as T;
    }

    const existingInflight = INFLIGHT_REQUESTS.get(cacheKey);
    if (existingInflight) {
      return (await existingInflight) as T;
    }
  }

  const url = `${getCloudflareApiBase()}${normalizedPath}`;
  const runRequest = async (): Promise<T> => {
    const response = await fetch(url, {
      ...rest,
      method,
      headers,
      body:
        body === undefined
          ? undefined
          : body instanceof FormData
            ? body
            : JSON.stringify(body),
      cache: 'no-store',
    });

    if (!response.ok) {
      let errMsg = `Request failed with status ${response.status}`;
      let errCode = 'HTTP_' + response.status;
      try {
        const errJson = (await response.json()) as { error?: string; code?: string };
        if (errJson?.error) errMsg = errJson.error;
        if (errJson?.code) errCode = errJson.code;
      } catch {
        // keep status message
      }
      throw new CfApiError(errMsg, response.status, errCode, response.headers.get('X-Request-Id') || undefined);
    }

    const payload = (await response.json()) as T;

    if (isCacheableGet && ttlMs > 0) {
      writeCachedEntry(cacheKey, payload, ttlMs);
    } else if (method !== 'GET') {
      const prefix = getResourcePrefix(normalizedPath);
      invalidateCfCache(prefix);
      // Cross-resource invalidations so UI updates immediately after mutations.
      if (prefix === '/api/films' || prefix === '/api/media' || prefix === '/api/chapters' || prefix === '/api/verses') {
        invalidateCfCache('/api/scriptures');
      } else if (prefix === '/api/sadhana' || prefix === '/api/progress') {
        invalidateCfCache('/api/users');
      } else if (prefix === '/api/comments') {
        invalidateCfCache('/api/posts');
      }
    }

    return payload;
  };

  if (isCacheableGet) {
    const promise = runRequest().finally(() => {
      INFLIGHT_REQUESTS.delete(cacheKey);
    });
    INFLIGHT_REQUESTS.set(cacheKey, promise);
    return promise;
  }

  return runRequest();
}
