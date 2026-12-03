import type { AuthUser, Env } from '../types';
import { isUserAdmin } from '../auth';
import { errorResponse, jsonResponse, readJsonBody, safeJsonParse } from '../utils';

function mapBlog(row: Record<string, any>) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt || '',
    content: row.content,
    coverImage: row.cover_image || '',
    author: row.author || 'MALOLA',
    tags: safeJsonParse<string[]>(row.tags_json, []),
    published: row.published === 1,
    scriptureId: row.scripture_id || undefined,
    orderIndex: row.order_index ?? 0,
    format: row.format || 'markdown',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapWisdom(row: Record<string, any>) {
  return {
    id: row.id,
    quote: row.quote,
    author: row.author || undefined,
    source: row.source || undefined,
    sadhana: row.sadhana || undefined,
    publishDate: row.publish_date,
    published: row.published === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapPost(row: Record<string, any>) {
  return {
    id: row.id,
    authorId: row.author_id,
    authorName: row.author_name,
    authorPhoto: row.author_photo || undefined,
    content: row.content,
    tags: safeJsonParse<string[]>(row.tags_json, []),
    likesCount: row.likes_count ?? 0,
    commentsCount: row.comments_count ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapComment(row: Record<string, any>) {
  return {
    id: row.id,
    postId: row.content_id,
    contentId: row.content_id,
    contentType: row.content_type,
    authorId: row.author_id,
    authorName: row.author_name,
    authorPhoto: row.author_photo || undefined,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMedia(row: Record<string, any>) {
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    fileUrl: row.file_url,
    fileType: row.file_type,
    fileName: row.file_name,
    orderIndex: row.order_index ?? 0,
    scriptureId: row.scripture_id || undefined,
    storagePath: row.storage_path || undefined,
    uploadedAt: row.uploaded_at,
  };
}

export async function handleContentRoute(
  request: Request,
  env: Env,
  path: string,
  authUser: AuthUser | null
): Promise<Response | null> {
  const method = request.method;
  const url = new URL(request.url);

  // --- BLOGS ---
  if (path === '/api/blogs' && method === 'GET') {
    const includeAll = url.searchParams.get('all') === '1';
    const scriptureId = url.searchParams.get('scriptureId');
    let sql = 'SELECT * FROM blogs';
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (!includeAll) {
      conditions.push('published = 1');
    }
    if (scriptureId) {
      conditions.push('scripture_id = ?');
      params.push(scriptureId);
    }
    if (conditions.length > 0) {
      sql += ` WHERE ${conditions.join(' AND ')}`;
    }
    sql += ' ORDER BY order_index ASC, created_at DESC';

    const { results } = await env.DB.prepare(sql).bind(...params).all<Record<string, any>>();
    return jsonResponse({ blogs: results.map(mapBlog) });
  }

  if (path === '/api/blogs' && method === 'POST') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser.uid, authUser.email, env))) return errorResponse('Forbidden', 403);
    const body = await readJsonBody<Record<string, any>>(request);
    if (!body?.title || !body?.content) return errorResponse('Missing title or content', 400);
    const id = body.slug || body.id || crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO blogs (id, slug, title, excerpt, content, cover_image, author, tags_json, published, scripture_id, order_index, format)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        body.slug || id,
        body.title,
        body.excerpt || '',
        body.content,
        body.coverImage || '',
        body.author || 'MALOLA',
        JSON.stringify(body.tags || []),
        body.published ? 1 : 0,
        body.scriptureId || null,
        Number(body.orderIndex || 0),
        body.format || 'markdown'
      )
      .run();
    return jsonResponse({ success: true, id });
  }

  const blogMatch = path.match(/^\/api\/blogs\/([^/]+)$/);
  if (blogMatch) {
    const idOrSlug = decodeURIComponent(blogMatch[1]);
    if (method === 'GET') {
      const row = await env.DB.prepare('SELECT * FROM blogs WHERE slug = ? OR id = ?')
        .bind(idOrSlug, idOrSlug)
        .first<Record<string, any>>();
      if (!row) return errorResponse('Blog not found', 404);
      return jsonResponse({ blog: mapBlog(row) });
    }
    if (method === 'PATCH') {
      if (!authUser) return errorResponse('Unauthorized', 401);
      if (!(await isUserAdmin(authUser.uid, authUser.email, env))) return errorResponse('Forbidden', 403);
      const body = await readJsonBody<Record<string, any>>(request);
      if (!body) return errorResponse('Invalid JSON', 400);
      await env.DB.prepare(
        `UPDATE blogs SET
          title = COALESCE(?, title),
          slug = COALESCE(?, slug),
          excerpt = COALESCE(?, excerpt),
          content = COALESCE(?, content),
          cover_image = COALESCE(?, cover_image),
          author = COALESCE(?, author),
          tags_json = COALESCE(?, tags_json),
          published = COALESCE(?, published),
          scripture_id = COALESCE(?, scripture_id),
          order_index = COALESCE(?, order_index),
          format = COALESCE(?, format),
          updated_at = datetime('now')
         WHERE id = ? OR slug = ?`
      )
        .bind(
          body.title ?? null,
          body.slug ?? null,
          body.excerpt ?? null,
          body.content ?? null,
          body.coverImage ?? null,
          body.author ?? null,
          body.tags ? JSON.stringify(body.tags) : null,
          body.published === undefined ? null : body.published ? 1 : 0,
          body.scriptureId ?? null,
          body.orderIndex ?? null,
          body.format ?? null,
          idOrSlug,
          idOrSlug
        )
        .run();
      return jsonResponse({ success: true });
    }
    if (method === 'DELETE') {
      if (!authUser) return errorResponse('Unauthorized', 401);
      if (!(await isUserAdmin(authUser.uid, authUser.email, env))) return errorResponse('Forbidden', 403);
      await env.DB.prepare('DELETE FROM blogs WHERE id = ? OR slug = ?').bind(idOrSlug, idOrSlug).run();
      return jsonResponse({ success: true });
    }
  }

  // --- WISDOM ---
  if (path === '/api/wisdom' && method === 'GET') {
    const dateStr = url.searchParams.get('date');
    if (dateStr) {
      const row = await env.DB.prepare(
        'SELECT * FROM wisdom WHERE publish_date = ? AND published = 1 LIMIT 1'
      )
        .bind(dateStr)
        .first<Record<string, any>>();
      return jsonResponse({ wisdom: row ? mapWisdom(row) : null });
    }
    const { results } = await env.DB.prepare(
      'SELECT * FROM wisdom ORDER BY publish_date DESC'
    ).all<Record<string, any>>();
    return jsonResponse({ entries: results.map(mapWisdom) });
  }

  if (path === '/api/wisdom' && method === 'POST') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser.uid, authUser.email, env))) return errorResponse('Forbidden', 403);
    const body = await readJsonBody<Record<string, any>>(request);
    if (!body?.quote || !body?.publishDate) return errorResponse('Missing quote or publishDate', 400);
    const id = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO wisdom (id, quote, author, source, sadhana, publish_date, published)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        body.quote,
        body.author || null,
        body.source || null,
        body.sadhana || null,
        body.publishDate,
        body.published === false ? 0 : 1
      )
      .run();
    return jsonResponse({ success: true, id });
  }

  const wisdomMatch = path.match(/^\/api\/wisdom\/([^/]+)$/);
  if (wisdomMatch) {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser.uid, authUser.email, env))) return errorResponse('Forbidden', 403);
    const id = decodeURIComponent(wisdomMatch[1]);
    if (method === 'PATCH') {
      const body = await readJsonBody<Record<string, any>>(request);
      if (!body) return errorResponse('Invalid JSON', 400);
      await env.DB.prepare(
        `UPDATE wisdom SET
          quote = COALESCE(?, quote),
          author = COALESCE(?, author),
          source = COALESCE(?, source),
          sadhana = COALESCE(?, sadhana),
          publish_date = COALESCE(?, publish_date),
          published = COALESCE(?, published),
          updated_at = datetime('now')
         WHERE id = ?`
      )
        .bind(
          body.quote ?? null,
          body.author ?? null,
          body.source ?? null,
          body.sadhana ?? null,
          body.publishDate ?? null,
          body.published === undefined ? null : body.published ? 1 : 0,
          id
        )
        .run();
      return jsonResponse({ success: true });
    }
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM wisdom WHERE id = ?').bind(id).run();
      return jsonResponse({ success: true });
    }
  }

  // --- COMMUNITY POSTS, LIKES, COMMENTS, REPORTS ---
  if (path === '/api/posts' && method === 'GET') {
    const limitVal = Math.min(100, Number(url.searchParams.get('limit') || 20));
    const tag = url.searchParams.get('tag');
    const { results } = await env.DB.prepare(
      'SELECT * FROM posts ORDER BY created_at DESC LIMIT ?'
    )
      .bind(limitVal)
      .all<Record<string, any>>();
    let mapped = results.map(mapPost);
    if (tag && tag !== 'All') {
      mapped = mapped.filter((p) => p.tags.includes(tag));
    }
    return jsonResponse({ posts: mapped });
  }

  if (path === '/api/posts' && method === 'POST') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    const body = await readJsonBody<Record<string, any>>(request);
    if (!body?.content) return errorResponse('Missing content', 400);
    const id = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO posts (id, author_id, author_name, author_photo, content, tags_json)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        authUser.uid,
        body.authorName || authUser.name || 'Seeker',
        body.authorPhoto || authUser.picture || null,
        body.content,
        JSON.stringify(body.tags || [])
      )
      .run();
    return jsonResponse({ success: true, id });
  }

  const postLikeMatch = path.match(/^\/api\/posts\/([^/]+)\/like$/);
  if (postLikeMatch) {
    if (!authUser) return errorResponse('Unauthorized', 401);
    const postId = decodeURIComponent(postLikeMatch[1]);
    if (method === 'GET') {
      const row = await env.DB.prepare('SELECT user_id FROM post_likes WHERE user_id = ? AND post_id = ?')
        .bind(authUser.uid, postId)
        .first();
      return jsonResponse({ liked: Boolean(row) });
    }
    if (method === 'POST') {
      const existing = await env.DB.prepare('SELECT user_id FROM post_likes WHERE user_id = ? AND post_id = ?')
        .bind(authUser.uid, postId)
        .first();
      if (existing) {
        await env.DB.prepare('DELETE FROM post_likes WHERE user_id = ? AND post_id = ?')
          .bind(authUser.uid, postId)
          .run();
        await env.DB.prepare(
          'UPDATE posts SET likes_count = MAX(0, likes_count - 1) WHERE id = ?'
        )
          .bind(postId)
          .run();
        return jsonResponse({ success: true, liked: false });
      }
      await env.DB.prepare('INSERT INTO post_likes (user_id, post_id) VALUES (?, ?)')
        .bind(authUser.uid, postId)
        .run();
      await env.DB.prepare('UPDATE posts SET likes_count = likes_count + 1 WHERE id = ?')
        .bind(postId)
        .run();
      return jsonResponse({ success: true, liked: true });
    }
  }

  if (path === '/api/comments' && method === 'GET') {
    const contentId = url.searchParams.get('contentId') || '';
    const contentType = url.searchParams.get('contentType') || 'post';
    const { results } = await env.DB.prepare(
      'SELECT * FROM comments WHERE content_id = ? AND content_type = ? ORDER BY created_at ASC'
    )
      .bind(contentId, contentType)
      .all<Record<string, any>>();
    return jsonResponse({ comments: results.map(mapComment) });
  }

  if (path === '/api/comments' && method === 'POST') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    const body = await readJsonBody<Record<string, any>>(request);
    const contentId = body?.contentId || body?.postId;
    const contentType = body?.contentType || 'post';
    if (!contentId || !body?.content) return errorResponse('Missing contentId or content', 400);
    const id = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO comments (id, content_id, content_type, author_id, author_name, author_photo, content)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        contentId,
        contentType,
        authUser.uid,
        body.authorName || authUser.name || 'Seeker',
        body.authorPhoto || authUser.picture || null,
        body.content
      )
      .run();
    if (contentType === 'post') {
      await env.DB.prepare('UPDATE posts SET comments_count = comments_count + 1 WHERE id = ?')
        .bind(contentId)
        .run();
    }
    return jsonResponse({ success: true, id });
  }

  if (path === '/api/reports' && method === 'GET') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser.uid, authUser.email, env))) return errorResponse('Forbidden', 403);
    const status = url.searchParams.get('status') || 'pending';
    const { results } = await env.DB.prepare(
      'SELECT * FROM reports WHERE status = ? ORDER BY created_at DESC'
    )
      .bind(status)
      .all<Record<string, any>>();
    return jsonResponse({
      reports: results.map((r) => ({
        id: r.id,
        targetType: r.target_type,
        targetId: r.target_id,
        postId: r.post_id || undefined,
        content: r.content,
        authorName: r.author_name,
        reportedBy: r.reported_by,
        reason: r.reason,
        status: r.status,
        createdAt: r.created_at,
      })),
    });
  }

  if (path === '/api/reports' && method === 'POST') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    const body = await readJsonBody<Record<string, any>>(request);
    if (!body?.targetId || !body?.reason) return errorResponse('Missing targetId or reason', 400);
    const id = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO reports (id, target_type, target_id, post_id, content, author_name, reported_by, reason, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
    )
      .bind(
        id,
        body.targetType || 'post',
        body.targetId,
        body.postId || body.targetId,
        String(body.content || '').slice(0, 150),
        body.authorName || 'Unknown',
        authUser.uid,
        body.reason
      )
      .run();
    return jsonResponse({ success: true, id });
  }

  const reportMatch = path.match(/^\/api\/reports\/([^/]+)$/);
  if (reportMatch && method === 'PATCH') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser.uid, authUser.email, env))) return errorResponse('Forbidden', 403);
    const reportId = decodeURIComponent(reportMatch[1]);
    const body = await readJsonBody<{ action: 'dismiss' | 'resolve'; targetType?: string; targetId?: string }>(request);
    if (!body) return errorResponse('Invalid JSON', 400);
    if (body.action === 'resolve' && body.targetId) {
      if (body.targetType === 'comment') {
        await env.DB.prepare('DELETE FROM comments WHERE id = ?').bind(body.targetId).run();
      } else {
        await env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(body.targetId).run();
      }
    }
    const newStatus = body.action === 'resolve' ? 'resolved' : 'dismissed';
    await env.DB.prepare(
      "UPDATE reports SET status = ?, resolved_at = datetime('now') WHERE id = ?"
    )
      .bind(newStatus, reportId)
      .run();
    return jsonResponse({ success: true });
  }

  // --- MEDIA VAULT ---
  if (path === '/api/media' && method === 'GET') {
    const scriptureId = url.searchParams.get('scriptureId');
    const { results } = scriptureId
      ? await env.DB.prepare(
          'SELECT * FROM media WHERE scripture_id = ? ORDER BY order_index ASC, uploaded_at DESC'
        )
          .bind(scriptureId)
          .all<Record<string, any>>()
      : await env.DB.prepare(
          'SELECT * FROM media ORDER BY order_index ASC, uploaded_at DESC'
        ).all<Record<string, any>>();
    return jsonResponse({ items: results.map(mapMedia) });
  }

  if (path === '/api/media' && method === 'POST') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser.uid, authUser.email, env))) return errorResponse('Forbidden', 403);
    const body = await readJsonBody<Record<string, any>>(request);
    if (!body?.title || !body?.fileUrl) return errorResponse('Missing title or fileUrl', 400);
    const id = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO media (id, title, description, file_url, file_type, file_name, order_index, scripture_id, storage_path)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        body.title,
        body.description || '',
        body.fileUrl,
        body.fileType || 'image',
        body.fileName || body.title,
        Number(body.orderIndex || 0),
        body.scriptureId || null,
        body.storagePath || null
      )
      .run();
    return jsonResponse({ success: true, id });
  }

  const mediaMatch = path.match(/^\/api\/media\/([^/]+)$/);
  if (mediaMatch) {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser.uid, authUser.email, env))) return errorResponse('Forbidden', 403);
    const id = decodeURIComponent(mediaMatch[1]);
    if (method === 'PATCH') {
      const body = await readJsonBody<Record<string, any>>(request);
      if (!body) return errorResponse('Invalid JSON', 400);
      await env.DB.prepare(
        `UPDATE media SET
          title = COALESCE(?, title),
          description = COALESCE(?, description),
          order_index = COALESCE(?, order_index),
          scripture_id = COALESCE(?, scripture_id)
         WHERE id = ?`
      )
        .bind(
          body.title ?? null,
          body.description ?? null,
          body.orderIndex ?? null,
          body.scriptureId ?? null,
          id
        )
        .run();
      return jsonResponse({ success: true });
    }
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM media WHERE id = ?').bind(id).run();
      return jsonResponse({ success: true });
    }
  }

  // --- SYSTEM CONFIG ---
  if (path === '/api/system-config') {
    const defaultCfg = {
      maintenanceMode: false,
      registrationOpen: true,
      aiEnabled: true,
      sessionTimeoutMinutes: 60,
    };
    if (method === 'GET') {
      const cached = await env.KV.get('system_config:global', 'json');
      if (cached) return jsonResponse({ config: cached });
      const row = await env.DB.prepare('SELECT value_json FROM system_config WHERE key = ?')
        .bind('global')
        .first<{ value_json: string }>();
      const cfg = row ? safeJsonParse(row.value_json, defaultCfg) : defaultCfg;
      return jsonResponse({ config: cfg });
    }
    if (method === 'PATCH' || method === 'POST') {
      if (!authUser) return errorResponse('Unauthorized', 401);
      if (!(await isUserAdmin(authUser.uid, authUser.email, env))) return errorResponse('Forbidden', 403);
      const body = await readJsonBody<Record<string, any>>(request);
      if (!body) return errorResponse('Invalid JSON', 400);
      const existingRow = await env.DB.prepare('SELECT value_json FROM system_config WHERE key = ?')
        .bind('global')
        .first<{ value_json: string }>();
      const merged = {
        ...(existingRow ? safeJsonParse(existingRow.value_json, defaultCfg) : defaultCfg),
        ...body,
        updatedAt: new Date().toISOString(),
      };
      await env.DB.prepare(
        `INSERT INTO system_config (key, value_json, updated_at)
         VALUES ('global', ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`
      )
        .bind(JSON.stringify(merged))
        .run();
      await env.KV.put('system_config:global', JSON.stringify(merged), { expirationTtl: 300 });
      return jsonResponse({ success: true, config: merged });
    }
  }

  return null;
}
