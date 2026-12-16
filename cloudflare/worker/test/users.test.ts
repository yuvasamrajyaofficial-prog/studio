import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleUsersRoute } from '../src/routes/users';
import { isUserAdmin } from '../src/auth';
import { alice, bob, call, createTestEnv, insertUser, owner } from './harness';

const roleOf = (env: ReturnType<typeof createTestEnv>, uid: string) =>
  ({ ...(env.sqlite.prepare('SELECT role, is_admin FROM users WHERE uid = ?').get(uid) as object) }) as { role: string; is_admin: number };

// --- Profile creation: privilege fields come from the server, never the body ---

test('POST /api/users/:uid ignores a role sent by the client', async () => {
  const env = createTestEnv();
  const { status } = await call(handleUsersRoute, env, {
    method: 'POST', path: '/api/users/alice', user: alice, body: { role: 'admin', isCreator: true },
  });
  assert.equal(status, 200);
  assert.deepEqual(roleOf(env, 'alice'), { role: 'user', is_admin: 0 });
  assert.equal(await isUserAdmin(alice, env), false);
});

test('POST /api/users/:uid ignores an admin email claimed in the body', async () => {
  const env = createTestEnv();
  await call(handleUsersRoute, env, {
    method: 'POST', path: '/api/users/alice', user: alice, body: { email: 'owner@example.com' },
  });
  const row = env.sqlite.prepare('SELECT email, role FROM users WHERE uid = ?').get('alice') as any;
  assert.equal(row.email, 'alice@example.com');
  assert.equal(row.role, 'user');
});

test('POST /api/users/:uid ignores karma sent by the client', async () => {
  const env = createTestEnv();
  await call(handleUsersRoute, env, {
    method: 'POST', path: '/api/users/alice', user: alice, body: { karmaMeter: { points: 99999, level: 999 } },
  });
  const row = env.sqlite.prepare('SELECT karma_points, karma_level FROM users WHERE uid = ?').get('alice') as any;
  assert.deepEqual({ ...row }, { karma_points: 0, karma_level: 1 });
});

test('configured admin email with a VERIFIED token becomes admin (positive case)', async () => {
  const env = createTestEnv();
  await call(handleUsersRoute, env, { method: 'POST', path: '/api/users/owner', user: owner, body: {} });
  assert.deepEqual(roleOf(env, 'owner'), { role: 'admin', is_admin: 1 });
  assert.equal(await isUserAdmin(owner, env), true);
});

test('configured admin email with an UNVERIFIED token is not admin', async () => {
  const env = createTestEnv();
  const impostor = { ...owner, uid: 'impostor', emailVerified: false };
  await call(handleUsersRoute, env, { method: 'POST', path: '/api/users/impostor', user: impostor, body: {} });
  assert.deepEqual(roleOf(env, 'impostor'), { role: 'user', is_admin: 0 });
  assert.equal(await isUserAdmin(impostor, env), false);
});

// --- Self-update: cannot touch karma or privilege columns ---

test('PATCH /api/users/:uid cannot set karma, role or admin flag', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice');
  const { status } = await call(handleUsersRoute, env, {
    method: 'PATCH', path: '/api/users/alice', user: alice,
    body: { displayName: 'Alice A', karmaMeter: { points: 5000, level: 51 }, role: 'admin', isAdmin: true },
  });
  assert.equal(status, 200);
  const row = env.sqlite.prepare('SELECT display_name, karma_points, role, is_admin FROM users WHERE uid = ?').get('alice') as any;
  assert.deepEqual({ ...row }, { display_name: 'Alice A', karma_points: 0, role: 'user', is_admin: 0 });
});

test('PATCH /api/users/:uid rejects an over-long bio with a validation error', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice');
  const { status, json } = await call(handleUsersRoute, env, {
    method: 'PATCH', path: '/api/users/alice', user: alice, body: { bio: 'x'.repeat(2001) },
  });
  assert.equal(status, 400);
  assert.equal(json.code, 'VALIDATION_ERROR');
});

test('a user cannot read or edit another user profile', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice');
  const read = await call(handleUsersRoute, env, { path: '/api/users/alice', user: bob });
  assert.equal(read.status, 403);
  const write = await call(handleUsersRoute, env, {
    method: 'PATCH', path: '/api/users/alice', user: bob, body: { displayName: 'pwned' },
  });
  assert.equal(write.status, 403);
});

test('GET /api/users/:uid reports the server-derived admin flag', async () => {
  const env = createTestEnv();
  insertUser(env, 'owner', { email: 'owner@example.com' });
  insertUser(env, 'alice');
  const ownerRes = await call(handleUsersRoute, env, { path: '/api/users/owner', user: owner });
  assert.equal(ownerRes.json.user.isAdmin, true);
  const aliceRes = await call(handleUsersRoute, env, { path: '/api/users/alice', user: alice });
  assert.equal(aliceRes.json.user.isAdmin, false);
});

// --- Admin user management: allowlisted values only ---

test('admin PATCH rejects unknown roles and statuses', async () => {
  const env = createTestEnv();
  insertUser(env, 'owner', { email: 'owner@example.com', role: 'admin', is_admin: 1 });
  insertUser(env, 'alice');
  const badRole = await call(handleUsersRoute, env, {
    method: 'PATCH', path: '/api/admin/users/alice', user: owner, body: { role: 'superuser' },
  });
  assert.equal(badRole.status, 400);
  const ok = await call(handleUsersRoute, env, {
    method: 'PATCH', path: '/api/admin/users/alice', user: owner, body: { status: 'suspended' },
  });
  assert.equal(ok.status, 200);
});

test('non-admin cannot use admin user management', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice');
  insertUser(env, 'bob');
  const { status } = await call(handleUsersRoute, env, {
    method: 'PATCH', path: '/api/admin/users/bob', user: alice, body: { role: 'admin' },
  });
  assert.equal(status, 403);
});

// --- Karma: server-side reward rules ---

test('karma endpoint ignores client-chosen point amounts', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice');
  const { status, json } = await call(handleUsersRoute, env, {
    method: 'POST', path: '/api/users/alice/karma', user: alice, body: { points: 1000000, action: 'hack' },
  });
  assert.equal(status, 400);
  assert.equal(json.code, 'VALIDATION_ERROR');
  const row = env.sqlite.prepare('SELECT karma_points FROM users WHERE uid = ?').get('alice') as any;
  assert.equal(row.karma_points, 0);
});

test('SOUL_ID_GENERATED awards its fixed amount exactly once', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice');
  const first = await call(handleUsersRoute, env, {
    method: 'POST', path: '/api/users/alice/karma', user: alice, body: { action: 'SOUL_ID_GENERATED' },
  });
  assert.equal(first.status, 200);
  assert.equal(first.json.pointsAwarded, 100);
  const second = await call(handleUsersRoute, env, {
    method: 'POST', path: '/api/users/alice/karma', user: alice, body: { action: 'SOUL_ID_GENERATED' },
  });
  assert.equal(second.status, 200);
  assert.equal(second.json.pointsAwarded, 0);
  const row = env.sqlite.prepare('SELECT karma_points FROM users WHERE uid = ?').get('alice') as any;
  assert.equal(row.karma_points, 100);
});

test('legacy app label "Generated Soul ID" maps to the SOUL_ID_GENERATED rule', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice');
  const res = await call(handleUsersRoute, env, {
    method: 'POST', path: '/api/users/alice/karma', user: alice, body: { points: 100, action: 'Generated Soul ID' },
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.pointsAwarded, 100);
});

test('stat endpoint only accepts known stats and bounded increments', async () => {
  const env = createTestEnv();
  insertUser(env, 'alice');
  const bad = await call(handleUsersRoute, env, {
    method: 'POST', path: '/api/users/alice/stat', user: alice, body: { stat: 'karma', value: 1 },
  });
  assert.equal(bad.status, 400);
  const huge = await call(handleUsersRoute, env, {
    method: 'POST', path: '/api/users/alice/stat', user: alice, body: { stat: 'scripturesRead', value: 1e9 },
  });
  assert.equal(huge.status, 400);
  const ok = await call(handleUsersRoute, env, {
    method: 'POST', path: '/api/users/alice/stat', user: alice, body: { stat: 'scripturesRead' },
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.stats.scripturesRead, 1);
});
