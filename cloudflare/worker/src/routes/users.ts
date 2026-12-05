import type { AuthUser, Env } from '../types';
import { isConfiguredAdminEmail, isUserAdmin } from '../auth';
import { errorResponse, jsonResponse, readJsonBody, safeJsonParse } from '../utils';

interface UserRow {
  uid: string;
  email: string;
  display_name: string | null;
  photo_url: string | null;
  bio: string | null;
  role: string;
  is_admin: number;
  is_creator: number;
  status: string;
  karma_points: number;
  karma_level: number;
  karma_glow_color: string;
  karma_activities_json: string;
  cultural_context_json: string;
  registration_json: string;
  soul_id_json: string | null;
  soul_short_id: string | null;
  stats_json: string;
  preferences_json: string;
  settings_json: string;
  created_at: string;
  updated_at: string;
}

function mapUserRow(row: UserRow) {
  return {
    uid: row.uid,
    email: row.email,
    displayName: row.display_name || undefined,
    photoURL: row.photo_url || undefined,
    bio: row.bio || undefined,
    role: row.role,
    isAdmin: row.is_admin === 1,
    isCreator: row.is_creator === 1,
    status: row.status,
    karma: row.karma_points,
    karmaMeter: {
      points: row.karma_points,
      level: row.karma_level,
      glowColor: row.karma_glow_color,
      activities: safeJsonParse(row.karma_activities_json, []),
    },
    culturalContext: safeJsonParse(row.cultural_context_json, {}),
    registration: safeJsonParse(row.registration_json, undefined),
    soulID: safeJsonParse(row.soul_id_json, undefined),
    stats: safeJsonParse(row.stats_json, {}),
    preferences: safeJsonParse(row.preferences_json, {}),
    settings: safeJsonParse(row.settings_json, {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function handleUsersRoute(
  request: Request,
  env: Env,
  path: string,
  authUser: AuthUser | null
): Promise<Response | null> {
  const method = request.method;

  // Check if a short Soul ID already exists (public or authenticated)
  if (path === '/api/users/soul-id-exists' && method === 'GET') {
    const shortId = new URL(request.url).searchParams.get('shortId') || '';
    if (!shortId) return jsonResponse({ exists: false });
    const row = await env.DB.prepare('SELECT uid FROM users WHERE soul_short_id = ?').bind(shortId).first();
    return jsonResponse({ exists: Boolean(row) });
  }

  // Admin: list all users
  if (path === '/api/admin/users' && method === 'GET') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser.uid, authUser.email, env))) {
      return errorResponse('Forbidden', 403);
    }
    const { results } = await env.DB.prepare('SELECT * FROM users ORDER BY created_at DESC').all<UserRow>();
    return jsonResponse({ users: results.map(mapUserRow) });
  }

  // Admin: update user role or status
  const adminUserMatch = path.match(/^\/api\/admin\/users\/([^/]+)$/);
  if (adminUserMatch && method === 'PATCH') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser.uid, authUser.email, env))) {
      return errorResponse('Forbidden', 403);
    }
    const targetUid = decodeURIComponent(adminUserMatch[1]);
    const body = await readJsonBody<{ role?: string; status?: string }>(request);
    if (!body) return errorResponse('Invalid JSON', 400);

    const updates: string[] = ["updated_at = datetime('now')"];
    const params: unknown[] = [];

    if (body.role) {
      updates.push('role = ?', 'is_admin = ?');
      params.push(body.role, body.role === 'admin' ? 1 : 0);
    }
    if (body.status) {
      updates.push('status = ?');
      params.push(body.status);
    }
    params.push(targetUid);
    await env.DB.prepare(`UPDATE users SET ${updates.join(', ')} WHERE uid = ?`).bind(...params).run();
    return jsonResponse({ success: true });
  }

  // User profile CRUD: /api/users/:uid
  const userMatch = path.match(/^\/api\/users\/([^/]+)$/);
  if (userMatch) {
    const uid = decodeURIComponent(userMatch[1]);
    if (!authUser) return errorResponse('Unauthorized', 401);
    const isSelf = authUser.uid === uid;
    const isAdmin = isSelf ? false : await isUserAdmin(authUser.uid, authUser.email, env);
    if (!isSelf && !isAdmin) return errorResponse('Forbidden', 403);

    if (method === 'GET') {
      const row = await env.DB.prepare('SELECT * FROM users WHERE uid = ?').bind(uid).first<UserRow>();
      if (!row) return jsonResponse({ user: null });
      return jsonResponse({ user: mapUserRow(row) });
    }

    if (method === 'POST') {
      const existing = await env.DB.prepare('SELECT uid FROM users WHERE uid = ?').bind(uid).first();
      if (existing) return jsonResponse({ success: true, created: false });

      const body = await readJsonBody<Record<string, any>>(request);
      if (!body) return errorResponse('Invalid JSON', 400);

      const email = String(body.email || authUser.email || '');
      const isAdminEmail = isConfiguredAdminEmail(email, env);
      const role = isAdminEmail ? 'admin' : String(body.role || 'user');
      const karmaMeter = body.karmaMeter || { points: 0, level: 1, glowColor: '#4ECDC4', activities: [] };

      await env.DB.prepare(
        `INSERT INTO users (
          uid, email, display_name, photo_url, bio, role, is_admin, is_creator,
          karma_points, karma_level, karma_glow_color, karma_activities_json,
          cultural_context_json, registration_json, soul_id_json, soul_short_id,
          stats_json, preferences_json, settings_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          uid,
          email,
          body.displayName ?? null,
          body.photoURL ?? null,
          body.bio ?? null,
          role,
          isAdminEmail ? 1 : 0,
          body.isCreator ? 1 : 0,
          karmaMeter.points ?? 0,
          karmaMeter.level ?? 1,
          karmaMeter.glowColor ?? '#4ECDC4',
          JSON.stringify(karmaMeter.activities || []),
          JSON.stringify(body.culturalContext || {}),
          JSON.stringify(body.registration || {}),
          body.soulID ? JSON.stringify(body.soulID) : null,
          body.soulID?.shortId ?? null,
          JSON.stringify(body.stats || {}),
          JSON.stringify(body.preferences || {}),
          JSON.stringify(body.settings || {})
        )
        .run();

      return jsonResponse({ success: true, created: true });
    }

    if (method === 'PATCH') {
      const body = await readJsonBody<Record<string, any>>(request);
      if (!body) return errorResponse('Invalid JSON', 400);

      const existing = await env.DB.prepare('SELECT * FROM users WHERE uid = ?').bind(uid).first<UserRow>();
      if (!existing) {
        // Upsert on patch if user doesn't exist yet
        await env.DB.prepare(
          `INSERT INTO users (uid, email, display_name, soul_id_json, soul_short_id, registration_json)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
          .bind(
            uid,
            authUser.email || '',
            body.displayName ?? null,
            body.soulID ? JSON.stringify(body.soulID) : null,
            body.soulID?.shortId ?? null,
            body.registration ? JSON.stringify(body.registration) : '{}'
          )
          .run();
        return jsonResponse({ success: true });
      }

      const updates: string[] = ["updated_at = datetime('now')"];
      const params: unknown[] = [];

      if (body.displayName !== undefined) {
        updates.push('display_name = ?');
        params.push(body.displayName);
      }
      if (body.photoURL !== undefined) {
        updates.push('photo_url = ?');
        params.push(body.photoURL);
      }
      if (body.bio !== undefined) {
        updates.push('bio = ?');
        params.push(body.bio);
      }
      if (body.culturalContext !== undefined) {
        updates.push('cultural_context_json = ?');
        params.push(JSON.stringify(body.culturalContext));
      }
      if (body.registration !== undefined) {
        updates.push('registration_json = ?');
        params.push(JSON.stringify(body.registration));
      }
      if (body.soulID !== undefined) {
        updates.push('soul_id_json = ?', 'soul_short_id = ?');
        params.push(JSON.stringify(body.soulID), body.soulID?.shortId ?? null);
      }
      if (body.stats !== undefined) {
        updates.push('stats_json = ?');
        params.push(JSON.stringify(body.stats));
      }
      if (body.preferences !== undefined) {
        updates.push('preferences_json = ?');
        params.push(JSON.stringify(body.preferences));
      }
      if (body.settings !== undefined) {
        updates.push('settings_json = ?');
        params.push(JSON.stringify(body.settings));
      }
      if (body.karmaMeter !== undefined) {
        updates.push(
          'karma_points = ?',
          'karma_level = ?',
          'karma_glow_color = ?',
          'karma_activities_json = ?'
        );
        params.push(
          body.karmaMeter.points ?? existing.karma_points,
          body.karmaMeter.level ?? existing.karma_level,
          body.karmaMeter.glowColor ?? existing.karma_glow_color,
          JSON.stringify(body.karmaMeter.activities || [])
        );
      }

      params.push(uid);
      await env.DB.prepare(`UPDATE users SET ${updates.join(', ')} WHERE uid = ?`).bind(...params).run();
      return jsonResponse({ success: true });
    }

    if (method === 'DELETE') {
      const { results: assets } = await env.DB.prepare(
        'SELECT kv_key FROM storage_assets WHERE owner_uid = ?'
      )
        .bind(uid)
        .all<{ kv_key: string }>();
      for (const a of assets) {
        await env.KV.delete(a.kv_key);
      }

      await env.DB.batch([
        env.DB.prepare('DELETE FROM storage_assets WHERE owner_uid = ?').bind(uid),
        env.DB.prepare('DELETE FROM reading_progress WHERE user_id = ?').bind(uid),
        env.DB.prepare('DELETE FROM bookmarks WHERE user_id = ?').bind(uid),
        env.DB.prepare('DELETE FROM sadhana_logs WHERE user_id = ?').bind(uid),
        env.DB.prepare('DELETE FROM user_ai_settings WHERE user_id = ?').bind(uid),
        env.DB.prepare('DELETE FROM ai_messages WHERE user_id = ?').bind(uid),
        env.DB.prepare('DELETE FROM ai_chats WHERE user_id = ?').bind(uid),
        env.DB.prepare('DELETE FROM post_likes WHERE user_id = ?').bind(uid),
        env.DB.prepare('DELETE FROM comments WHERE author_id = ?').bind(uid),
        env.DB.prepare('DELETE FROM posts WHERE author_id = ?').bind(uid),
        env.DB.prepare('DELETE FROM users WHERE uid = ?').bind(uid),
      ]);
      return jsonResponse({ success: true });
    }
  }

  // Export all user data: GET /api/users/:uid/export
  const exportMatch = path.match(/^\/api\/users\/([^/]+)\/export$/);
  if (exportMatch && method === 'GET') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    const uid = decodeURIComponent(exportMatch[1]);
    const isSelf = authUser.uid === uid;
    const isAdmin = isSelf ? false : await isUserAdmin(authUser.uid, authUser.email, env);
    if (!isSelf && !isAdmin) return errorResponse('Forbidden', 403);

    const [userRow, progressRes, bookmarksRes, sadhanaRes, chatsRes, postsRes, commentsRes] =
      await Promise.all([
        env.DB.prepare('SELECT * FROM users WHERE uid = ?').bind(uid).first<UserRow>(),
        env.DB.prepare('SELECT * FROM reading_progress WHERE user_id = ?').bind(uid).all(),
        env.DB.prepare('SELECT * FROM bookmarks WHERE user_id = ?').bind(uid).all(),
        env.DB.prepare('SELECT * FROM sadhana_logs WHERE user_id = ? ORDER BY log_date DESC').bind(uid).all(),
        env.DB.prepare('SELECT * FROM ai_chats WHERE user_id = ? ORDER BY updated_at DESC').bind(uid).all(),
        env.DB.prepare('SELECT * FROM posts WHERE author_id = ? ORDER BY created_at DESC').bind(uid).all(),
        env.DB.prepare('SELECT * FROM comments WHERE author_id = ? ORDER BY created_at DESC').bind(uid).all(),
      ]);

    return jsonResponse({
      exportedAt: new Date().toISOString(),
      profile: userRow ? mapUserRow(userRow) : null,
      readingProgress: progressRes.results,
      bookmarks: bookmarksRes.results,
      sadhanaLogs: sadhanaRes.results,
      aiChats: chatsRes.results,
      communityPosts: postsRes.results,
      comments: commentsRes.results,
    });
  }

  // Increment a stat or award karma: /api/users/:uid/stat and /api/users/:uid/karma
  const statMatch = path.match(/^\/api\/users\/([^/]+)\/stat$/);
  if (statMatch && method === 'POST') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    const uid = decodeURIComponent(statMatch[1]);
    if (authUser.uid !== uid) return errorResponse('Forbidden', 403);
    const body = await readJsonBody<{ stat: string; value?: number }>(request);
    if (!body?.stat) return errorResponse('Missing stat', 400);

    const row = await env.DB.prepare('SELECT stats_json FROM users WHERE uid = ?')
      .bind(uid)
      .first<{ stats_json: string }>();
    const stats = safeJsonParse<Record<string, any>>(row?.stats_json, {});
    const curr = Number(stats[body.stat] || 0);
    stats[body.stat] = curr + (body.value ?? 1);
    await env.DB.prepare("UPDATE users SET stats_json = ?, updated_at = datetime('now') WHERE uid = ?")
      .bind(JSON.stringify(stats), uid)
      .run();
    return jsonResponse({ success: true, stats });
  }

  const karmaMatch = path.match(/^\/api\/users\/([^/]+)\/karma$/);
  if (karmaMatch && method === 'POST') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    const uid = decodeURIComponent(karmaMatch[1]);
    if (authUser.uid !== uid) return errorResponse('Forbidden', 403);
    const body = await readJsonBody<{ points: number; action?: string; activity?: Record<string, any> }>(request);
    if (!body || typeof body.points !== 'number') return errorResponse('Missing points', 400);

    const row = await env.DB.prepare(
      'SELECT karma_points, karma_activities_json FROM users WHERE uid = ?'
    )
      .bind(uid)
      .first<{ karma_points: number; karma_activities_json: string }>();
    const currentPoints = row?.karma_points ?? 0;
    const newPoints = Math.max(0, currentPoints + body.points);
    const newLevel = Math.floor(newPoints / 100) + 1;
    const activities = safeJsonParse<any[]>(row?.karma_activities_json, []);
    if (body.activity || body.action) {
      activities.unshift({
        action: body.action || 'Sadhana',
        points: body.points,
        timestamp: new Date().toISOString(),
        ...(body.activity || {}),
      });
    }
    await env.DB.prepare(
      "UPDATE users SET karma_points = ?, karma_level = ?, karma_activities_json = ?, updated_at = datetime('now') WHERE uid = ?"
    )
      .bind(newPoints, newLevel, JSON.stringify(activities.slice(0, 50)), uid)
      .run();
    return jsonResponse({ success: true, points: newPoints, level: newLevel });
  }

  return null;
}
