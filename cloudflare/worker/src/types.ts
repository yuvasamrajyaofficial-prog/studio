export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean; meta: Record<string, unknown> }>;
  run(): Promise<{ success: boolean; meta: Record<string, unknown> }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = Record<string, unknown>>(statements: D1PreparedStatement[]): Promise<Array<{ results: T[]; success: boolean }>>;
}

export interface KVNamespace {
  get(key: string, type?: 'text' | 'json' | 'arrayBuffer'): Promise<any>;
  getWithMetadata<M = Record<string, unknown>>(
    key: string,
    type?: 'text' | 'json' | 'arrayBuffer'
  ): Promise<{ value: any; metadata: M | null }>;
  put(
    key: string,
    value: string | ArrayBuffer | ArrayBufferView | ReadableStream,
    options?: { expirationTtl?: number; metadata?: Record<string, unknown> }
  ): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface R2ObjectBody {
  body: ReadableStream;
  httpMetadata?: { contentType?: string };
  writeHttpMetadata?(headers: Headers): void;
}

export interface R2Bucket {
  get(key: string): Promise<R2ObjectBody | null>;
  put(key: string, value: ReadableStream | ArrayBuffer | ArrayBufferView | string | Blob, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  delete(key: string): Promise<void>;
}

export interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

/** Workers Rate Limiting binding (wrangler.jsonc "ratelimits"). */
export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  DB: D1Database;
  KV: KVNamespace;
  R2?: R2Bucket;
  FIREBASE_PROJECT_ID: string;
  /** Comma-separated list of emails that are always admins (only when the token's email is verified). */
  ADMIN_EMAIL: string;
  /** Secret used to encrypt users' AI provider keys at rest. Set with `wrangler secret put AI_KEY_ENCRYPTION_SECRET`. */
  AI_KEY_ENCRYPTION_SECRET?: string;
  /** Limits unauthenticated public forms (contact, newsletter). Optional: absent in tests. */
  PUBLIC_FORM_LIMITER?: RateLimiter;
}

export interface AuthUser {
  uid: string;
  email: string;
  /** From the token's `email_verified` claim. Admin-by-email requires this to be true. */
  emailVerified: boolean;
  name?: string;
  picture?: string;
}
