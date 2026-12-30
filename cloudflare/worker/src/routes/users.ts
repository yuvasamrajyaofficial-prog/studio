import type { AuthUser, Env } from '../types';
import { isUserAdmin, isVerifiedAdminEmail } from '../auth';
import { errorResponse, jsonResponse, requireJsonBody, safeJsonParse } from '../utils';
import {
  LIMITS,
  USER_ROLES,
  USER_STATUSES,
  USER_STAT_RULES,
  intInRange,
  invalid,
  optionalJsonObject,
  optionalOneOf,
  optionalString,
  optionalUrl,
  requiredString,
} from '../validation';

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

function mapUserRow(row: UserRow, isAdmin = row.is_admin === 1 || row.role === 'admin') {
  return {
    uid: row.uid,
    email: row.email,
    displayName: row.display_name || undefined,
    photoURL: row.photo_url || undefined,
    bio: row.bio || undefined,
    role: row.role,
    isAdmin,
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

/**
 * Karma reward rules. The server decides how many points an action is worth; clients only
 * name the action. `once` rewards are recorded in karma_awards so they cannot be claimed twice.
 * Sadhana check-in karma is granted inside /api/sadhana/check-in, not here.
 */
export const KARMA_RULES: Record<string, { points: number; once: boolean; label: string }> = {
  SOUL_ID_GENERATED: { points: 100, once: true, label: 'Generated Soul ID' },
};

/** Labels sent by app builds released before KARMA_RULES existed. */
const LEGACY_KARMA_ACTION_LABELS: Record<string, string> = {
  'Generated Soul ID': 'SOUL_ID_GENERATED',
};

function karmaLevelFor(points: number): number {
  return Math.floor(points / 100) + 1;
}

/** Profile fields a user may set on their own profile (create or update). Privilege and karma columns are excluded. */
function readEditableProfileFields(body: Record<string, any>) {
  const soulIdJson = optionalJsonObject(body.soulID, 'soulID');
  const shortId =
    body.soulID && typeof body.soulID === 'object'
      ? optionalString(body.soulID.shortId, 'soulID.shortId', { max: 64 })
      : undefined;
  return {
    displayName: optionalString(body.displayName, 'displayName', { max: LIMITS.displayName }),
    photoURL: optionalUrl(body.photoURL, 'photoURL'),
    bio: optionalString(body.bio, 'bio', { max: LIMITS.bio }),
    culturalContext: optionalJsonObject(body.culturalContext, 'culturalContext'),
    registration: optionalJsonObject(body.registration, 'registration'),
    soulID: soulIdJson,
    soulShortId: shortId,
    stats: optionalJsonObject(body.stats, 'stats'),
    preferences: optionalJsonObject(body.preferences, 'preferences'),
    settings: optionalJsonObject(body.settings, 'settings'),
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
    if (!(await isUserAdmin(authUser, env))) {
      return errorResponse('Forbidden', 403);
    }
    const { results } = await env.DB.prepare('SELECT * FROM users ORDER BY created_at DESC').all<UserRow>();
    return jsonResponse({ users: results.map((row) => mapUserRow(row)) });
  }

  // Admin: update user role or status
  const adminUserMatch = path.match(/^\/api\/admin\/users\/([^/]+)$/);
  if (adminUserMatch && method === 'PATCH') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser, env))) {
      return errorResponse('Forbidden', 403);
    }
    const targetUid = decodeURIComponent(adminUserMatch[1]);
    const body = await requireJsonBody(request);
    const role = optionalOneOf(body.role, 'role', USER_ROLES);
    const status = optionalOneOf(body.status, 'status', USER_STATUSES);
    if (role === undefined && status === undefined) invalid('body', 'must include role or status');
    const demotesSelf = role !== undefined && role !== 'admin';
    if (targetUid === authUser.uid && (demotesSelf || status === 'suspended')) {
      // Prevents an admin from locking themselves out by accident.
      return errorResponse('You cannot remove your own admin role or suspend yourself', 400, 'BAD_REQUEST');
    }

    const updates: string[] = ["updated_at = datetime('now')"];
    const params: unknown[] = [];
    if (role !== undefined) {
      updates.push('role = ?', 'is_admin = ?');
      params.push(role, role === 'admin' ? 1 : 0);
    }
    if (status !== undefined) {
      updates.push('status = ?');
      params.push(status);
    }
    params.push(targetUid);
    const result = await env.DB.prepare(`UPDATE users SET ${updates.join(', ')} WHERE uid = ?`).bind(...params).run();
    if (Number(result.meta.changes ?? 1) === 0) return errorResponse('User not found', 404);
    return jsonResponse({ success: true });
  }

  // User profile CRUD: /api/users/:uid
  const userMatch = path.match(/^\/api\/users\/([^/]+)$/);
  if (userMatch) {
    const uid = decodeURIComponent(userMatch[1]);
    if (!authUser) return errorResponse('Unauthorized', 401);
    const isSelf = authUser.uid === uid;
    const isAdmin = isSelf ? false : await isUserAdmin(authUser, env);
    if (!isSelf && !isAdmin) return errorResponse('Forbidden', 403);

    if (method === 'GET') {
      const row = await env.DB.prepare('SELECT * FROM users WHERE uid = ?').bind(uid).first<UserRow>();
      if (!row) return jsonResponse({ user: null });
      // For your own profile, report the same admin decision the route guards make,
      // so the UI never shows (or hides) admin tools inconsistently with the API.
      const effectiveAdmin = isSelf ? await isUserAdmin(authUser, env) : undefined;
      return jsonResponse({ user: mapUserRow(row, effectiveAdmin) });
    }

    if (method === 'POST') {
      // Profiles are only ever created by their owner, from the owner's verified token.
      if (!isSelf) return errorResponse('Forbidden', 403);
      const existing = await env.DB.prepare('SELECT uid FROM users WHERE uid = ?').bind(uid).first();
      if (existing) return jsonResponse({ success: true, created: false });

      const body = await requireJsonBody<Record<string, any>>(request);
      const fields = readEditableProfileFields(body);
      // Never trust role, admin flags, email or karma from the body.
      const isAdminEmail = isVerifiedAdminEmail(authUser, env);

      await env.DB.prepare(
        `INSERT INTO users (
          uid, email, display_name, photo_url, bio, role, is_admin, is_creator,
          cultural_context_json, registration_json, soul_id_json, soul_short_id,
          stats_json, preferences_json, settings_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          uid,
          authUser.email || '',
          fields.displayName ?? authUser.name ?? null,
          fields.photoURL ?? authUser.picture ?? null,
          fields.bio ?? null,
          isAdminEmail ? 'admin' : 'user',
          isAdminEmail ? 1 : 0,
          fields.culturalContext ?? '{}',
          fields.registration ?? '{}',
          fields.soulID ?? null,
          fields.soulShortId ?? null,
          fields.stats ?? '{}',
          fields.preferences ?? '{}',
          fields.settings ?? '{}'
        )
        .run();

      return jsonResponse({ success: true, created: true });
    }

    if (method === 'PATCH') {
      const body = await requireJsonBody<Record<string, any>>(request);
      const fields = readEditableProfileFields(body);

      const existing = await env.DB.prepare('SELECT uid FROM users WHERE uid = ?').bind(uid).first();
      if (!existing) {
        if (!isSelf) return errorResponse('User not found', 404);
        // Upsert on patch if the profile doesn't exist yet (same privilege rules as POST).
        const isAdminEmail = isVerifiedAdminEmail(authUser, env);
        await env.DB.prepare(
          `INSERT INTO users (uid, email, display_name, role, is_admin, soul_id_json, soul_short_id, registration_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(
            uid,
            authUser.email || '',
            fields.displayName ?? authUser.name ?? null,
            isAdminEmail ? 'admin' : 'user',
            isAdminEmail ? 1 : 0,
            fields.soulID ?? null,
            fields.soulShortId ?? null,
            fields.registration ?? '{}'
          )
          .run();
        return jsonResponse({ success: true });
      }

      const columns: Array<[string, unknown]> = [
        ['display_name', fields.displayName],
        ['photo_url', fields.photoURL],
        ['bio', fields.bio],
        ['cultural_context_json', fields.culturalContext],
        ['registration_json', fields.registration],
        ['stats_json', fields.stats],
        ['preferences_json', fields.preferences],
        ['settings_json', fields.settings],
      ];
      if (fields.soulID !== undefined) {
        columns.push(['soul_id_json', fields.soulID], ['soul_short_id', fields.soulShortId ?? null]);
      }

      const updates: string[] = ["updated_at = datetime('now')"];
      const params: unknown[] = [];
      for (const [column, value] of columns) {
        if (value === undefined) continue;
        updates.push(`${column} = ?`);
        params.push(value);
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
        env.DB.prepare('DELETE FROM watch_progress WHERE user_id = ?').bind(uid),
        env.DB.prepare('DELETE FROM bookmarks WHERE user_id = ?').bind(uid),
        env.DB.prepare('DELETE FROM sadhana_logs WHERE user_id = ?').bind(uid),
        env.DB.prepare('DELETE FROM user_ai_settings WHERE user_id = ?').bind(uid),
        env.DB.prepare('DELETE FROM ai_messages WHERE user_id = ?').bind(uid),
        env.DB.prepare('DELETE FROM ai_chats WHERE user_id = ?').bind(uid),
        env.DB.prepare('DELETE FROM post_likes WHERE user_id = ?').bind(uid),
        env.DB.prepare('DELETE FROM comments WHERE author_id = ?').bind(uid),
        env.DB.prepare('DELETE FROM posts WHERE author_id = ?').bind(uid),
        env.DB.prepare('DELETE FROM karma_awards WHERE user_id = ?').bind(uid),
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
    const isAdmin = isSelf ? false : await isUserAdmin(authUser, env);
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

  // Increment an allowlisted stat: POST /api/users/:uid/stat
  const statMatch = path.match(/^\/api\/users\/([^/]+)\/stat$/);
  if (statMatch && method === 'POST') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    const uid = decodeURIComponent(statMatch[1]);
    if (authUser.uid !== uid) return errorResponse('Forbidden', 403);
    const body = await requireJsonBody(request);
    const stat = requiredString(body.stat, 'stat', { max: 64 });
    const rule = USER_STAT_RULES[stat];
    if (!rule) invalid('stat', `must be one of: ${Object.keys(USER_STAT_RULES).join(', ')}`);
    const increment = intInRange(body.value, 'value', 1, rule.maxIncrement, 1);

    const row = await env.DB.prepare('SELECT stats_json FROM users WHERE uid = ?')
      .bind(uid)
      .first<{ stats_json: string }>();
    if (!row) return errorResponse('User not found', 404);
    const stats = safeJsonParse<Record<string, any>>(row.stats_json, {});
    stats[stat] = Number(stats[stat] || 0) + increment;
    await env.DB.prepare("UPDATE users SET stats_json = ?, updated_at = datetime('now') WHERE uid = ?")
      .bind(JSON.stringify(stats), uid)
      .run();
    return jsonResponse({ success: true, stats });
  }

  // Claim a karma reward: POST /api/users/:uid/karma  { action: keyof KARMA_RULES }
  const karmaMatch = path.match(/^\/api\/users\/([^/]+)\/karma$/);
  if (karmaMatch && method === 'POST') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    const uid = decodeURIComponent(karmaMatch[1]);
    if (authUser.uid !== uid) return errorResponse('Forbidden', 403);
    const body = await requireJsonBody(request);
    const rawAction = typeof body.action === 'string' ? body.action.trim() : '';
    const action = LEGACY_KARMA_ACTION_LABELS[rawAction] ?? rawAction;
    const rule = KARMA_RULES[action];
    if (!rule) invalid('action', `must be one of: ${Object.keys(KARMA_RULES).join(', ')}`);

    const row = await env.DB.prepare('SELECT karma_points, karma_activities_json FROM users WHERE uid = ?')
      .bind(uid)
      .first<{ karma_points: number; karma_activities_json: string }>();
    if (!row) return errorResponse('User not found', 404);

    if (rule.once) {
      // The primary key makes this atomic: a second claim inserts nothing.
      const claim = await env.DB.prepare(
        'INSERT INTO karma_awards (user_id, action, ref, points) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING'
      )
        .bind(uid, action, '', rule.points)
        .run();
      if (Number(claim.meta.changes ?? 0) === 0) {
        return jsonResponse({
          success: true,
          alreadyAwarded: true,
          pointsAwarded: 0,
          points: row.karma_points,
          level: karmaLevelFor(row.karma_points),
        });
      }
    }

    const newPoints = row.karma_points + rule.points;
    const newLevel = karmaLevelFor(newPoints);
    const activities = safeJsonParse<any[]>(row.karma_activities_json, []);
    activities.unshift({ action: rule.label, points: rule.points, timestamp: new Date().toISOString() });
    await env.DB.prepare(
      "UPDATE users SET karma_points = karma_points + ?, karma_level = ?, karma_activities_json = ?, updated_at = datetime('now') WHERE uid = ?"
    )
      .bind(rule.points, newLevel, JSON.stringify(activities.slice(0, 50)), uid)
      .run();
    return jsonResponse({ success: true, pointsAwarded: rule.points, points: newPoints, level: newLevel });
  }

  return null;
}
