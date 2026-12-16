import type { AuthUser, Env } from '../types';
import { isUserAdmin } from '../auth';
import { HttpError, errorResponse, jsonResponse, readJsonBody, requireJsonBody, safeJsonParse, todayUtc } from '../utils';
import { LIMITS, intInRange, optionalString, requiredEmail, requiredString } from '../validation';

/** Karma granted for one daily sadhana check-in. */
export const SADHANA_KARMA = 15;

/**
 * Soft limit for unauthenticated public forms, keyed by client IP. Uses the Workers
 * Rate Limiting binding when configured; without it (local dev, tests) requests pass.
 */
async function enforcePublicFormLimit(request: Request, env: Env, form: string): Promise<void> {
  if (!env.PUBLIC_FORM_LIMITER) return;
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const { success } = await env.PUBLIC_FORM_LIMITER.limit({ key: `${form}:${ip}` });
  if (!success) {
    throw new HttpError(429, 'Too many requests. Please try again in a minute.', 'RATE_LIMITED');
  }
}

function computeStreak(datesDesc: string[], todayStr: string): number {
  if (datesDesc.length === 0) return 0;
  const uniqueDates = Array.from(new Set(datesDesc)).sort((a, b) => (a > b ? -1 : 1));
  const today = new Date(`${todayStr}T00:00:00Z`);
  const latest = new Date(`${uniqueDates[0]}T00:00:00Z`);
  const diffDaysFromToday = Math.round((today.getTime() - latest.getTime()) / 86400000);
  if (diffDaysFromToday > 1) return 0;

  let streak = 1;
  for (let i = 1; i < uniqueDates.length; i++) {
    const prev = new Date(`${uniqueDates[i - 1]}T00:00:00Z`);
    const curr = new Date(`${uniqueDates[i]}T00:00:00Z`);
    const diff = Math.round((prev.getTime() - curr.getTime()) / 86400000);
    if (diff === 1) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

export async function handleFeaturesRoute(
  request: Request,
  env: Env,
  path: string,
  authUser: AuthUser | null
): Promise<Response | null> {
  const method = request.method;
  const url = new URL(request.url);

  // --- PUBLIC LIBRARY & PLATFORM STATS ---
  if (path === '/api/stats/public' && method === 'GET') {
    const [books, pdfs, chapters, verses, blogs, posts, users] = await Promise.all([
      env.DB.prepare('SELECT COUNT(*) as c FROM scriptures WHERE is_published = 1').first<{ c: number }>(),
      env.DB.prepare("SELECT COUNT(*) as c FROM media WHERE file_type = 'pdf'").first<{ c: number }>(),
      env.DB.prepare('SELECT COUNT(*) as c FROM chapters').first<{ c: number }>(),
      env.DB.prepare('SELECT COUNT(*) as c FROM verses').first<{ c: number }>(),
      env.DB.prepare('SELECT COUNT(*) as c FROM blogs WHERE published = 1').first<{ c: number }>(),
      env.DB.prepare('SELECT COUNT(*) as c FROM posts').first<{ c: number }>(),
      env.DB.prepare('SELECT COUNT(*) as c FROM users').first<{ c: number }>(),
    ]);
    return jsonResponse({
      publishedBooks: books?.c ?? 0,
      pdfBooks: pdfs?.c ?? 0,
      chapters: chapters?.c ?? 0,
      verses: verses?.c ?? 0,
      publishedBlogs: blogs?.c ?? 0,
      communityPosts: posts?.c ?? 0,
      seekers: users?.c ?? 0,
    });
  }

  // --- READING PROGRESS (/api/progress) ---
  if (path === '/api/progress') {
    if (!authUser) return errorResponse('Unauthorized', 401);

    if (method === 'GET') {
      const scriptureId = url.searchParams.get('scriptureId');
      if (scriptureId) {
        const row = await env.DB.prepare(
          'SELECT * FROM reading_progress WHERE user_id = ? AND scripture_id = ?'
        )
          .bind(authUser.uid, scriptureId)
          .first<Record<string, any>>();
        return jsonResponse({
          progress: row
            ? {
                scriptureId: row.scripture_id,
                mediaId: row.media_id || undefined,
                chapterId: row.chapter_id || undefined,
                currentPage: row.current_page,
                totalPages: row.total_pages,
                percentComplete: row.percent_complete,
                lastReadAt: row.last_read_at,
              }
            : null,
        });
      }

      const { results } = await env.DB.prepare(
        `SELECT rp.*, s.title_json, s.category, s.cover_image
         FROM reading_progress rp
         LEFT JOIN scriptures s ON s.id = rp.scripture_id
         WHERE rp.user_id = ?
         ORDER BY rp.last_read_at DESC`
      )
        .bind(authUser.uid)
        .all<Record<string, any>>();

      return jsonResponse({
        progress: results.map((r) => ({
          scriptureId: r.scripture_id,
          mediaId: r.media_id || undefined,
          chapterId: r.chapter_id || undefined,
          currentPage: r.current_page,
          totalPages: r.total_pages,
          percentComplete: r.percent_complete,
          lastReadAt: r.last_read_at,
          scriptureTitle: safeJsonParse<{ en?: string; sa?: string }>(r.title_json, { en: r.scripture_id }),
          category: r.category || 'Scripture',
          coverImage: r.cover_image || '',
        })),
      });
    }

    if (method === 'PUT' || method === 'POST') {
      const body = await readJsonBody<{
        scriptureId: string;
        mediaId?: string;
        chapterId?: string;
        currentPage: number;
        totalPages: number;
        deltaMinutes?: number;
      }>(request);

      if (!body) return errorResponse('Request body must be a JSON object', 400);
      body.scriptureId = requiredString(body.scriptureId, 'scriptureId', { max: 128 });
      body.mediaId = optionalString(body.mediaId, 'mediaId', { max: 128 }) ?? undefined;
      body.chapterId = optionalString(body.chapterId, 'chapterId', { max: 128 }) ?? undefined;

      const totalPages = Math.min(100_000, Math.max(1, Math.floor(Number(body.totalPages || 1))));
      const currentPage = Math.min(totalPages, Math.max(1, Math.floor(Number(body.currentPage || 1))));
      const percent = Math.min(100, Math.round((currentPage / totalPages) * 100));

      const existing = await env.DB.prepare(
        'SELECT current_page FROM reading_progress WHERE user_id = ? AND scripture_id = ?'
      )
        .bind(authUser.uid, body.scriptureId)
        .first<{ current_page: number }>();

      await env.DB.prepare(
        `INSERT INTO reading_progress (user_id, scripture_id, media_id, chapter_id, current_page, total_pages, percent_complete, last_read_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT(user_id, scripture_id) DO UPDATE SET
           media_id = COALESCE(NULLIF(excluded.media_id, ''), reading_progress.media_id),
           chapter_id = COALESCE(NULLIF(excluded.chapter_id, ''), reading_progress.chapter_id),
           current_page = excluded.current_page,
           total_pages = MAX(1, excluded.total_pages),
           percent_complete = excluded.percent_complete,
           last_read_at = datetime('now')`
      )
        .bind(
          authUser.uid,
          body.scriptureId,
          body.mediaId || '',
          body.chapterId || '',
          currentPage,
          totalPages,
          percent
        )
        .run();

      // Update user stats snapshot
      const userRow = await env.DB.prepare('SELECT stats_json FROM users WHERE uid = ?')
        .bind(authUser.uid)
        .first<{ stats_json: string }>();
      const stats = safeJsonParse<Record<string, any>>(userRow?.stats_json, {});
      stats.lastScriptureId = body.scriptureId;
      stats.lastPage = currentPage;
      if (!existing) {
        stats.scripturesRead = Number(stats.scripturesRead || 0) + 1;
      } else if (currentPage > existing.current_page) {
        stats.versesRead = Number(stats.versesRead || 0) + Math.min(5, currentPage - existing.current_page);
      }
      if (body.deltaMinutes && Number.isFinite(body.deltaMinutes) && body.deltaMinutes > 0) {
        stats.totalReadingTime = Number(stats.totalReadingTime || 0) + Math.min(60, Math.round(body.deltaMinutes));
      }
      await env.DB.prepare("UPDATE users SET stats_json = ?, updated_at = datetime('now') WHERE uid = ?")
        .bind(JSON.stringify(stats), authUser.uid)
        .run();

      return jsonResponse({ success: true, currentPage, totalPages, percentComplete: percent });
    }
  }

  // --- BOOKMARKS (/api/bookmarks) ---
  if (path === '/api/bookmarks') {
    if (!authUser) return errorResponse('Unauthorized', 401);

    if (method === 'GET') {
      const scriptureId = url.searchParams.get('scriptureId');
      const { results } = scriptureId
        ? await env.DB.prepare(
            'SELECT * FROM bookmarks WHERE user_id = ? AND scripture_id = ? ORDER BY page_number ASC, created_at DESC'
          )
            .bind(authUser.uid, scriptureId)
            .all<Record<string, any>>()
        : await env.DB.prepare(
            'SELECT * FROM bookmarks WHERE user_id = ? ORDER BY created_at DESC'
          )
            .bind(authUser.uid)
            .all<Record<string, any>>();

      return jsonResponse({
        bookmarks: results.map((b) => ({
          id: b.id,
          scriptureId: b.scripture_id,
          chapterId: b.chapter_id || undefined,
          pageNumber: b.page_number,
          label: b.label,
          note: b.note || '',
          createdAt: b.created_at,
        })),
      });
    }

    if (method === 'POST') {
      const body = await readJsonBody<{
        scriptureId: string;
        chapterId?: string;
        pageNumber: number;
        label?: string;
        note?: string;
      }>(request);
      if (!body) return errorResponse('Request body must be a JSON object', 400);
      const scriptureId = requiredString(body.scriptureId, 'scriptureId', { max: 128 });
      const chapterId = optionalString(body.chapterId, 'chapterId', { max: 128 }) || '';
      const label = optionalString(body.label, 'label', { max: 200 });
      const note = optionalString(body.note, 'note', { max: 2000 }) || '';

      const id = crypto.randomUUID();
      const pageNum = Math.min(100_000, Math.max(1, Math.floor(Number(body.pageNumber || 1))));
      await env.DB.prepare(
        `INSERT INTO bookmarks (id, user_id, scripture_id, chapter_id, page_number, label, note)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          id,
          authUser.uid,
          scriptureId,
          chapterId,
          pageNum,
          label || `Page ${pageNum}`,
          note
        )
        .run();

      return jsonResponse({ success: true, id });
    }
  }

  const bookmarkMatch = path.match(/^\/api\/bookmarks\/([^/]+)$/);
  if (bookmarkMatch && method === 'DELETE') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    const id = decodeURIComponent(bookmarkMatch[1]);
    await env.DB.prepare('DELETE FROM bookmarks WHERE id = ? AND user_id = ?')
      .bind(id, authUser.uid)
      .run();
    return jsonResponse({ success: true });
  }

  // --- DAILY SADHANA CHECK-INS (/api/sadhana) ---
  if (path === '/api/sadhana' && method === 'GET') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    const todayStr = new Date().toISOString().split('T')[0];
    const { results } = await env.DB.prepare(
      'SELECT * FROM sadhana_logs WHERE user_id = ? ORDER BY log_date DESC, created_at DESC LIMIT 60'
    )
      .bind(authUser.uid)
      .all<Record<string, any>>();

    const dates = results.map((r) => String(r.log_date));
    const currentStreak = computeStreak(dates, todayStr);
    const todayCompleted = dates.includes(todayStr);

    return jsonResponse({
      todayCompleted,
      currentStreak,
      totalCompleted: results.length,
      logs: results.map((r) => ({
        id: r.id,
        logDate: r.log_date,
        sadhanaType: r.sadhana_type,
        title: r.title,
        notes: r.notes || '',
        durationMinutes: r.duration_minutes,
        karmaAwarded: r.karma_awarded,
        createdAt: r.created_at,
      })),
    });
  }

  if (path === '/api/sadhana/check-in' && method === 'POST') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    const body = await readJsonBody<{
      logDate?: string;
      sadhanaType?: string;
      title?: string;
      notes?: string;
      durationMinutes?: number;
    }>(request);

    // The server decides the date and type: a client-chosen date or type would let anyone
    // backfill unlimited past days (and karma). One check-in per user per UTC day.
    const logDate = todayUtc();
    const sadhanaType = 'daily';
    const title = optionalString(body?.title, 'title', { max: LIMITS.sadhanaTitle }) || 'Daily Sadhana Practice';
    const notes = optionalString(body?.notes, 'notes', { max: LIMITS.sadhanaNotes }) || '';
    const durationMinutes = intInRange(body?.durationMinutes, 'durationMinutes', 0, 600, 10);

    const existing = await env.DB.prepare(
      'SELECT id FROM sadhana_logs WHERE user_id = ? AND log_date = ? AND sadhana_type = ?'
    )
      .bind(authUser.uid, logDate, sadhanaType)
      .first();

    if (existing) {
      return jsonResponse({ success: true, alreadyCompleted: true, karmaAwarded: 0 });
    }

    const id = crypto.randomUUID();
    const karmaAwarded = SADHANA_KARMA;
    // UNIQUE(user_id, log_date, sadhana_type) makes concurrent double-submits insert only once.
    const inserted = await env.DB.prepare(
      `INSERT INTO sadhana_logs (id, user_id, log_date, sadhana_type, title, notes, duration_minutes, karma_awarded)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, log_date, sadhana_type) DO NOTHING`
    )
      .bind(id, authUser.uid, logDate, sadhanaType, title, notes, durationMinutes, karmaAwarded)
      .run();
    if (Number(inserted.meta.changes ?? 1) === 0) {
      return jsonResponse({ success: true, alreadyCompleted: true, karmaAwarded: 0 });
    }

    // Update user streak, sessions, and karma points
    const [allDatesRes, userRow] = await Promise.all([
      env.DB.prepare('SELECT log_date FROM sadhana_logs WHERE user_id = ? ORDER BY log_date DESC LIMIT 60')
        .bind(authUser.uid)
        .all<{ log_date: string }>(),
      env.DB.prepare('SELECT karma_points, karma_activities_json, stats_json FROM users WHERE uid = ?')
        .bind(authUser.uid)
        .first<{ karma_points: number; karma_activities_json: string; stats_json: string }>(),
    ]);

    const currentStreak = computeStreak(
      allDatesRes.results.map((r) => r.log_date),
      logDate
    );
    const currentPoints = userRow?.karma_points ?? 0;
    const newPoints = currentPoints + karmaAwarded;
    const newLevel = Math.floor(newPoints / 100) + 1;
    const activities = safeJsonParse<any[]>(userRow?.karma_activities_json, []);
    activities.unshift({
      action: title,
      points: karmaAwarded,
      timestamp: new Date().toISOString(),
    });
    const stats = safeJsonParse<Record<string, any>>(userRow?.stats_json, {});
    stats.currentStreak = currentStreak;
    stats.totalSessions = Number(stats.totalSessions || 0) + 1;

    await env.DB.prepare(
      `UPDATE users SET
         karma_points = ?,
         karma_level = ?,
         karma_activities_json = ?,
         stats_json = ?,
         updated_at = datetime('now')
       WHERE uid = ?`
    )
      .bind(newPoints, newLevel, JSON.stringify(activities.slice(0, 50)), JSON.stringify(stats), authUser.uid)
      .run();

    return jsonResponse({
      success: true,
      id,
      karmaAwarded,
      points: newPoints,
      level: newLevel,
      currentStreak,
    });
  }

  // --- CONTACT FORM & NEWSLETTER ---
  if (path === '/api/contact' && method === 'POST') {
    const body = await readJsonBody<{
      firstName: string;
      lastName?: string;
      email: string;
      subject?: string;
      message: string;
    }>(request);
    if (!body) return errorResponse('Request body must be a JSON object', 400);
    const firstName = requiredString(body.firstName, 'firstName', { max: LIMITS.contactName });
    const lastName = optionalString(body.lastName, 'lastName', { max: LIMITS.contactName }) || '';
    const email = requiredEmail(body.email);
    const subject = optionalString(body.subject, 'subject', { max: LIMITS.contactSubject }) || 'General Inquiry';
    const message = requiredString(body.message, 'message', { max: LIMITS.contactMessage });
    await enforcePublicFormLimit(request, env, 'contact');
    const id = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO contact_messages (id, first_name, last_name, email, subject, message)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        firstName,
        lastName,
        email,
        subject,
        message
      )
      .run();
    return jsonResponse({ success: true, id });
  }

  if (path === '/api/admin/contacts' && method === 'GET') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
    const { results } = await env.DB.prepare(
      'SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 100'
    ).all<Record<string, any>>();
    return jsonResponse({
      messages: results.map((m) => ({
        id: m.id,
        firstName: m.first_name,
        lastName: m.last_name,
        email: m.email,
        subject: m.subject,
        message: m.message,
        status: m.status,
        adminNote: m.admin_note || '',
        createdAt: m.created_at,
        updatedAt: m.updated_at,
      })),
    });
  }

  const contactMatch = path.match(/^\/api\/admin\/contacts\/([^/]+)$/);
  if (contactMatch) {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
    const id = decodeURIComponent(contactMatch[1]);
    if (method === 'PATCH') {
      const body = await requireJsonBody<{ status?: string; adminNote?: string }>(request);
      if (body.status !== undefined && !['unread', 'read', 'replied', 'archived'].includes(body.status)) {
        return errorResponse('status: must be one of: unread, read, replied, archived', 400, 'VALIDATION_ERROR');
      }
      body.adminNote = optionalString(body.adminNote, 'adminNote', { max: 2000 }) ?? undefined;
      await env.DB.prepare(
        `UPDATE contact_messages SET
           status = COALESCE(?, status),
           admin_note = COALESCE(?, admin_note),
           updated_at = datetime('now')
         WHERE id = ?`
      )
        .bind(body.status ?? null, body.adminNote ?? null, id)
        .run();
      return jsonResponse({ success: true });
    }
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM contact_messages WHERE id = ?').bind(id).run();
      return jsonResponse({ success: true });
    }
  }

  if (path === '/api/newsletter' && method === 'POST') {
    const body = await readJsonBody<{ email: string }>(request);
    const email = requiredEmail(body?.email);
    await enforcePublicFormLimit(request, env, 'newsletter');
    await env.DB.prepare(
      `INSERT INTO newsletter_subscribers (email, status)
       VALUES (?, 'subscribed')
       ON CONFLICT(email) DO UPDATE SET status = 'subscribed'`
    )
      .bind(email)
      .run();
    return jsonResponse({ success: true, email });
  }

  // --- AI USAGE TELEMETRY (/api/ai-logs & /api/admin/ai-metrics) ---
  if (path === '/api/ai-logs' && method === 'POST') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    const body = await readJsonBody<{
      provider?: string;
      model?: string;
      action?: string;
      inputChars?: number;
      outputChars?: number;
      estimatedTokens?: number;
      latencyMs?: number;
      status?: string;
      errorMessage?: string;
    }>(request);
    if (!body) return errorResponse('Invalid JSON', 400);

    const inputChars = Math.max(0, Number(body.inputChars || 0));
    const outputChars = Math.max(0, Number(body.outputChars || 0));
    const estimatedTokens =
      body.estimatedTokens && body.estimatedTokens > 0
        ? Math.round(body.estimatedTokens)
        : Math.max(1, Math.round((inputChars + outputChars) / 4));

    const id = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO ai_usage_logs (
         id, user_id, provider, model, action, input_chars, output_chars,
         estimated_tokens, latency_ms, status, error_message
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        authUser.uid,
        String(body.provider || 'gemini').slice(0, 32),
        String(body.model || 'gemini-2.5-flash').slice(0, 64),
        String(body.action || 'chat').slice(0, 32),
        Math.min(inputChars, 10_000_000),
        Math.min(outputChars, 10_000_000),
        Math.min(estimatedTokens, 10_000_000),
        Math.min(600_000, Math.max(0, Math.round(Number(body.latencyMs || 0)))),
        body.status === 'error' ? 'error' : 'success',
        String(body.errorMessage || '').slice(0, 300)
      )
      .run();

    return jsonResponse({ success: true, id });
  }

  // --- ADMIN LIVE OVERVIEW & AI METRICS ---
  if (path === '/api/admin/overview' && method === 'GET') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);

    const [
      usersCount,
      scripturesCount,
      chaptersCount,
      versesCount,
      blogsCount,
      mediaCount,
      pdfCount,
      postsCount,
      reportsPending,
      unreadContacts,
      newsletterCount,
      wisdomCount,
      aiChatsCount,
      storageBytesRow,
      recentUsersRes,
      recentPostsRes,
      recentMediaRes,
      configRow,
    ] = await Promise.all([
      env.DB.prepare('SELECT COUNT(*) as c FROM users').first<{ c: number }>(),
      env.DB.prepare('SELECT COUNT(*) as c FROM scriptures').first<{ c: number }>(),
      env.DB.prepare('SELECT COUNT(*) as c FROM chapters').first<{ c: number }>(),
      env.DB.prepare('SELECT COUNT(*) as c FROM verses').first<{ c: number }>(),
      env.DB.prepare('SELECT COUNT(*) as c FROM blogs').first<{ c: number }>(),
      env.DB.prepare('SELECT COUNT(*) as c FROM media').first<{ c: number }>(),
      env.DB.prepare("SELECT COUNT(*) as c FROM media WHERE file_type = 'pdf'").first<{ c: number }>(),
      env.DB.prepare('SELECT COUNT(*) as c FROM posts').first<{ c: number }>(),
      env.DB.prepare("SELECT COUNT(*) as c FROM reports WHERE status = 'pending'").first<{ c: number }>(),
      env.DB.prepare("SELECT COUNT(*) as c FROM contact_messages WHERE status = 'unread'").first<{ c: number }>(),
      env.DB.prepare('SELECT COUNT(*) as c FROM newsletter_subscribers').first<{ c: number }>(),
      env.DB.prepare('SELECT COUNT(*) as c FROM wisdom').first<{ c: number }>(),
      env.DB.prepare('SELECT COUNT(*) as c FROM ai_chats').first<{ c: number }>(),
      env.DB.prepare('SELECT COALESCE(SUM(size_bytes), 0) as total FROM storage_assets').first<{ total: number }>(),
      env.DB.prepare('SELECT uid, display_name, email, created_at FROM users ORDER BY created_at DESC LIMIT 5').all<Record<string, any>>(),
      env.DB.prepare('SELECT id, author_name, content, created_at FROM posts ORDER BY created_at DESC LIMIT 5').all<Record<string, any>>(),
      env.DB.prepare('SELECT id, title, file_type, uploaded_at FROM media ORDER BY uploaded_at DESC LIMIT 5').all<Record<string, any>>(),
      env.DB.prepare("SELECT value_json FROM system_config WHERE key = 'global'").first<{ value_json: string }>(),
    ]);

    const config = configRow ? safeJsonParse(configRow.value_json, { aiEnabled: true, maintenanceMode: false }) : { aiEnabled: true, maintenanceMode: false };

    const activity = [
      ...recentUsersRes.results.map((u) => ({
        id: `user-${u.uid}`,
        type: 'user',
        title: u.display_name || u.email || 'New Seeker',
        description: 'Joined MALOLA',
        timestamp: u.created_at,
      })),
      ...recentPostsRes.results.map((p) => ({
        id: `post-${p.id}`,
        type: 'post',
        title: p.author_name || 'Seeker',
        description: `Shared community post: "${String(p.content || '').slice(0, 60)}"`,
        timestamp: p.created_at,
      })),
      ...recentMediaRes.results.map((m) => ({
        id: `media-${m.id}`,
        type: 'media',
        title: m.title,
        description: `Uploaded ${String(m.file_type || 'file').toUpperCase()} artifact`,
        timestamp: m.uploaded_at,
      })),
    ]
      .sort((a, b) => (a.timestamp > b.timestamp ? -1 : 1))
      .slice(0, 10);

    return jsonResponse({
      counts: {
        users: usersCount?.c ?? 0,
        scriptures: scripturesCount?.c ?? 0,
        chapters: chaptersCount?.c ?? 0,
        verses: versesCount?.c ?? 0,
        blogs: blogsCount?.c ?? 0,
        media: mediaCount?.c ?? 0,
        pdfBooks: pdfCount?.c ?? 0,
        posts: postsCount?.c ?? 0,
        pendingReports: reportsPending?.c ?? 0,
        unreadContacts: unreadContacts?.c ?? 0,
        newsletterSubscribers: newsletterCount?.c ?? 0,
        wisdomEntries: wisdomCount?.c ?? 0,
        aiChats: aiChatsCount?.c ?? 0,
        storageBytes: storageBytesRow?.total ?? 0,
      },
      activity,
      health: {
        api: 'Operational',
        database: 'Operational',
        storage: 'Operational (Cloudflare KV + D1)',
        aiStatus: config.aiEnabled === false ? 'Disabled' : 'Operational',
        maintenanceMode: Boolean(config.maintenanceMode),
      },
    });
  }

  if (path === '/api/admin/ai-metrics' && method === 'GET') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);

    const [totals, byProviderRes, recentRes, chatsTotal, messagesTotal, configRow] = await Promise.all([
      env.DB.prepare(
        `SELECT
           COUNT(*) as total_requests,
           COALESCE(SUM(estimated_tokens), 0) as total_tokens,
           COALESCE(AVG(latency_ms), 0) as avg_latency_ms,
           SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) as error_count
         FROM ai_usage_logs`
      ).first<{ total_requests: number; total_tokens: number; avg_latency_ms: number; error_count: number }>(),
      env.DB.prepare(
        `SELECT provider, model, COUNT(*) as requests, COALESCE(SUM(estimated_tokens), 0) as tokens
         FROM ai_usage_logs
         GROUP BY provider, model
         ORDER BY requests DESC`
      ).all<Record<string, any>>(),
      env.DB.prepare('SELECT * FROM ai_usage_logs ORDER BY created_at DESC LIMIT 20').all<Record<string, any>>(),
      env.DB.prepare('SELECT COUNT(*) as c FROM ai_chats').first<{ c: number }>(),
      env.DB.prepare('SELECT COUNT(*) as c FROM ai_messages').first<{ c: number }>(),
      env.DB.prepare("SELECT value_json FROM system_config WHERE key = 'global'").first<{ value_json: string }>(),
    ]);

    const config = configRow
      ? safeJsonParse(configRow.value_json, { aiEnabled: true, maintenanceMode: false, registrationOpen: true, sessionTimeoutMinutes: 60 })
      : { aiEnabled: true, maintenanceMode: false, registrationOpen: true, sessionTimeoutMinutes: 60 };

    return jsonResponse({
      totalRequests: totals?.total_requests ?? 0,
      totalTokens: totals?.total_tokens ?? 0,
      avgLatencyMs: Math.round(totals?.avg_latency_ms ?? 0),
      errorCount: totals?.error_count ?? 0,
      totalChats: chatsTotal?.c ?? 0,
      totalMessages: messagesTotal?.c ?? 0,
      byProvider: byProviderRes.results.map((r) => ({
        provider: r.provider,
        model: r.model,
        requests: Number(r.requests || 0),
        tokens: Number(r.tokens || 0),
      })),
      recentLogs: recentRes.results.map((l) => ({
        id: l.id,
        userId: l.user_id,
        provider: l.provider,
        model: l.model,
        action: l.action,
        estimatedTokens: Number(l.estimated_tokens || 0),
        latencyMs: Number(l.latency_ms || 0),
        status: l.status,
        errorMessage: l.error_message || '',
        createdAt: l.created_at,
      })),
      systemConfig: config,
    });
  }

  return null;
}
