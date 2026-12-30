/**
 * Input validation rules. Every helper either returns a clean value or throws
 * HttpError(400, ..., 'VALIDATION_ERROR') naming the offending field.
 *
 * Conventions:
 *  - `undefined` means "field not sent" and is returned as-is by the optional helpers,
 *    so PATCH handlers can tell "leave unchanged" apart from "clear".
 *  - Strings are trimmed. Length limits count UTF-16 code units (String.length).
 */
import { HttpError } from './utils';

export function invalid(field: string, message: string): never {
  throw new HttpError(400, `${field}: ${message}`, 'VALIDATION_ERROR', { field });
}

// ---------- Limits shared by routes (one place to tune them) ----------

export const LIMITS = {
  displayName: 80,
  bio: 2000,
  url: 2048,
  jsonBlobBytes: 32 * 1024,
  postContent: 5000,
  commentContent: 2000,
  tagCount: 10,
  tagLength: 32,
  reportReason: 500,
  contactName: 100,
  contactSubject: 200,
  contactMessage: 5000,
  email: 254,
  sadhanaTitle: 200,
  sadhanaNotes: 2000,
  chatTitle: 200,
  chatMessage: 50_000,
  apiKey: 512,
  filmTitle: 180,
  filmSynopsis: 2000,
  filmTakeawayCount: 8,
  filmTakeawayLength: 300,
} as const;

// ---------- Strings ----------

interface StringRule {
  max: number;
  min?: number;
}

export function requiredString(value: unknown, field: string, rule: StringRule): string {
  if (typeof value !== 'string') invalid(field, 'is required');
  const trimmed = value.trim();
  if (trimmed.length < (rule.min ?? 1)) invalid(field, rule.min && rule.min > 1 ? `must be at least ${rule.min} characters` : 'is required');
  if (trimmed.length > rule.max) invalid(field, `must be at most ${rule.max} characters`);
  return trimmed;
}

/** Optional string: undefined → undefined, null → null (explicit clear), otherwise validated. */
export function optionalString(value: unknown, field: string, rule: StringRule): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string') invalid(field, 'must be a string');
  const trimmed = value.trim();
  if (trimmed.length > rule.max) invalid(field, `must be at most ${rule.max} characters`);
  return trimmed;
}

export function optionalUrl(value: unknown, field: string): string | null | undefined {
  const str = optionalString(value, field, { max: LIMITS.url });
  if (str === undefined || str === null || str === '') return str;
  let parsed: URL;
  try {
    parsed = new URL(str);
  } catch {
    return invalid(field, 'must be a valid URL');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') invalid(field, 'must be an http(s) URL');
  return str;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function requiredEmail(value: unknown, field = 'email'): string {
  const email = requiredString(value, field, { max: LIMITS.email }).toLowerCase();
  if (!EMAIL_RE.test(email)) invalid(field, 'must be a valid email address');
  return email;
}

export function oneOf<T extends string>(value: unknown, field: string, allowed: readonly T[]): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    invalid(field, `must be one of: ${allowed.join(', ')}`);
  }
  return value as T;
}

export function optionalOneOf<T extends string>(value: unknown, field: string, allowed: readonly T[]): T | undefined {
  if (value === undefined) return undefined;
  return oneOf(value, field, allowed);
}

// ---------- Numbers ----------

export function intInRange(value: unknown, field: string, min: number, max: number, fallback?: number): number {
  if (value === undefined || value === null) {
    if (fallback !== undefined) return fallback;
    invalid(field, 'is required');
  }
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(n)) invalid(field, 'must be a whole number');
  if (n < min || n > max) invalid(field, `must be between ${min} and ${max}`);
  return n;
}

// ---------- Collections ----------

export function tagList(value: unknown, field = 'tags'): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) invalid(field, 'must be an array of strings');
  if (value.length > LIMITS.tagCount) invalid(field, `must have at most ${LIMITS.tagCount} entries`);
  return value.map((tag, i) => requiredString(tag, `${field}[${i}]`, { max: LIMITS.tagLength }));
}

/**
 * Free-form JSON object (preferences, settings, soulID...). Must be a plain object and must
 * serialize under the byte budget so a single row cannot be inflated without bound.
 */
export function optionalJsonObject(value: unknown, field: string, maxBytes: number = LIMITS.jsonBlobBytes): string | undefined {
  if (value === undefined) return undefined;
  if (value === null || typeof value !== 'object' || Array.isArray(value)) invalid(field, 'must be an object');
  const serialized = JSON.stringify(value);
  if (serialized.length > maxBytes) invalid(field, `must be at most ${maxBytes} bytes when serialized`);
  return serialized;
}

// ---------- Domain allowlists ----------

export const USER_ROLES = ['user', 'moderator', 'admin'] as const;
export const USER_STATUSES = ['active', 'suspended'] as const;
export const AI_PROVIDERS = ['gemini', 'openai', 'claude'] as const;
export const CHAT_ROLES = ['user', 'assistant'] as const;
export const REPORT_TARGET_TYPES = ['post', 'comment'] as const;
export const COMMENT_CONTENT_TYPES = ['post', 'blog', 'scripture'] as const;
export const FILM_PROVIDERS = ['youtube', 'r2', 'stream'] as const;
export const FILM_ASPECT_RATIOS = ['16:9', '9:16'] as const;
export const FILM_LANGUAGES = ['en', 'hi', 'kn', 'sa'] as const;

/** Stats a user may increment on their own profile, with the largest single increment allowed. */
export const USER_STAT_RULES: Record<string, { maxIncrement: number }> = {
  scripturesRead: { maxIncrement: 1 },
  aiChatSessions: { maxIncrement: 1 },
  totalReadingTime: { maxIncrement: 240 }, // minutes per report
};
