/**
 * Test harness: runs the real migration SQL in an in-memory SQLite database (node:sqlite)
 * behind a D1-shaped adapter, plus an in-memory KV. Route handlers are called directly with
 * an explicit AuthUser, so tests exercise the real authorization and SQL code paths.
 */
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AuthUser, D1Database, D1PreparedStatement, Env, KVNamespace } from '../src/types';
import { toErrorResponse } from '../src/utils';

declare const __dirname: string; // tsx runs these files as CommonJS
const MIGRATIONS_DIR = join(__dirname, '..', 'migrations');

function toSqliteValue(value: unknown): unknown {
  // Mirror D1: `undefined` is a bind error in production, so surface it here too.
  if (value === undefined) throw new Error('D1_TYPE_ERROR: Type undefined is not supported');
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value;
}

function makeD1(db: DatabaseSync): D1Database {
  const statement = (sql: string, params: unknown[] = []): D1PreparedStatement => ({
    bind: (...values: unknown[]) => statement(sql, values),
    async first<T>(colName?: string) {
      const row = db.prepare(sql).get(...(params.map(toSqliteValue) as never[])) as Record<string, unknown> | undefined;
      if (!row) return null;
      return (colName ? row[colName] : { ...row }) as T;
    },
    async all<T>() {
      const rows = db.prepare(sql).all(...(params.map(toSqliteValue) as never[])) as Record<string, unknown>[];
      return { results: rows.map((r) => ({ ...r })) as T[], success: true, meta: {} };
    },
    async run() {
      const info = db.prepare(sql).run(...(params.map(toSqliteValue) as never[]));
      return { success: true, meta: { changes: Number(info.changes) } };
    },
  });

  return {
    prepare: (sql: string) => statement(sql),
    async batch(statements: D1PreparedStatement[]) {
      db.exec('BEGIN');
      try {
        const out = [];
        for (const s of statements) {
          await s.run();
          out.push({ results: [], success: true });
        }
        db.exec('COMMIT');
        return out;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
  };
}

function makeKV(): KVNamespace & { store: Map<string, { value: unknown; metadata: unknown }> } {
  const store = new Map<string, { value: unknown; metadata: unknown }>();
  return {
    store,
    async get(key: string, type?: string) {
      const entry = store.get(key);
      if (!entry) return null;
      if (type === 'json') return JSON.parse(String(entry.value));
      return entry.value;
    },
    async getWithMetadata(key: string) {
      const entry = store.get(key);
      return { value: entry?.value ?? null, metadata: (entry?.metadata as never) ?? null };
    },
    async put(key: string, value: unknown, options?: { metadata?: Record<string, unknown> }) {
      store.set(key, { value, metadata: options?.metadata ?? null });
    },
    async delete(key: string) {
      store.delete(key);
    },
  };
}

export interface TestEnv extends Env {
  sqlite: DatabaseSync;
  kvStore: Map<string, { value: unknown; metadata: unknown }>;
}

export function createTestEnv(overrides: Partial<Env> = {}): TestEnv {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  for (const file of readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync(join(MIGRATIONS_DIR, file), 'utf8'));
  }
  const kv = makeKV();
  return {
    DB: makeD1(sqlite),
    KV: kv,
    FIREBASE_PROJECT_ID: 'test-project',
    ADMIN_EMAIL: 'owner@example.com',
    AI_KEY_ENCRYPTION_SECRET: 'test-secret-value-for-unit-tests-only',
    ...overrides,
    sqlite,
    kvStore: kv.store,
  };
}

export const alice: AuthUser = { uid: 'alice', email: 'alice@example.com', emailVerified: true, name: 'Alice' };
export const bob: AuthUser = { uid: 'bob', email: 'bob@example.com', emailVerified: true, name: 'Bob' };
export const owner: AuthUser = { uid: 'owner', email: 'owner@example.com', emailVerified: true, name: 'Owner' };

export function insertUser(env: TestEnv, uid: string, fields: Record<string, unknown> = {}) {
  const row = { uid, email: `${uid}@example.com`, display_name: uid, role: 'user', is_admin: 0, ...fields };
  const cols = Object.keys(row);
  env.sqlite
    .prepare(`INSERT INTO users (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`)
    .run(...(Object.values(row) as never[]));
}

type Handler = (request: Request, env: Env, path: string, authUser: AuthUser | null) => Promise<Response | null>;

export async function call(
  handler: Handler,
  env: Env,
  opts: { method?: string; path: string; body?: unknown; user?: AuthUser | null; headers?: Record<string, string> }
): Promise<{ status: number; json: any; res: Response }> {
  const url = `https://api.test${opts.path}`;
  const init: RequestInit = { method: opts.method ?? 'GET', headers: { ...(opts.headers ?? {}) } };
  if (opts.body instanceof FormData) {
    init.body = opts.body;
  } else if (opts.body !== undefined) {
    init.body = JSON.stringify(opts.body);
    (init.headers as Record<string, string>)['Content-Type'] = 'application/json';
  }
  let res: Response | null;
  try {
    res = await handler(new Request(url, init), env, new URL(url).pathname, opts.user ?? null);
  } catch (err) {
    res = toErrorResponse(err); // same conversion the top-level fetch handler applies
  }
  if (!res) return { status: 0, json: null, res: new Response(null) };
  const text = await res.clone().text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, json, res };
}
