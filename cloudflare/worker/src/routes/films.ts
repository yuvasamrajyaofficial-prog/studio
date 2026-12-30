import type { AuthUser, Env } from '../types';
import { isUserAdmin } from '../auth';
import { errorResponse, jsonResponse, requireJsonBody, safeJsonParse } from '../utils';
import {
  FILM_ASPECT_RATIOS,
  FILM_LANGUAGES,
  FILM_PROVIDERS,
  LIMITS,
  intInRange,
  invalid,
  oneOf,
  optionalOneOf,
  optionalString,
  optionalUrl,
  requiredString,
} from '../validation';

export interface FilmRow {
  id: string;
  scripture_id: string;
  chapter_id: string | null;
  title: string;
  synopsis: string;
  duration_seconds: number;
  aspect_ratio: string;
  video_url: string;
  video_provider: string;
  thumbnail_url: string | null;
  captions_vtt_url: string | null;
  key_takeaways_json: string;
  language: string;
  is_published: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
  scripture_title_json?: string;
  scripture_origin_country?: string;
  scripture_tradition?: string;
  scripture_estimated_read_minutes?: number | null;
  scripture_cover_image?: string | null;
}

export function mapFilm(row: FilmRow) {
  const scriptureTitle = row.scripture_title_json
    ? safeJsonParse<{ en?: string; sa?: string; hi?: string; kn?: string }>(row.scripture_title_json, {})
    : undefined;
  return {
    id: row.id,
    scriptureId: row.scripture_id,
    chapterId: row.chapter_id || undefined,
    title: row.title,
    synopsis: row.synopsis || '',
    durationSeconds: Number(row.duration_seconds || 0),
    aspectRatio: row.aspect_ratio || '16:9',
    videoUrl: row.video_url,
    videoProvider: row.video_provider || 'youtube',
    thumbnailUrl: row.thumbnail_url || undefined,
    captionsVttUrl: row.captions_vtt_url || undefined,
    keyTakeaways: safeJsonParse<string[]>(row.key_takeaways_json, []),
    language: row.language || 'en',
    isPublished: row.is_published === 1,
    orderIndex: Number(row.sort_order ?? 0),
    scriptureTitle: scriptureTitle?.en || undefined,
    originCountry: row.scripture_origin_country || undefined,
    tradition: row.scripture_tradition || undefined,
    estimatedReadMinutes:
      row.scripture_estimated_read_minutes !== null && row.scripture_estimated_read_minutes !== undefined
        ? Number(row.scripture_estimated_read_minutes)
        : undefined,
    scriptureCoverImage: row.scripture_cover_image || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function readKeyTakeaways(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) invalid('keyTakeaways', 'must be an array of strings');
  if (value.length > LIMITS.filmTakeawayCount) {
    invalid('keyTakeaways', `must have at most ${LIMITS.filmTakeawayCount} entries`);
  }
  return value.map((item, idx) =>
    requiredString(item, `keyTakeaways[${idx}]`, { max: LIMITS.filmTakeawayLength })
  );
}

function validateVideoUrl(value: unknown): string {
  const url = optionalUrl(value, 'videoUrl');
  if (!url) invalid('videoUrl', 'is required');
  return url;
}

export async function handleFilmsRoute(
  request: Request,
  env: Env,
  path: string,
  authUser: AuthUser | null
): Promise<Response | null> {
  const method = request.method;
  const url = new URL(request.url);

  // ---------- Films catalog ----------
  if (path === '/api/films' && method === 'GET') {
    const includeAll = url.searchParams.get('all') === '1';
    const scriptureId = url.searchParams.get('scriptureId');
    const language = url.searchParams.get('language');
    const originCountry = url.searchParams.get('originCountry');

    const conditions: string[] = [];
    const params: unknown[] = [];

    const isAdmin = includeAll && authUser !== null && (await isUserAdmin(authUser, env));
    if (!isAdmin) {
      conditions.push('f.is_published = 1');
    }
    if (scriptureId) {
      conditions.push('f.scripture_id = ?');
      params.push(scriptureId);
    }
    if (language) {
      conditions.push('f.language = ?');
      params.push(oneOf(language, 'language', FILM_LANGUAGES));
    }
    if (originCountry) {
      conditions.push('s.origin_country = ?');
      params.push(originCountry);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `
      SELECT f.*,
             s.title_json AS scripture_title_json,
             s.origin_country AS scripture_origin_country,
             s.tradition AS scripture_tradition,
             s.estimated_read_minutes AS scripture_estimated_read_minutes,
             s.cover_image AS scripture_cover_image
      FROM book_films f
      LEFT JOIN scriptures s ON s.id = f.scripture_id
      ${whereClause}
      ORDER BY f.sort_order ASC, f.created_at DESC
    `;
    const { results } = await env.DB.prepare(sql).bind(...params).all<FilmRow>();
    return jsonResponse({ films: results.map(mapFilm) });
  }

  if (path === '/api/films' && method === 'POST') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);

    const body = await requireJsonBody(request);
    const scriptureId = requiredString(body.scriptureId, 'scriptureId', { max: 128 });
    const exists = await env.DB.prepare('SELECT id FROM scriptures WHERE id = ? OR slug = ?')
      .bind(scriptureId, scriptureId)
      .first<{ id: string }>();
    if (!exists) return errorResponse('Scripture not found', 404);

    const id = optionalString(body.id, 'id', { max: 128 }) || `film_${crypto.randomUUID()}`;
    const chapterId = optionalString(body.chapterId, 'chapterId', { max: 128 }) ?? null;
    const title = requiredString(body.title, 'title', { max: LIMITS.filmTitle });
    const synopsis = optionalString(body.synopsis, 'synopsis', { max: LIMITS.filmSynopsis }) ?? '';
    const durationSeconds = intInRange(body.durationSeconds, 'durationSeconds', 10, 7200, 180);
    const aspectRatio = optionalOneOf(body.aspectRatio, 'aspectRatio', FILM_ASPECT_RATIOS) ?? '16:9';
    const videoUrl = validateVideoUrl(body.videoUrl);
    const videoProvider = optionalOneOf(body.videoProvider, 'videoProvider', FILM_PROVIDERS) ?? 'youtube';
    const thumbnailUrl = optionalUrl(body.thumbnailUrl, 'thumbnailUrl') ?? null;
    const captionsVttUrl = optionalUrl(body.captionsVttUrl, 'captionsVttUrl') ?? null;
    const keyTakeaways = readKeyTakeaways(body.keyTakeaways);
    const language = optionalOneOf(body.language, 'language', FILM_LANGUAGES) ?? 'en';
    const isPublished = body.isPublished === false ? 0 : 1;
    const orderIndex = intInRange(body.orderIndex, 'orderIndex', 0, 10000, 0);

    await env.DB.prepare(
      `INSERT INTO book_films (
        id, scripture_id, chapter_id, title, synopsis, duration_seconds, aspect_ratio,
        video_url, video_provider, thumbnail_url, captions_vtt_url, key_takeaways_json,
        language, is_published, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        exists.id,
        chapterId,
        title,
        synopsis,
        durationSeconds,
        aspectRatio,
        videoUrl,
        videoProvider,
        thumbnailUrl,
        captionsVttUrl,
        JSON.stringify(keyTakeaways),
        language,
        isPublished,
        orderIndex
      )
      .run();

    await env.DB.prepare("UPDATE scriptures SET updated_at = datetime('now') WHERE id = ?")
      .bind(exists.id)
      .run();

    return jsonResponse({ success: true, id, scriptureId: exists.id }, 201);
  }

  const filmMatch = path.match(/^\/api\/films\/([^/]+)$/);
  if (filmMatch) {
    const id = decodeURIComponent(filmMatch[1]);

    if (method === 'GET') {
      const row = await env.DB.prepare(
        `SELECT f.*,
                s.title_json AS scripture_title_json,
                s.origin_country AS scripture_origin_country,
                s.tradition AS scripture_tradition,
                s.estimated_read_minutes AS scripture_estimated_read_minutes,
                s.cover_image AS scripture_cover_image
         FROM book_films f
         LEFT JOIN scriptures s ON s.id = f.scripture_id
         WHERE f.id = ?`
      )
        .bind(id)
        .first<FilmRow>();
      if (!row) return errorResponse('Film not found', 404);
      if (row.is_published !== 1 && !(authUser && (await isUserAdmin(authUser, env)))) {
        return errorResponse('Film not found', 404);
      }
      return jsonResponse({ film: mapFilm(row) });
    }

    if (method === 'PATCH') {
      if (!authUser) return errorResponse('Unauthorized', 401);
      if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
      const existing = await env.DB.prepare('SELECT id, scripture_id FROM book_films WHERE id = ?')
        .bind(id)
        .first<{ id: string; scripture_id: string }>();
      if (!existing) return errorResponse('Film not found', 404);

      const body = await requireJsonBody(request);
      const updates: string[] = ["updated_at = datetime('now')"];
      const params: unknown[] = [];

      if (body.title !== undefined) {
        updates.push('title = ?');
        params.push(requiredString(body.title, 'title', { max: LIMITS.filmTitle }));
      }
      if (body.synopsis !== undefined) {
        updates.push('synopsis = ?');
        params.push(optionalString(body.synopsis, 'synopsis', { max: LIMITS.filmSynopsis }) ?? '');
      }
      if (body.chapterId !== undefined) {
        updates.push('chapter_id = ?');
        params.push(optionalString(body.chapterId, 'chapterId', { max: 128 }) ?? null);
      }
      if (body.durationSeconds !== undefined) {
        updates.push('duration_seconds = ?');
        params.push(intInRange(body.durationSeconds, 'durationSeconds', 10, 7200));
      }
      if (body.aspectRatio !== undefined) {
        updates.push('aspect_ratio = ?');
        params.push(oneOf(body.aspectRatio, 'aspectRatio', FILM_ASPECT_RATIOS));
      }
      if (body.videoUrl !== undefined) {
        updates.push('video_url = ?');
        params.push(validateVideoUrl(body.videoUrl));
      }
      if (body.videoProvider !== undefined) {
        updates.push('video_provider = ?');
        params.push(oneOf(body.videoProvider, 'videoProvider', FILM_PROVIDERS));
      }
      if (body.thumbnailUrl !== undefined) {
        updates.push('thumbnail_url = ?');
        params.push(optionalUrl(body.thumbnailUrl, 'thumbnailUrl') ?? null);
      }
      if (body.captionsVttUrl !== undefined) {
        updates.push('captions_vtt_url = ?');
        params.push(optionalUrl(body.captionsVttUrl, 'captionsVttUrl') ?? null);
      }
      if (body.keyTakeaways !== undefined) {
        updates.push('key_takeaways_json = ?');
        params.push(JSON.stringify(readKeyTakeaways(body.keyTakeaways)));
      }
      if (body.language !== undefined) {
        updates.push('language = ?');
        params.push(oneOf(body.language, 'language', FILM_LANGUAGES));
      }
      if (body.isPublished !== undefined) {
        updates.push('is_published = ?');
        params.push(body.isPublished ? 1 : 0);
      }
      if (body.orderIndex !== undefined) {
        updates.push('sort_order = ?');
        params.push(intInRange(body.orderIndex, 'orderIndex', 0, 10000));
      }

      params.push(id);
      await env.DB.prepare(`UPDATE book_films SET ${updates.join(', ')} WHERE id = ?`)
        .bind(...params)
        .run();
      await env.DB.prepare("UPDATE scriptures SET updated_at = datetime('now') WHERE id = ?")
        .bind(existing.scripture_id)
        .run();
      return jsonResponse({ success: true });
    }

    if (method === 'DELETE') {
      if (!authUser) return errorResponse('Unauthorized', 401);
      if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
      const existing = await env.DB.prepare('SELECT scripture_id FROM book_films WHERE id = ?')
        .bind(id)
        .first<{ scripture_id: string }>();
      if (!existing) return errorResponse('Film not found', 404);
      await env.DB.prepare('DELETE FROM book_films WHERE id = ?').bind(id).run();
      await env.DB.prepare("UPDATE scriptures SET updated_at = datetime('now') WHERE id = ?")
        .bind(existing.scripture_id)
        .run();
      return jsonResponse({ success: true });
    }
  }

  // ---------- Watch progress (per-user) ----------
  if (path === '/api/watch-progress') {
    if (!authUser) return errorResponse('Unauthorized', 401);

    if (method === 'GET') {
      const filmId = url.searchParams.get('filmId');
      if (filmId) {
        const row = await env.DB.prepare(
          'SELECT * FROM watch_progress WHERE user_id = ? AND film_id = ?'
        )
          .bind(authUser.uid, filmId)
          .first<{ film_id: string; position_seconds: number; completed: number; updated_at: string }>();
        return jsonResponse({
          progress: row
            ? {
                filmId: row.film_id,
                positionSeconds: Number(row.position_seconds || 0),
                completed: row.completed === 1,
                updatedAt: row.updated_at,
              }
            : null,
        });
      }
      const { results } = await env.DB.prepare(
        'SELECT * FROM watch_progress WHERE user_id = ? ORDER BY updated_at DESC LIMIT 100'
      )
        .bind(authUser.uid)
        .all<{ film_id: string; position_seconds: number; completed: number; updated_at: string }>();
      return jsonResponse({
        progress: results.map((row) => ({
          filmId: row.film_id,
          positionSeconds: Number(row.position_seconds || 0),
          completed: row.completed === 1,
          updatedAt: row.updated_at,
        })),
      });
    }

    if (method === 'PUT' || method === 'POST') {
      const body = await requireJsonBody(request);
      const filmId = requiredString(body.filmId, 'filmId', { max: 128 });
      const film = await env.DB.prepare('SELECT id, duration_seconds FROM book_films WHERE id = ?')
        .bind(filmId)
        .first<{ id: string; duration_seconds: number }>();
      if (!film) return errorResponse('Film not found', 404);

      const positionSeconds = intInRange(body.positionSeconds, 'positionSeconds', 0, 86400, 0);
      const autoComplete = film.duration_seconds > 0 && positionSeconds >= Math.floor(film.duration_seconds * 0.9);
      const completed = body.completed === true || autoComplete ? 1 : 0;

      const saved = await env.DB.prepare(
        `INSERT INTO watch_progress (user_id, film_id, position_seconds, completed, updated_at)
         VALUES (?, ?, ?, ?, datetime('now'))
         ON CONFLICT(user_id, film_id) DO UPDATE SET
           position_seconds = excluded.position_seconds,
           completed = MAX(watch_progress.completed, excluded.completed),
           updated_at = datetime('now')
         RETURNING position_seconds, completed`
      )
        .bind(authUser.uid, filmId, positionSeconds, completed)
        .first<{ position_seconds: number; completed: number }>();

      return jsonResponse({
        success: true,
        filmId,
        positionSeconds: Number(saved?.position_seconds ?? positionSeconds),
        completed: saved?.completed === 1,
      });
    }
  }

  return null;
}
