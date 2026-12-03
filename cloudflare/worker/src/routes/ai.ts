import type { AuthUser, Env } from '../types';
import { errorResponse, jsonResponse, readJsonBody } from '../utils';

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
    const body = await readJsonBody<{ provider?: string; title?: string }>(request);
    const id = `chat_${crypto.randomUUID()}`;
    await env.DB.prepare(
      'INSERT INTO ai_chats (id, user_id, provider, title, preview) VALUES (?, ?, ?, ?, ?)'
    )
      .bind(id, authUser.uid, body?.provider || 'gemini', body?.title || 'New Conversation', '')
      .run();
    const now = new Date().toISOString();
    return jsonResponse({
      chat: {
        id,
        userId: authUser.uid,
        provider: body?.provider || 'gemini',
        title: body?.title || 'New Conversation',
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
      const body = await readJsonBody<{ title?: string; preview?: string }>(request);
      await env.DB.prepare(
        "UPDATE ai_chats SET title = COALESCE(?, title), preview = COALESCE(?, preview), updated_at = datetime('now') WHERE id = ? AND user_id = ?"
      )
        .bind(body?.title ?? null, body?.preview ?? null, chatId, authUser.uid)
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

    const body = await readJsonBody<{ id?: string; role: string; content: string }>(request);
    if (!body?.role || !body?.content) return errorResponse('Missing role or content', 400);
    const id = body.id || `msg_${crypto.randomUUID()}`;
    await env.DB.prepare(
      'INSERT INTO ai_messages (id, chat_id, user_id, role, content) VALUES (?, ?, ?, ?, ?)'
    )
      .bind(id, chatId, authUser.uid, body.role, body.content)
      .run();
    await env.DB.prepare("UPDATE ai_chats SET updated_at = datetime('now') WHERE id = ?")
      .bind(chatId)
      .run();
    return jsonResponse({ success: true, id });
  }

  const feedbackMatch = path.match(/^\/api\/chats\/([^/]+)\/messages\/([^/]+)\/feedback$/);
  if (feedbackMatch && method === 'POST') {
    const chatId = decodeURIComponent(feedbackMatch[1]);
    const messageId = decodeURIComponent(feedbackMatch[2]);
    const body = await readJsonBody<{ feedback: 'up' | 'down' }>(request);
    if (!body?.feedback) return errorResponse('Missing feedback', 400);
    await env.DB.prepare(
      'UPDATE ai_messages SET feedback = ? WHERE id = ? AND chat_id = ? AND user_id = ?'
    )
      .bind(body.feedback, messageId, chatId, authUser.uid)
      .run();
    return jsonResponse({ success: true });
  }

  // --- USER AI SETTINGS ---
  if (path === '/api/ai-settings' && method === 'GET') {
    const provider = new URL(request.url).searchParams.get('provider');
    if (provider) {
      const row = await env.DB.prepare(
        'SELECT * FROM user_ai_settings WHERE user_id = ? AND provider = ?'
      )
        .bind(authUser.uid, provider)
        .first<Record<string, any>>();
      return jsonResponse({
        settings: row
          ? {
              provider: row.provider,
              encryptedApiKey: row.encrypted_api_key,
              isValid: row.is_valid === 1,
              lastTested: row.last_tested,
            }
          : null,
      });
    }
    const row = await env.DB.prepare(
      'SELECT * FROM user_ai_settings WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1'
    )
      .bind(authUser.uid)
      .first<Record<string, any>>();
    return jsonResponse({
      settings: row
        ? {
            provider: row.provider,
            encryptedApiKey: row.encrypted_api_key,
            isValid: row.is_valid === 1,
            lastTested: row.last_tested,
          }
        : null,
    });
  }

  if (path === '/api/ai-settings' && method === 'POST') {
    const body = await readJsonBody<{
      provider: string;
      encryptedApiKey: string;
      isValid?: boolean;
    }>(request);
    if (!body?.provider || !body?.encryptedApiKey) {
      return errorResponse('Missing provider or encryptedApiKey', 400);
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
      .bind(authUser.uid, body.provider, body.encryptedApiKey, body.isValid === false ? 0 : 1)
      .run();
    return jsonResponse({ success: true });
  }

  if (path === '/api/ai-settings' && method === 'DELETE') {
    const provider = new URL(request.url).searchParams.get('provider');
    if (provider) {
      await env.DB.prepare('DELETE FROM user_ai_settings WHERE user_id = ? AND provider = ?')
        .bind(authUser.uid, provider)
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
