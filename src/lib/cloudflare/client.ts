const DEFAULT_API_BASE =
  process.env.NEXT_PUBLIC_CLOUDFLARE_API_URL ||
  process.env.CLOUDFLARE_API_URL ||
  'https://malola-api.yuvasamrajyaofficial.workers.dev';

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

export interface CfFetchOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  requireAuth?: boolean;
  token?: string;
}

export async function cfFetch<T = any>(path: string, options: CfFetchOptions = {}): Promise<T> {
  const { body, requireAuth = false, token, headers: customHeaders, ...rest } = options;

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

  const url = `${getCloudflareApiBase()}${path.startsWith('/') ? path : `/${path}`}`;
  const response = await fetch(url, {
    ...rest,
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
    try {
      const errJson = (await response.json()) as { error?: string };
      if (errJson?.error) errMsg = errJson.error;
    } catch {
      // keep status message
    }
    throw new Error(errMsg);
  }

  return (await response.json()) as T;
}
