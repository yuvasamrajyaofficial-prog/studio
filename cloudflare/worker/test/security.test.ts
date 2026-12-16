import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routeRequest } from '../src/index';
import { handleFeaturesRoute } from '../src/routes/features';
import { handleContentRoute } from '../src/routes/content';
import { handleStorageRoute } from '../src/routes/storage';
import { handleAiRoute } from '../src/routes/ai';
import type { AuthUser, Env } from '../src/types';
import { alice, bob, call, createTestEnv, insertUser, owner } from './harness';

const router = (request: Request, env: Env, _path: string, user: AuthUser | null) => routeRequest(request, env, user);

// ---------------------------------------------------------------- errors contract

test('unknown route → 404 with NOT_FOUND code', async () => {
  const env = createTestEnv();
  const { status, json } = await call(router, env, { path: '/api/nope', user: alice });
  assert.equal(status, 404);
  assert.deepEqual(json, { error: 'Not Found', code: 'NOT_FOUND' });
});

test('malformed JSON body → 400 BAD_REQUEST, not a 500', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice');
  const res = await routeRequest(
    new Request('https://api.test/api/posts', { method: 'POST', body: '{not json', headers: { 'Content-Type': 'application/json' } }),
    env,
    alice
  );
  assert.equal(res.status, 400);
  assert.equal((await res.json()).code, 'BAD_REQUEST');
});

test('oversized JSON body → 413 PAYLOAD_TOO_LARGE', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice');
  const { status, json } = await call(router, env, {
    method: 'POST', path: '/api/posts', user: alice, body: { content: 'x'.repeat(1024 * 1024 + 10) },
  });
  assert.equal(status, 413);
  assert.equal(json.code, 'PAYLOAD_TOO_LARGE');
});

test('JSON responses carry nosniff', async () => {
  const env = createTestEnv();
  const { res } = await call(router, env, { path: '/api/posts' });
  assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
});

// ---------------------------------------------------------------- suspension

test('suspended user cannot write', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice', { status: 'suspended' });
  const { status, json } = await call(router, env, {
    method: 'POST', path: '/api/posts', user: alice, body: { content: 'hello' },
  });
  assert.equal(status, 403);
  assert.equal(json.code, 'ACCOUNT_SUSPENDED');
});

test('suspended user can still read, export and delete their own account', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice', { status: 'suspended' });
  assert.equal((await call(router, env, { path: '/api/users/alice', user: alice })).status, 200);
  assert.equal((await call(router, env, { path: '/api/users/alice/export', user: alice })).status, 200);
  assert.equal((await call(router, env, { method: 'DELETE', path: '/api/users/alice', user: alice })).status, 200);
});

test('active user can write (positive case)', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice');
  const { status } = await call(router, env, { method: 'POST', path: '/api/posts', user: alice, body: { content: 'hello' } });
  assert.equal(status, 200);
});

// ---------------------------------------------------------------- sadhana / karma

test('sadhana check-in ignores a client-chosen date and type (no backfilling)', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice');
  const today = new Date().toISOString().slice(0, 10);
  const first = await call(handleFeaturesRoute, env, {
    method: 'POST', path: '/api/sadhana/check-in', user: alice, body: { logDate: '2020-01-01', sadhanaType: 'x1' },
  });
  assert.equal(first.status, 200);
  assert.equal(first.json.karmaAwarded, 15);
  const second = await call(handleFeaturesRoute, env, {
    method: 'POST', path: '/api/sadhana/check-in', user: alice, body: { logDate: '2020-01-02', sadhanaType: 'x2' },
  });
  assert.equal(second.json.alreadyCompleted, true);
  assert.equal(second.json.karmaAwarded, 0);
  const logs = env.sqlite.prepare('SELECT log_date, sadhana_type FROM sadhana_logs').all() as any[];
  assert.deepEqual(logs.map((l) => ({ ...l })), [{ log_date: today, sadhana_type: 'daily' }]);
  const user = env.sqlite.prepare('SELECT karma_points FROM users WHERE uid = ?').get('alice') as any;
  assert.equal(user.karma_points, 15);
});

// ---------------------------------------------------------------- community

test('post author name and photo come from the profile, not the request', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice', { display_name: 'Alice', photo_url: 'https://img.example/a.png' });
  await call(handleContentRoute, env, {
    method: 'POST', path: '/api/posts', user: alice,
    body: { content: 'hi', authorName: 'MALOLA Official', authorPhoto: 'https://evil.example/x.png' },
  });
  const row = env.sqlite.prepare('SELECT author_name, author_photo FROM posts').get() as any;
  assert.deepEqual({ ...row }, { author_name: 'Alice', author_photo: 'https://img.example/a.png' });
});

test('comment author comes from the profile; unknown post → 404', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice', { display_name: 'Alice' });
  const missing = await call(handleContentRoute, env, {
    method: 'POST', path: '/api/comments', user: alice, body: { contentId: 'nope', content: 'hi' },
  });
  assert.equal(missing.status, 404);
  const post = await call(handleContentRoute, env, { method: 'POST', path: '/api/posts', user: alice, body: { content: 'p' } });
  await call(handleContentRoute, env, {
    method: 'POST', path: '/api/comments', user: alice, body: { contentId: post.json.id, content: 'c', authorName: 'Admin' },
  });
  const row = env.sqlite.prepare('SELECT author_name FROM comments').get() as any;
  assert.equal(row.author_name, 'Alice');
});

test('post content and tags are length-limited', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice');
  const long = await call(handleContentRoute, env, { method: 'POST', path: '/api/posts', user: alice, body: { content: 'x'.repeat(5001) } });
  assert.equal(long.status, 400);
  const tags = await call(handleContentRoute, env, {
    method: 'POST', path: '/api/posts', user: alice, body: { content: 'ok', tags: Array(11).fill('t') },
  });
  assert.equal(tags.status, 400);
  const empty = await call(handleContentRoute, env, { method: 'POST', path: '/api/posts', user: alice, body: { content: '   ' } });
  assert.equal(empty.status, 400);
});

test('another user cannot edit or delete my post', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice');
  insertUser(env, 'bob');
  const post = await call(handleContentRoute, env, { method: 'POST', path: '/api/posts', user: alice, body: { content: 'mine' } });
  const edit = await call(handleContentRoute, env, { method: 'PATCH', path: `/api/posts/${post.json.id}`, user: bob, body: { content: 'x' } });
  assert.equal(edit.status, 403);
  const del = await call(handleContentRoute, env, { method: 'DELETE', path: `/api/posts/${post.json.id}`, user: bob });
  assert.equal(del.status, 403);
});

test('reports snapshot the real content and are de-duplicated per reporter', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice', { display_name: 'Alice' });
  insertUser(env, 'bob');
  const post = await call(handleContentRoute, env, { method: 'POST', path: '/api/posts', user: alice, body: { content: 'real text' } });
  const r1 = await call(handleContentRoute, env, {
    method: 'POST', path: '/api/reports', user: bob,
    body: { targetId: post.json.id, reason: 'spam', content: 'FAKE', authorName: 'Someone Else' },
  });
  assert.equal(r1.status, 200);
  const r2 = await call(handleContentRoute, env, { method: 'POST', path: '/api/reports', user: bob, body: { targetId: post.json.id, reason: 'spam' } });
  assert.equal(r2.json.duplicate, true);
  const rows = env.sqlite.prepare('SELECT content, author_name FROM reports').all() as any[];
  assert.deepEqual(rows.map((r) => ({ ...r })), [{ content: 'real text', author_name: 'Alice' }]);
});

test('unpublished blogs are hidden from the public, visible to admins', async () => {
  const env = createTestEnv();
  insertUser(env, 'owner', { email: 'owner@example.com', role: 'admin', is_admin: 1 });
  env.sqlite.prepare("INSERT INTO blogs (id, slug, title, content, published) VALUES ('d1', 'draft', 'Draft', 'secret', 0)").run();
  env.sqlite.prepare("INSERT INTO blogs (id, slug, title, content, published) VALUES ('p1', 'live', 'Live', 'hello', 1)").run();
  const anonAll = await call(handleContentRoute, env, { path: '/api/blogs?all=1' });
  assert.deepEqual(anonAll.json.blogs.map((b: any) => b.id), ['p1']);
  const userAll = await call(handleContentRoute, env, { path: '/api/blogs?all=1', user: alice });
  assert.deepEqual(userAll.json.blogs.map((b: any) => b.id), ['p1']);
  const adminAll = await call(handleContentRoute, env, { path: '/api/blogs?all=1', user: owner });
  assert.equal(adminAll.json.blogs.length, 2);
  assert.equal((await call(handleContentRoute, env, { path: '/api/blogs/draft' })).status, 404);
  assert.equal((await call(handleContentRoute, env, { path: '/api/blogs/draft', user: owner })).status, 200);
});

// ---------------------------------------------------------------- public forms

test('contact form validates fields', async () => {
  const env = createTestEnv();
  const bad = await call(handleFeaturesRoute, env, {
    method: 'POST', path: '/api/contact', body: { firstName: 'A', email: 'not-an-email', message: 'hi' },
  });
  assert.equal(bad.status, 400);
  assert.equal(bad.json.code, 'VALIDATION_ERROR');
  const ok = await call(handleFeaturesRoute, env, {
    method: 'POST', path: '/api/contact', body: { firstName: 'A', email: 'a@example.com', message: 'hi' },
  });
  assert.equal(ok.status, 200);
});

test('contact and newsletter are rate limited when the limiter says no', async () => {
  const env = createTestEnv({ PUBLIC_FORM_LIMITER: { limit: async () => ({ success: false }) } });
  const contact = await call(handleFeaturesRoute, env, {
    method: 'POST', path: '/api/contact', body: { firstName: 'A', email: 'a@example.com', message: 'hi' },
  });
  assert.equal(contact.status, 429);
  assert.equal(contact.json.code, 'RATE_LIMITED');
  const news = await call(handleFeaturesRoute, env, { method: 'POST', path: '/api/newsletter', body: { email: 'a@example.com' } });
  assert.equal(news.status, 429);
});

// ---------------------------------------------------------------- uploads

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

function uploadForm(bytes: BlobPart, type: string, name: string, folder = 'profile-pictures') {
  const form = new FormData();
  form.append('file', new File([bytes], name, { type }));
  form.append('folder', folder);
  return form;
}

test('users cannot upload HTML or SVG', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice');
  for (const [type, name] of [['text/html', 'x.html'], ['image/svg+xml', 'x.svg']]) {
    const { status, json } = await call(handleStorageRoute, env, {
      method: 'POST', path: '/api/storage/upload', user: alice, body: uploadForm('<script>alert(1)</script>', type, name),
    });
    assert.equal(status, 415, type);
    assert.equal(json.code, 'UNSUPPORTED_MEDIA_TYPE');
  }
});

test('a declared image type must match the file bytes', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice');
  const { status } = await call(handleStorageRoute, env, {
    method: 'POST', path: '/api/storage/upload', user: alice, body: uploadForm('<html>', 'image/png', 'x.png'),
  });
  assert.equal(status, 415);
});

test('users cannot write to admin folders; a real PNG to their own folder works', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice');
  const adminFolder = await call(handleStorageRoute, env, {
    method: 'POST', path: '/api/storage/upload', user: alice, body: uploadForm(PNG, 'image/png', 'a.png', 'books'),
  });
  assert.equal(adminFolder.status, 403);
  const ok = await call(handleStorageRoute, env, {
    method: 'POST', path: '/api/storage/upload', user: alice, body: uploadForm(PNG, 'image/png', 'a.png'),
  });
  assert.equal(ok.status, 200);
  const served = await call(handleStorageRoute, env, { path: `/api/storage/${ok.json.id}` });
  assert.equal(served.res.headers.get('Content-Type'), 'image/png');
  assert.equal(served.res.headers.get('X-Content-Type-Options'), 'nosniff');
});

test('previously stored HTML is served as an opaque attachment, never rendered', async () => {
  const env = createTestEnv();
  await env.KV.put('asset:user-uploads:old', '<script>alert(1)</script>', { metadata: { contentType: 'text/html' } });
  env.sqlite
    .prepare("INSERT INTO storage_assets (id, owner_uid, folder, file_name, content_type, kv_key, url) VALUES ('old', 'x', 'user-uploads', 'evil.html', 'text/html', 'asset:user-uploads:old', '')")
    .run();
  const { res } = await call(handleStorageRoute, env, { path: '/api/storage/old' });
  assert.equal(res.headers.get('Content-Type'), 'application/octet-stream');
  assert.match(res.headers.get('Content-Disposition') || '', /^attachment;/);
});

// ---------------------------------------------------------------- AI keys

test('API keys are sealed server-side: DB never holds the plaintext', async () => {
  const env = createTestEnv();
  const save = await call(handleAiRoute, env, {
    method: 'POST', path: '/api/ai-settings', user: alice, body: { provider: 'gemini', apiKey: 'AIza-test-key-123' },
  });
  assert.equal(save.status, 200);
  const row = env.sqlite.prepare('SELECT encrypted_api_key FROM user_ai_settings').get() as any;
  assert.match(row.encrypted_api_key, /^v2:/);
  assert.ok(!row.encrypted_api_key.includes('AIza'));
  const read = await call(handleAiRoute, env, { path: '/api/ai-settings', user: alice });
  assert.equal(read.json.settings.apiKey, 'AIza-test-key-123');
});

test("a sealed key copied into another user's row does not decrypt", async () => {
  const env = createTestEnv();
  await call(handleAiRoute, env, { method: 'POST', path: '/api/ai-settings', user: alice, body: { provider: 'gemini', apiKey: 'secret-key' } });
  env.sqlite.exec("INSERT INTO user_ai_settings (user_id, provider, encrypted_api_key) SELECT 'bob', provider, encrypted_api_key FROM user_ai_settings WHERE user_id = 'alice'");
  const read = await call(handleAiRoute, env, { path: '/api/ai-settings', user: bob });
  assert.equal(read.json.settings.apiKey, null);
  assert.equal(read.json.settings.needsReentry, true);
});

test('without the encryption secret, saving a key fails loudly with NOT_CONFIGURED', async () => {
  const env = createTestEnv({ AI_KEY_ENCRYPTION_SECRET: undefined });
  const { status, json } = await call(handleAiRoute, env, {
    method: 'POST', path: '/api/ai-settings', user: alice, body: { provider: 'gemini', apiKey: 'k' },
  });
  assert.equal(status, 503);
  assert.equal(json.code, 'NOT_CONFIGURED');
});

test('legacy client-encrypted values are passed through for the browser to migrate', async () => {
  const env = createTestEnv();
  await call(handleAiRoute, env, {
    method: 'POST', path: '/api/ai-settings', user: alice, body: { provider: 'openai', encryptedApiKey: 'b64::c2stb2xk' },
  });
  const read = await call(handleAiRoute, env, { path: '/api/ai-settings', user: alice });
  assert.equal(read.json.settings.legacy, true);
  assert.equal(read.json.settings.encryptedApiKey, 'b64::c2stb2xk');
});

test('unknown AI provider and chat role are rejected', async () => {
  const env = createTestEnv();
  const badProvider = await call(handleAiRoute, env, {
    method: 'POST', path: '/api/ai-settings', user: alice, body: { provider: 'evil', apiKey: 'k' },
  });
  assert.equal(badProvider.status, 400);
  const chat = await call(handleAiRoute, env, { method: 'POST', path: '/api/chats', user: alice, body: {} });
  const badRole = await call(handleAiRoute, env, {
    method: 'POST', path: `/api/chats/${chat.json.chat.id}/messages`, user: alice, body: { role: 'system', content: 'x' },
  });
  assert.equal(badRole.status, 400);
});

test("a user cannot add messages to someone else's chat", async () => {
  const env = createTestEnv();
  const chat = await call(handleAiRoute, env, { method: 'POST', path: '/api/chats', user: alice, body: {} });
  const res = await call(handleAiRoute, env, {
    method: 'POST', path: `/api/chats/${chat.json.chat.id}/messages`, user: bob, body: { role: 'user', content: 'x' },
  });
  assert.equal(res.status, 404);
});
