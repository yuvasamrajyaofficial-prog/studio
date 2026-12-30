import type { AuthUser, Env } from '../types';
import { isUserAdmin } from '../auth';
import { errorResponse, jsonResponse, readJsonBody, safeJsonParse } from '../utils';
import { mapFilm, type FilmRow } from './films';

interface ScriptureRow {
  id: string;
  slug: string;
  title_json: string;
  description_json: string;
  category: string;
  tradition: string;
  yuga: string;
  author: string | null;
  cover_image: string | null;
  languages_json: string;
  tags_json: string;
  total_chapters: number;
  total_verses: number;
  pdf_count?: number;
  film_count?: number;
  film_duration_seconds?: number | null;
  origin_country?: string | null;
  era_label?: string | null;
  estimated_read_minutes?: number | null;
  source_license?: string | null;
  source_url?: string | null;
  is_published: number;
  created_at: string;
  updated_at: string;
}

interface ChapterRow {
  id: string;
  scripture_id: string;
  number: number;
  slug: string;
  title_json: string;
  summary_json: string;
  verses_count: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface VerseRow {
  id: string;
  scripture_id: string;
  chapter_id: string;
  number: number;
  text_json: string;
  transliteration: string | null;
  translations_json: string;
  meaning: string | null;
  commentary_json: string;
  word_by_word_json: string;
  audio_url: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

function mapScripture(row: ScriptureRow) {
  return {
    id: row.id,
    slug: row.slug,
    title: safeJsonParse(row.title_json, { en: row.id, sa: '' }),
    description: safeJsonParse(row.description_json, { en: '' }),
    category: row.category,
    tradition: row.tradition,
    yuga: row.yuga,
    author: row.author || 'Unknown',
    coverImage: row.cover_image || '',
    languages: safeJsonParse(row.languages_json, ['en', 'sa']),
    tags: safeJsonParse(row.tags_json, []),
    totalChapters: row.total_chapters,
    verses: row.total_verses,
    pdfCount: Number(row.pdf_count || 0),
    filmCount: Number(row.film_count || 0),
    filmDurationSeconds:
      row.film_duration_seconds !== null && row.film_duration_seconds !== undefined
        ? Number(row.film_duration_seconds)
        : undefined,
    originCountry: row.origin_country || 'India',
    eraLabel: row.era_label || undefined,
    estimatedReadMinutes:
      row.estimated_read_minutes !== null && row.estimated_read_minutes !== undefined
        ? Number(row.estimated_read_minutes)
        : undefined,
    sourceLicense: row.source_license || 'Public Domain',
    sourceUrl: row.source_url || undefined,
    isPublished: row.is_published === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapChapter(row: ChapterRow) {
  return {
    id: row.id,
    scriptureId: row.scripture_id,
    number: row.number,
    slug: row.slug,
    title: safeJsonParse(row.title_json, { en: `Chapter ${row.number}`, sa: '' }),
    summary: safeJsonParse(row.summary_json, { en: '' }),
    versesCount: row.verses_count,
    order: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapVerse(row: VerseRow) {
  const textObj = safeJsonParse<Record<string, string>>(row.text_json, { original: '' });
  const translationsObj = safeJsonParse<Record<string, string>>(row.translations_json, { en: '' });
  return {
    id: row.id,
    scriptureId: row.scripture_id,
    chapterId: row.chapter_id,
    number: row.number,
    text: textObj,
    content: {
      sa: textObj.original || textObj.sa || '',
      en: translationsObj.en || '',
      hi: translationsObj.hi,
      kn: translationsObj.kn,
    },
    transliteration: row.transliteration || textObj.transliteration || '',
    translations: translationsObj,
    meaning: row.meaning || undefined,
    commentary: safeJsonParse(row.commentary_json, {}),
    wordByWord: safeJsonParse(row.word_by_word_json, {}),
    audioUrl: row.audio_url || undefined,
    order: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function recalculateCounts(env: Env, scriptureId: string) {
  const chRow = await env.DB.prepare('SELECT COUNT(*) as cnt FROM chapters WHERE scripture_id = ?')
    .bind(scriptureId)
    .first<{ cnt: number }>();
  const vRow = await env.DB.prepare('SELECT COUNT(*) as cnt FROM verses WHERE scripture_id = ?')
    .bind(scriptureId)
    .first<{ cnt: number }>();
  const totalChapters = chRow?.cnt ?? 0;
  const totalVerses = vRow?.cnt ?? 0;
  await env.DB.prepare(
    "UPDATE scriptures SET total_chapters = ?, total_verses = ?, updated_at = datetime('now') WHERE id = ?"
  )
    .bind(totalChapters, totalVerses, scriptureId)
    .run();
  return { totalChapters, totalVerses };
}

export async function handleScripturesRoute(
  request: Request,
  env: Env,
  path: string,
  authUser: AuthUser | null
): Promise<Response | null> {
  const method = request.method;

  // List all scriptures (or only available books with ?available=1)
  if (path === '/api/scriptures' && method === 'GET') {
    const url = new URL(request.url);
    const availableOnly = url.searchParams.get('available') === '1';
    const originCountry = url.searchParams.get('originCountry');
    const hasFilm = url.searchParams.get('hasFilm') === '1';
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (availableOnly) {
      conditions.push(`s.is_published = 1 AND (
        s.total_chapters > 0
        OR s.total_verses > 0
        OR EXISTS (SELECT 1 FROM media m WHERE m.scripture_id = s.id AND m.file_type = 'pdf')
        OR EXISTS (SELECT 1 FROM book_films f WHERE f.scripture_id = s.id AND f.is_published = 1)
      )`);
    }
    if (originCountry) {
      conditions.push('s.origin_country = ?');
      params.push(originCountry);
    }
    if (hasFilm) {
      conditions.push('EXISTS (SELECT 1 FROM book_films f WHERE f.scripture_id = s.id AND f.is_published = 1)');
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `
      SELECT s.*,
        (SELECT COUNT(*) FROM media m WHERE m.scripture_id = s.id AND m.file_type = 'pdf') AS pdf_count,
        (SELECT COUNT(*) FROM book_films f WHERE f.scripture_id = s.id AND f.is_published = 1) AS film_count,
        (SELECT MIN(f.duration_seconds) FROM book_films f WHERE f.scripture_id = s.id AND f.is_published = 1 AND f.chapter_id IS NULL) AS film_duration_seconds
      FROM scriptures s
      ${whereSql}
      ORDER BY s.updated_at DESC, s.id ASC
    `;
    const { results } = await env.DB.prepare(sql).bind(...params).all<ScriptureRow>();
    return jsonResponse({ scriptures: results.map(mapScripture) });
  }

  // Create scripture (admin)
  if (path === '/api/scriptures' && method === 'POST') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
    const body = await readJsonBody<Record<string, any>>(request);
    if (!body) return errorResponse('Invalid JSON', 400);

    const id = body.slug || body.id || crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO scriptures (
        id, slug, title_json, description_json, category, tradition, yuga,
        author, cover_image, languages_json, tags_json, is_published,
        origin_country, era_label, estimated_read_minutes, source_license, source_url
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        body.slug || id,
        JSON.stringify(body.title || { en: id, sa: '' }),
        JSON.stringify(body.description || { en: '' }),
        body.category || 'Vedas',
        body.tradition || body.category || 'Hinduism',
        body.yuga || 'Timeless',
        body.author || 'Unknown',
        body.coverImage || '',
        JSON.stringify(body.languages || ['en', 'sa']),
        JSON.stringify(body.tags || []),
        body.isPublished === false ? 0 : 1,
        body.originCountry || 'India',
        body.eraLabel || null,
        body.estimatedReadMinutes !== undefined ? Number(body.estimatedReadMinutes) : null,
        body.sourceLicense || 'Public Domain',
        body.sourceUrl || null
      )
      .run();
    return jsonResponse({ success: true, id });
  }

  // Recalculate counts
  const recalcMatch = path.match(/^\/api\/scriptures\/([^/]+)\/recalculate$/);
  if (recalcMatch && method === 'POST') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
    const scriptureId = decodeURIComponent(recalcMatch[1]);
    const counts = await recalculateCounts(env, scriptureId);
    return jsonResponse({ success: true, ...counts });
  }

  // Chapters for a scripture
  const chaptersListMatch = path.match(/^\/api\/scriptures\/([^/]+)\/chapters$/);
  if (chaptersListMatch) {
    const scriptureId = decodeURIComponent(chaptersListMatch[1]);
    if (method === 'GET') {
      const { results } = await env.DB.prepare(
        'SELECT * FROM chapters WHERE scripture_id = ? ORDER BY number ASC'
      )
        .bind(scriptureId)
        .all<ChapterRow>();
      return jsonResponse({ chapters: results.map(mapChapter) });
    }
    if (method === 'POST') {
      if (!authUser) return errorResponse('Unauthorized', 401);
      if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
      const body = await readJsonBody<Record<string, any>>(request);
      if (!body) return errorResponse('Invalid JSON', 400);
      const num = Number(body.number || 1);
      const id = body.id || `${scriptureId}-ch${num}-${crypto.randomUUID().slice(0, 6)}`;
      await env.DB.prepare(
        `INSERT INTO chapters (id, scripture_id, number, slug, title_json, summary_json, verses_count, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          id,
          scriptureId,
          num,
          body.slug || `chapter-${num}`,
          JSON.stringify(body.title || { en: `Chapter ${num}`, sa: '' }),
          JSON.stringify(body.summary || { en: '' }),
          Number(body.versesCount || 0),
          Number(body.order || num)
        )
        .run();
      await recalculateCounts(env, scriptureId);
      return jsonResponse({ success: true, id });
    }
  }

  // Single chapter + verses
  const chapterMatch = path.match(/^\/api\/scriptures\/([^/]+)\/chapters\/([^/]+)$/);
  if (chapterMatch) {
    const scriptureId = decodeURIComponent(chapterMatch[1]);
    const chapterId = decodeURIComponent(chapterMatch[2]);
    if (method === 'GET') {
      const ch = await env.DB.prepare(
        'SELECT * FROM chapters WHERE (id = ? OR slug = ?) AND scripture_id = ?'
      )
        .bind(chapterId, chapterId, scriptureId)
        .first<ChapterRow>();
      if (!ch) return errorResponse('Chapter not found', 404);
      const { results } = await env.DB.prepare(
        'SELECT * FROM verses WHERE chapter_id = ? ORDER BY number ASC'
      )
        .bind(ch.id)
        .all<VerseRow>();
      return jsonResponse({ chapter: mapChapter(ch), verses: results.map(mapVerse) });
    }
    if (method === 'PATCH') {
      if (!authUser) return errorResponse('Unauthorized', 401);
      if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
      const body = await readJsonBody<Record<string, any>>(request);
      if (!body) return errorResponse('Invalid JSON', 400);
      await env.DB.prepare(
        `UPDATE chapters SET
          number = COALESCE(?, number),
          title_json = COALESCE(?, title_json),
          summary_json = COALESCE(?, summary_json),
          updated_at = datetime('now')
         WHERE id = ? AND scripture_id = ?`
      )
        .bind(
          body.number ?? null,
          body.title ? JSON.stringify(body.title) : null,
          body.summary ? JSON.stringify(body.summary) : null,
          chapterId,
          scriptureId
        )
        .run();
      return jsonResponse({ success: true });
    }
    if (method === 'DELETE') {
      if (!authUser) return errorResponse('Unauthorized', 401);
      if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
      await env.DB.prepare('DELETE FROM chapters WHERE id = ? AND scripture_id = ?')
        .bind(chapterId, scriptureId)
        .run();
      await recalculateCounts(env, scriptureId);
      return jsonResponse({ success: true });
    }
  }

  // Verses under chapter
  const versesMatch = path.match(/^\/api\/chapters\/([^/]+)\/verses$/);
  if (versesMatch) {
    const chapterId = decodeURIComponent(versesMatch[1]);
    if (method === 'GET') {
      const { results } = await env.DB.prepare(
        'SELECT * FROM verses WHERE chapter_id = ? ORDER BY number ASC'
      )
        .bind(chapterId)
        .all<VerseRow>();
      return jsonResponse({ verses: results.map(mapVerse) });
    }
    if (method === 'POST') {
      if (!authUser) return errorResponse('Unauthorized', 401);
      if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
      const body = await readJsonBody<Record<string, any>>(request);
      if (!body) return errorResponse('Invalid JSON', 400);

      const ch = await env.DB.prepare('SELECT scripture_id FROM chapters WHERE id = ?')
        .bind(chapterId)
        .first<{ scripture_id: string }>();
      const scriptureId = body.scriptureId || ch?.scripture_id || '';
      const num = Number(body.number || 1);
      const id = body.id || `${chapterId}-v${num}-${crypto.randomUUID().slice(0, 6)}`;

      const textObj = body.text || {
        original: body.content?.sa || '',
        transliteration: body.transliteration || '',
      };
      const translationsObj = body.translations || {
        en: body.content?.en || '',
        hi: body.content?.hi,
        kn: body.content?.kn,
      };
      const meaningStr =
        typeof body.meaning === 'string' ? body.meaning : body.meaning?.en || null;

      await env.DB.prepare(
        `INSERT INTO verses (
          id, scripture_id, chapter_id, number, text_json, transliteration,
          translations_json, meaning, commentary_json, word_by_word_json, audio_url, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          id,
          scriptureId,
          chapterId,
          num,
          JSON.stringify(textObj),
          body.transliteration || textObj.transliteration || '',
          JSON.stringify(translationsObj),
          meaningStr,
          JSON.stringify(body.commentary || {}),
          JSON.stringify(body.wordByWord || {}),
          body.audioUrl || null,
          Number(body.order || num)
        )
        .run();

      await env.DB.prepare(
        "UPDATE chapters SET verses_count = (SELECT COUNT(*) FROM verses WHERE chapter_id = ?), updated_at = datetime('now') WHERE id = ?"
      )
        .bind(chapterId, chapterId)
        .run();
      if (scriptureId) await recalculateCounts(env, scriptureId);

      return jsonResponse({ success: true, id });
    }
  }

  // Update/Delete single verse
  const singleVerseMatch = path.match(/^\/api\/verses\/([^/]+)$/);
  if (singleVerseMatch) {
    const verseId = decodeURIComponent(singleVerseMatch[1]);
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);

    if (method === 'PATCH') {
      const body = await readJsonBody<Record<string, any>>(request);
      if (!body) return errorResponse('Invalid JSON', 400);
      await env.DB.prepare(
        `UPDATE verses SET
          number = COALESCE(?, number),
          text_json = COALESCE(?, text_json),
          transliteration = COALESCE(?, transliteration),
          translations_json = COALESCE(?, translations_json),
          meaning = COALESCE(?, meaning),
          commentary_json = COALESCE(?, commentary_json),
          audio_url = COALESCE(?, audio_url),
          updated_at = datetime('now')
         WHERE id = ?`
      )
        .bind(
          body.number ?? null,
          body.text ? JSON.stringify(body.text) : null,
          body.transliteration ?? null,
          body.translations ? JSON.stringify(body.translations) : null,
          typeof body.meaning === 'string' ? body.meaning : body.meaning?.en ?? null,
          body.commentary ? JSON.stringify(body.commentary) : null,
          body.audioUrl ?? null,
          verseId
        )
        .run();
      return jsonResponse({ success: true });
    }

    if (method === 'DELETE') {
      const row = await env.DB.prepare('SELECT scripture_id, chapter_id FROM verses WHERE id = ?')
        .bind(verseId)
        .first<{ scripture_id: string; chapter_id: string }>();
      await env.DB.prepare('DELETE FROM verses WHERE id = ?').bind(verseId).run();
      if (row?.chapter_id) {
        await env.DB.prepare(
          "UPDATE chapters SET verses_count = (SELECT COUNT(*) FROM verses WHERE chapter_id = ?), updated_at = datetime('now') WHERE id = ?"
        )
          .bind(row.chapter_id, row.chapter_id)
          .run();
      }
      if (row?.scripture_id) await recalculateCounts(env, row.scripture_id);
      return jsonResponse({ success: true });
    }
  }

  // Single scripture by ID or slug
  const singleScriptureMatch = path.match(/^\/api\/scriptures\/([^/]+)$/);
  if (singleScriptureMatch) {
    const id = decodeURIComponent(singleScriptureMatch[1]);
    if (method === 'GET') {
      const url = new URL(request.url);
      const withContent = url.searchParams.get('withContent') === '1';
      const row = await env.DB.prepare(
        `SELECT s.*,
           (SELECT COUNT(*) FROM media m WHERE m.scripture_id = s.id AND m.file_type = 'pdf') AS pdf_count,
           (SELECT COUNT(*) FROM book_films f WHERE f.scripture_id = s.id AND f.is_published = 1) AS film_count,
           (SELECT MIN(f.duration_seconds) FROM book_films f WHERE f.scripture_id = s.id AND f.is_published = 1 AND f.chapter_id IS NULL) AS film_duration_seconds
         FROM scriptures s
         WHERE s.id = ? OR s.slug = ?`
      )
        .bind(id, id)
        .first<ScriptureRow>();
      if (!row) return errorResponse('Scripture not found', 404);

      if (!withContent) {
        return jsonResponse({ scripture: mapScripture(row) });
      }

      const [chaptersRes, versesRes, mediaRes, filmsRes] = await Promise.all([
        env.DB.prepare('SELECT * FROM chapters WHERE scripture_id = ? ORDER BY number ASC')
          .bind(row.id)
          .all<ChapterRow>(),
        env.DB.prepare('SELECT * FROM verses WHERE scripture_id = ? ORDER BY sort_order ASC, number ASC')
          .bind(row.id)
          .all<VerseRow>(),
        env.DB.prepare(
          'SELECT * FROM media WHERE scripture_id = ? ORDER BY order_index ASC, uploaded_at DESC'
        )
          .bind(row.id)
          .all<Record<string, any>>(),
        env.DB.prepare(
          'SELECT * FROM book_films WHERE scripture_id = ? AND is_published = 1 ORDER BY sort_order ASC, created_at DESC'
        )
          .bind(row.id)
          .all<FilmRow>(),
      ]);

      return jsonResponse({
        scripture: mapScripture(row),
        chapters: chaptersRes.results.map(mapChapter),
        verses: versesRes.results.map(mapVerse),
        media: mediaRes.results.map((m) => ({
          id: m.id,
          title: m.title,
          description: m.description || '',
          fileUrl: m.file_url,
          fileType: m.file_type,
          fileName: m.file_name,
          orderIndex: m.order_index ?? 0,
          scriptureId: m.scripture_id || undefined,
          storagePath: m.storage_path || undefined,
          uploadedAt: m.uploaded_at,
        })),
        films: filmsRes.results.map(mapFilm),
      });
    }
    if (method === 'PATCH') {
      if (!authUser) return errorResponse('Unauthorized', 401);
      if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
      const body = await readJsonBody<Record<string, any>>(request);
      if (!body) return errorResponse('Invalid JSON', 400);
      await env.DB.prepare(
        `UPDATE scriptures SET
          title_json = COALESCE(?, title_json),
          description_json = COALESCE(?, description_json),
          category = COALESCE(?, category),
          tradition = COALESCE(?, tradition),
          yuga = COALESCE(?, yuga),
          author = COALESCE(?, author),
          cover_image = COALESCE(?, cover_image),
          tags_json = COALESCE(?, tags_json),
          origin_country = COALESCE(?, origin_country),
          era_label = COALESCE(?, era_label),
          estimated_read_minutes = COALESCE(?, estimated_read_minutes),
          source_license = COALESCE(?, source_license),
          source_url = COALESCE(?, source_url),
          is_published = COALESCE(?, is_published),
          updated_at = datetime('now')
         WHERE id = ?`
      )
        .bind(
          body.title ? JSON.stringify(body.title) : null,
          body.description ? JSON.stringify(body.description) : null,
          body.category ?? null,
          body.tradition ?? null,
          body.yuga ?? null,
          body.author ?? null,
          body.coverImage ?? null,
          body.tags ? JSON.stringify(body.tags) : null,
          body.originCountry ?? null,
          body.eraLabel ?? null,
          body.estimatedReadMinutes !== undefined ? Number(body.estimatedReadMinutes) : null,
          body.sourceLicense ?? null,
          body.sourceUrl ?? null,
          body.isPublished === undefined ? null : body.isPublished ? 1 : 0,
          id
        )
        .run();
      return jsonResponse({ success: true });
    }
    if (method === 'DELETE') {
      if (!authUser) return errorResponse('Unauthorized', 401);
      if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
      await env.DB.prepare('DELETE FROM scriptures WHERE id = ?').bind(id).run();
      return jsonResponse({ success: true });
    }
  }

  return null;
}
