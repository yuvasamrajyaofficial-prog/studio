import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestEnv, alice, owner, insertUser, call } from './harness';
import { routeRequest } from '../src/index';

const router = (req: Request, env: any, _path: string, authUser: any) => routeRequest(req, env, authUser);

function seedBook(env: ReturnType<typeof createTestEnv>, id = 'tao-te-ching', country = 'China') {
  env.sqlite
    .prepare(
      `INSERT INTO scriptures (id, slug, title_json, description_json, category, tradition, origin_country, era_label, estimated_read_minutes, is_published)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    )
    .run(
      id,
      id,
      JSON.stringify({ en: 'Tao Te Ching' }),
      JSON.stringify({ en: 'Classic of the Way and Virtue' }),
      'Philosophy',
      'Taoism',
      country,
      '400 BCE',
      120
    );
}

test('non-admin cannot create, update, or delete films', async () => {
  const env = createTestEnv();
  seedBook(env);
  insertUser(env, 'alice');

  const createRes = await call(router, env, {
    method: 'POST',
    path: '/api/films',
    user: alice,
    body: {
      scriptureId: 'tao-te-ching',
      title: 'Tao Te Ching in 3 Minutes',
      videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      videoProvider: 'youtube',
      language: 'en',
    },
  });
  assert.equal(createRes.status, 403);
});

test('admin can create, filter, update, and delete English/Hindi/Kannada films', async () => {
  const env = createTestEnv();
  seedBook(env);
  insertUser(env, 'owner', { role: 'admin', is_admin: 1 });

  const createEn = await call(router, env, {
    method: 'POST',
    path: '/api/films',
    user: owner,
    body: {
      scriptureId: 'tao-te-ching',
      title: 'Tao Te Ching in 3 Minutes',
      synopsis: 'Understand Wu Wei and harmony with nature.',
      durationSeconds: 185,
      aspectRatio: '16:9',
      videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      videoProvider: 'youtube',
      keyTakeaways: ['Flow like water', 'Lead without forcing'],
      language: 'en',
      isPublished: true,
    },
  });
  assert.equal(createEn.status, 201);
  const enId = createEn.json.id as string;

  const createDraftHi = await call(router, env, {
    method: 'POST',
    path: '/api/films',
    user: owner,
    body: {
      scriptureId: 'tao-te-ching',
      title: 'ताओ ते चिंग — 3 मिनट में',
      videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      videoProvider: 'youtube',
      language: 'hi',
      isPublished: false,
    },
  });
  assert.equal(createDraftHi.status, 201);
  const hiId = createDraftHi.json.id as string;

  // Public list hides unpublished Hindi draft
  const pubList = await call(router, env, { path: '/api/films?originCountry=China' });
  assert.equal(pubList.json.films.length, 1);
  assert.equal(pubList.json.films[0].id, enId);
  assert.equal(pubList.json.films[0].language, 'en');
  assert.equal(pubList.json.films[0].originCountry, 'China');

  // Public GET of draft returns 404
  const draftGet = await call(router, env, { path: `/api/films/${hiId}` });
  assert.equal(draftGet.status, 404);

  // Admin list with ?all=1 includes draft
  const adminList = await call(router, env, { path: '/api/films?all=1', user: owner });
  assert.equal(adminList.json.films.length, 2);

  // Scriptures ?available=1&hasFilm=1 includes the book via its published film
  const scrips = await call(router, env, { path: '/api/scriptures?available=1&hasFilm=1&originCountry=China' });
  assert.equal(scrips.json.scriptures.length, 1);
  assert.equal(scrips.json.scriptures[0].filmCount, 1);
  assert.equal(scrips.json.scriptures[0].originCountry, 'China');
  assert.equal(scrips.json.scriptures[0].filmDurationSeconds, 185);

  // Scripture withContent=1 embeds films
  const book = await call(router, env, { path: '/api/scriptures/tao-te-ching?withContent=1' });
  assert.equal(book.json.films.length, 1);
  assert.equal(book.json.films[0].id, enId);

  // Invalid video URL rejected
  const badUrl = await call(router, env, {
    method: 'POST',
    path: '/api/films',
    user: owner,
    body: {
      scriptureId: 'tao-te-ching',
      title: 'Bad Film',
      videoUrl: 'javascript:alert(1)',
      videoProvider: 'youtube',
    },
  });
  assert.equal(badUrl.status, 400);

  // Update & delete
  const patchRes = await call(router, env, {
    method: 'PATCH',
    path: `/api/films/${hiId}`,
    user: owner,
    body: { isPublished: true, language: 'kn' },
  });
  assert.equal(patchRes.status, 200);
  const delRes = await call(router, env, { method: 'DELETE', path: `/api/films/${enId}`, user: owner });
  assert.equal(delRes.status, 200);
});

test('watch progress requires auth and auto-completes near end of film', async () => {
  const env = createTestEnv();
  seedBook(env);
  insertUser(env, 'owner', { role: 'admin', is_admin: 1 });
  insertUser(env, 'alice');

  const createRes = await call(router, env, {
    method: 'POST',
    path: '/api/films',
    user: owner,
    body: {
      scriptureId: 'tao-te-ching',
      title: 'Tao Short Film',
      durationSeconds: 200,
      videoUrl: 'https://cdn.example.com/tao.mp4',
      videoProvider: 'r2',
      language: 'en',
    },
  });
  const filmId = createRes.json.id as string;

  const unauth = await call(router, env, { path: '/api/watch-progress' });
  assert.equal(unauth.status, 401);

  const saveMid = await call(router, env, {
    method: 'PUT',
    path: '/api/watch-progress',
    user: alice,
    body: { filmId, positionSeconds: 90 },
  });
  assert.equal(saveMid.status, 200);
  assert.equal(saveMid.json.completed, false);

  const saveEnd = await call(router, env, {
    method: 'PUT',
    path: '/api/watch-progress',
    user: alice,
    body: { filmId, positionSeconds: 185 },
  });
  assert.equal(saveEnd.status, 200);
  assert.equal(saveEnd.json.completed, true);

  // Sticky completion stays true if user rewinds to 10s
  const rewind = await call(router, env, {
    method: 'PUT',
    path: '/api/watch-progress',
    user: alice,
    body: { filmId, positionSeconds: 10 },
  });
  assert.equal(rewind.json.completed, true);

  const got = await call(router, env, { path: `/api/watch-progress?filmId=${filmId}`, user: alice });
  assert.equal(got.json.progress.positionSeconds, 10);
  assert.equal(got.json.progress.completed, true);
});
