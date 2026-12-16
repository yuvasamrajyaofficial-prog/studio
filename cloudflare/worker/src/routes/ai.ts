import type { AuthUser, Env } from '../types';
import { HttpError, errorResponse, jsonResponse, readJsonBody, requireJsonBody } from '../utils';
import { AI_PROVIDERS, CHAT_ROLES, LIMITS, oneOf, optionalOneOf, optionalString, requiredString } from '../validation';
import { SEALED_PREFIX, openApiKey, sealApiKey } from '../secrets';

const CLIENT_ID_RE = /^[A-Za-z0-9_-]{1,80}$/;

interface AiSettingsRow {
  provider: string;
  encrypted_api_key: string;
  is_valid: number;
  last_tested: string | null;
}

/**
 * Settings as returned to their owner. Server-sealed keys are decrypted here (the browser needs
 * the key to call the provider directly). Legacy client-encrypted values are passed through with
 * `legacy: true` so the browser can decrypt them once and re-save them sealed.
 */
async function presentSettings(row: AiSettingsRow | null, uid: string, env: Env) {
  if (!row) return null;
  const base = { provider: row.provider, isValid: row.is_valid === 1, lastTested: row.last_tested };
  if (row.encrypted_api_key.startsWith(SEALED_PREFIX)) {
    try {
      return { ...base, apiKey: await openApiKey(row.encrypted_api_key, uid, env.AI_KEY_ENCRYPTION_SECRET) };
    } catch (err) {
      if (err instanceof HttpError) throw err; // secret missing → 503
      // Wrong secret (rotated) or corrupted value: the user must re-enter the key.
      return { ...base, apiKey: null, isValid: false, needsReentry: true };
    }
  }
  return { ...base, encryptedApiKey: row.encrypted_api_key, legacy: true };
}

export async function handleAiRoute(
  request: Request,
  env: Env,
  path: string,
  authUser: AuthUser | null
): Promise<Response | null> {
  const method = request.method;
  if (!path.startsWith('/api/chats') && !path.startsWith('/api/ai-settings')) {
    return null;
  }
  if (!authUser) return errorResponse('Unauthorized', 401);

  // --- AI CHATS ---
  if (path === '/api/chats' && method === 'GET') {
    const { results } = await env.DB.prepare(
      'SELECT * FROM ai_chats WHERE user_id = ? ORDER BY updated_at DESC'
    )
      .bind(authUser.uid)
      .all<Record<string, any>>();
    return jsonResponse({
      chats: results.map((c) => ({
        id: c.id,
        userId: c.user_id,
        provider: c.provider,
        title: c.title,
        preview: c.preview,
        createdAt: c.created_at,
        updatedAt: c.updated_at,
        messages: [],
      })),
    });
  }

  if (path === '/api/chats' && method === 'POST') {
    const body = (await readJsonBody<{ provider?: string; title?: string }>(request)) ?? {};
    const provider = optionalOneOf(body.provider, 'provider', AI_PROVIDERS) ?? 'gemini';
    const title = optionalString(body.title, 'title', { max: LIMITS.chatTitle }) || 'New Conversation';
    const id = `chat_${crypto.randomUUID()}`;
    await env.DB.prepare(
      'INSERT INTO ai_chats (id, user_id, provider, title, preview) VALUES (?, ?, ?, ?, ?)'
    )
      .bind(id, authUser.uid, provider, title, '')
      .run();
    const now = new Date().toISOString();
    return jsonResponse({
      chat: {
        id,
        userId: authUser.uid,
        provider,
        title,
        preview: '',
        createdAt: now,
        updatedAt: now,
        messages: [],
      },
    });
  }

  const chatMatch = path.match(/^\/api\/chats\/([^/]+)$/);
  if (chatMatch) {
    const chatId = decodeURIComponent(chatMatch[1]);
    if (method === 'GET') {
      const chat = await env.DB.prepare('SELECT * FROM ai_chats WHERE id = ? AND user_id = ?')
        .bind(chatId, authUser.uid)
        .first<Record<string, any>>();
      if (!chat) return errorResponse('Chat not found', 404);
      const { results: msgs } = await env.DB.prepare(
        'SELECT * FROM ai_messages WHERE chat_id = ? ORDER BY created_at ASC'
      )
        .bind(chatId)
        .all<Record<string, any>>();
      return jsonResponse({
        chat: {
          id: chat.id,
          userId: chat.user_id,
          provider: chat.provider,
          title: chat.title,
          preview: chat.preview,
          createdAt: chat.created_at,
          updatedAt: chat.updated_at,
          messages: msgs.map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            feedback: m.feedback || undefined,
            timestamp: m.created_at,
          })),
        },
      });
    }
    if (method === 'PATCH') {
      const body = await requireJsonBody(request);
      const title = optionalString(body.title, 'title', { max: LIMITS.chatTitle }) ?? null;
      const preview = optionalString(body.preview, 'preview', { max: 500 }) ?? null;
      await env.DB.prepare(
        "UPDATE ai_chats SET title = COALESCE(?, title), preview = COALESCE(?, preview), updated_at = datetime('now') WHERE id = ? AND user_id = ?"
      )
        .bind(title, preview, chatId, authUser.uid)
        .run();
      return jsonResponse({ success: true });
    }
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM ai_chats WHERE id = ? AND user_id = ?')
        .bind(chatId, authUser.uid)
        .run();
      return jsonResponse({ success: true });
    }
  }

  const msgMatch = path.match(/^\/api\/chats\/([^/]+)\/messages$/);
  if (msgMatch && method === 'POST') {
    const chatId = decodeURIComponent(msgMatch[1]);
    const chat = await env.DB.prepare('SELECT id FROM ai_chats WHERE id = ? AND user_id = ?')
      .bind(chatId, authUser.uid)
      .first();
    if (!chat) return errorResponse('Chat not found', 404);

    const body = await requireJsonBody(request);
    const role = oneOf(body.role, 'role', CHAT_ROLES);
    const content = requiredString(body.content, 'content', { max: LIMITS.chatMessage });
    // Clients may pick the id (for optimistic UI); it must be well-formed and must not collide.
    const clientId = typeof body.id === 'string' && CLIENT_ID_RE.test(body.id) ? body.id : null;
    const id = clientId || `msg_${crypto.randomUUID()}`;
    const inserted = await env.DB.prepare(
      'INSERT INTO ai_messages (id, chat_id, user_id, role, content) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING'
    )
      .bind(id, chatId, authUser.uid, role, content)
      .run();
    if (Number(inserted.meta.changes ?? 1) === 0) {
      return errorResponse('A message with this id already exists', 409);
    }
    await env.DB.prepare("UPDATE ai_chats SET updated_at = datetime('now') WHERE id = ?")
      .bind(chatId)
      .run();
    return jsonResponse({ success: true, id });
  }

  const feedbackMatch = path.match(/^\/api\/chats\/([^/]+)\/messages\/([^/]+)\/feedback$/);
  if (feedbackMatch && method === 'POST') {
    const chatId = decodeURIComponent(feedbackMatch[1]);
    const messageId = decodeURIComponent(feedbackMatch[2]);
    const body = await requireJsonBody(request);
    const feedback = oneOf(body.feedback, 'feedback', ['up', 'down'] as const);
    await env.DB.prepare(
      'UPDATE ai_messages SET feedback = ? WHERE id = ? AND chat_id = ? AND user_id = ?'
    )
      .bind(feedback, messageId, chatId, authUser.uid)
      .run();
    return jsonResponse({ success: true });
  }

  // --- USER AI SETTINGS ---
  if (path === '/api/ai-settings' && method === 'GET') {
    const providerParam = new URL(request.url).searchParams.get('provider');
    const row = providerParam
      ? await env.DB.prepare(
          'SELECT provider, encrypted_api_key, is_valid, last_tested FROM user_ai_settings WHERE user_id = ? AND provider = ?'
        )
          .bind(authUser.uid, oneOf(providerParam, 'provider', AI_PROVIDERS))
          .first<AiSettingsRow>()
      : await env.DB.prepare(
          'SELECT provider, encrypted_api_key, is_valid, last_tested FROM user_ai_settings WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1'
        )
          .bind(authUser.uid)
          .first<AiSettingsRow>();
    return jsonResponse({ settings: await presentSettings(row, authUser.uid, env) });
  }

  if (path === '/api/ai-settings' && method === 'POST') {
    const body = await requireJsonBody(request);
    const provider = oneOf(body.provider, 'provider', AI_PROVIDERS);
    let stored: string;
    if (body.apiKey !== undefined) {
      const apiKey = requiredString(body.apiKey, 'apiKey', { max: LIMITS.apiKey });
      stored = await sealApiKey(apiKey, authUser.uid, env.AI_KEY_ENCRYPTION_SECRET);
    } else {
      // Older app builds encrypt in the browser and send `encryptedApiKey`. Accepted so they keep
      // working; the current web app re-saves such values sealed on the next load.
      stored = requiredString(body.encryptedApiKey, 'encryptedApiKey', { max: 2048 });
      if (stored.startsWith(SEALED_PREFIX)) {
        return errorResponse('encryptedApiKey: must not use the server-sealed format', 400, 'VALIDATION_ERROR');
      }
    }
    await env.DB.prepare(
      `INSERT INTO user_ai_settings (user_id, provider, encrypted_api_key, is_valid, last_tested, updated_at)
       VALUES (?, ?, ?, ?, datetime('now'), datetime('now'))
       ON CONFLICT(user_id, provider) DO UPDATE SET
         encrypted_api_key = excluded.encrypted_api_key,
         is_valid = excluded.is_valid,
         last_tested = datetime('now'),
         updated_at = datetime('now')`
    )
      .bind(authUser.uid, provider, stored, body.isValid === false ? 0 : 1)
      .run();
    return jsonResponse({ success: true });
  }

  if (path === '/api/ai-settings' && method === 'DELETE') {
    const providerParam = new URL(request.url).searchParams.get('provider');
    if (providerParam) {
      await env.DB.prepare('DELETE FROM user_ai_settings WHERE user_id = ? AND provider = ?')
        .bind(authUser.uid, oneOf(providerParam, 'provider', AI_PROVIDERS))
        .run();
    } else {
      await env.DB.prepare('DELETE FROM user_ai_settings WHERE user_id = ?')
        .bind(authUser.uid)
        .run();
    }
    return jsonResponse({ success: true });
  }

  return null;
}
