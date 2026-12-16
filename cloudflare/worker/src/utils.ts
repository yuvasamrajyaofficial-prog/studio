export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Range',
  'Access-Control-Expose-Headers': 'Accept-Ranges, Content-Range, Content-Length, Content-Type, X-Request-Id',
};

/** Headers every API response carries. */
export const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

/**
 * Machine-readable error codes. Clients branch on `code`; `error` is the human message.
 * Response shape: { error: string, code: ErrorCode, details?: unknown }
 */
export type ErrorCode =
  | 'BAD_REQUEST'
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'ACCOUNT_SUSPENDED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'RATE_LIMITED'
  | 'NOT_CONFIGURED'
  | 'INTERNAL_ERROR';

const DEFAULT_CODE_FOR_STATUS: Record<number, ErrorCode> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  429: 'RATE_LIMITED',
  503: 'NOT_CONFIGURED',
};

/** Throw from any handler; the top-level fetch handler turns it into a JSON error response. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code: ErrorCode = DEFAULT_CODE_FOR_STATUS[status] ?? 'INTERNAL_ERROR',
    public readonly details?: unknown
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export function jsonResponse(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...CORS_HEADERS,
      ...SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

export function errorResponse(message: string, status = 400, code?: ErrorCode, details?: unknown): Response {
  const resolvedCode = code ?? DEFAULT_CODE_FOR_STATUS[status] ?? 'INTERNAL_ERROR';
  return jsonResponse({ error: message, code: resolvedCode, ...(details === undefined ? {} : { details }) }, status);
}

/** Converts anything thrown inside a handler into a response. Unknown errors never leak their message. */
export function toErrorResponse(err: unknown): Response {
  if (err instanceof HttpError) {
    return errorResponse(err.message, err.status, err.code, err.details);
  }
  return errorResponse('Internal Server Error', 500, 'INTERNAL_ERROR');
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Largest JSON body any endpoint accepts. Scripture verses with commentary are the biggest legitimate payloads. */
export const MAX_JSON_BODY_BYTES = 1024 * 1024;

/**
 * Reads a JSON request body. Returns null for a missing or malformed body (callers decide whether
 * that is an error); throws 413 when the body is larger than MAX_JSON_BODY_BYTES.
 */
export async function readJsonBody<T>(request: Request): Promise<T | null> {
  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > MAX_JSON_BODY_BYTES) {
    throw new HttpError(413, 'Request body is too large');
  }
  let text: string;
  try {
    text = await request.text();
  } catch {
    return null;
  }
  if (text.length > MAX_JSON_BODY_BYTES) {
    throw new HttpError(413, 'Request body is too large');
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

/** Like readJsonBody, but a missing or malformed body is a 400. */
export async function requireJsonBody<T = Record<string, unknown>>(request: Request): Promise<T> {
  const body = await readJsonBody<T>(request);
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Request body must be a JSON object', 'BAD_REQUEST');
  }
  return body;
}

/** Today's date (UTC) as YYYY-MM-DD. */
export function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}
