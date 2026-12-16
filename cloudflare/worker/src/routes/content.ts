import type { AuthUser, Env } from '../types';
import { isUserAdmin } from '../auth';
import { assertUploadAllowed, normalizeContentType, servedFileHeaders } from '../files';
import { CORS_HEADERS, errorResponse, jsonResponse, readJsonBody, requireJsonBody, safeJsonParse } from '../utils';
import {
  COMMENT_CONTENT_TYPES,
  LIMITS,
  REPORT_TARGET_TYPES,
  oneOf,
  requiredString,
  tagList,
} from '../validation';

/** Display identity for community content, taken from the stored profile (falls back to the token). */
async function authorIdentity(env: Env, user: AuthUser): Promise<{ name: string; photo: string | null }> {
  const row = await env.DB.prepare('SELECT display_name, photo_url FROM users WHERE uid = ?')
    .bind(user.uid)
    .first<{ display_name: string | null; photo_url: string | null }>();
  return {
    name: (row?.display_name || user.name || 'Seeker').slice(0, LIMITS.displayName),
    photo: row?.photo_url || user.picture || null,
  };
}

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

async function resolveOrCreateBookScripture(
  env: Env,
  opts: {
    scriptureId?: string | null;
    bookTitle?: string;
    bookSubtitle?: string;
    bookDescription?: string;
    bookCategory?: string;
    bookTradition?: string;
    bookYuga?: string;
    bookAuthor?: string;
    bookCoverImage?: string;
  }
): Promise<string | null> {
  const existingId = String(opts.scriptureId || '').trim();
  if (existingId) return existingId;
  const bookTitle = String(opts.bookTitle || '').trim();
  if (!bookTitle) return null;

  const baseSlug =
    bookTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'book';
  const existingBook = await env.DB.prepare('SELECT id FROM scriptures WHERE id = ? OR slug = ?')
    .bind(baseSlug, baseSlug)
    .first<{ id: string }>();
  const resolvedId = existingBook ? `${baseSlug}-${crypto.randomUUID().slice(0, 4)}` : baseSlug;

  await env.DB.prepare(
    `INSERT INTO scriptures (
      id, slug, title_json, description_json, category, tradition, yuga,
      author, cover_image, languages_json, tags_json, is_published
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
  )
    .bind(
      resolvedId,
      resolvedId,
      JSON.stringify({ en: bookTitle, sa: String(opts.bookSubtitle || '') }),
      JSON.stringify({ en: String(opts.bookDescription || '') }),
      String(opts.bookCategory || 'Puranas'),
      String(opts.bookTradition || 'Hinduism'),
      String(opts.bookYuga || 'Timeless'),
      String(opts.bookAuthor || 'MALOLA Library'),
      String(opts.bookCoverImage || ''),
      JSON.stringify(['en', 'sa']),
      JSON.stringify(['Book', 'PDF'])
    )
    .run();

  return resolvedId;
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

    // Drafts are only visible to admins (the CMS passes ?all=1).
    const canSeeDrafts = includeAll && authUser !== null && (await isUserAdmin(authUser, env));
    if (!canSeeDrafts) {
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
    if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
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
      if (!row.published && !(authUser && (await isUserAdmin(authUser, env)))) {
        return errorResponse('Blog not found', 404);
      }
      return jsonResponse({ blog: mapBlog(row) });
    }
    if (method === 'PATCH') {
      if (!authUser) return errorResponse('Unauthorized', 401);
      if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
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
      if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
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
    if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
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
    if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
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
    const body = await requireJsonBody(request);
    const content = requiredString(body.content, 'content', { max: LIMITS.postContent });
    const tags = tagList(body.tags);
    // Author name/photo come from the stored profile, never the request (prevents impersonation).
    const author = await authorIdentity(env, authUser);
    const id = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO posts (id, author_id, author_name, author_photo, content, tags_json)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
      .bind(id, authUser.uid, author.name, author.photo, content, JSON.stringify(tags))
      .run();
    return jsonResponse({ success: true, id });
  }

  const singlePostMatch = path.match(/^\/api\/posts\/([^/]+)$/);
  if (singlePostMatch) {
    if (!authUser) return errorResponse('Unauthorized', 401);
    const postId = decodeURIComponent(singlePostMatch[1]);
    const existing = await env.DB.prepare('SELECT author_id FROM posts WHERE id = ?')
      .bind(postId)
      .first<{ author_id: string }>();
    if (!existing) return errorResponse('Post not found', 404);
    const canModify =
      existing.author_id === authUser.uid || (await isUserAdmin(authUser, env));
    if (!canModify) return errorResponse('Forbidden', 403);

    if (method === 'PATCH') {
      const body = await requireJsonBody(request);
      const content =
        body.content === undefined ? null : requiredString(body.content, 'content', { max: LIMITS.postContent });
      const tags = body.tags === undefined ? null : JSON.stringify(tagList(body.tags));
      await env.DB.prepare(
        `UPDATE posts SET
           content = COALESCE(?, content),
           tags_json = COALESCE(?, tags_json),
           updated_at = datetime('now')
         WHERE id = ?`
      )
        .bind(content, tags, postId)
        .run();
      return jsonResponse({ success: true });
    }

    if (method === 'DELETE') {
      await env.DB.prepare("DELETE FROM comments WHERE content_id = ? AND content_type = 'post'")
        .bind(postId)
        .run();
      await env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(postId).run();
      return jsonResponse({ success: true });
    }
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
      const post = await env.DB.prepare('SELECT id FROM posts WHERE id = ?').bind(postId).first();
      if (!post) return errorResponse('Post not found', 404);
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
    const body = await requireJsonBody(request);
    const contentId = requiredString(body.contentId ?? body.postId, 'contentId', { max: 128 });
    const contentType = oneOf(body.contentType ?? 'post', 'contentType', COMMENT_CONTENT_TYPES);
    const content = requiredString(body.content, 'content', { max: LIMITS.commentContent });
    if (contentType === 'post') {
      const post = await env.DB.prepare('SELECT id FROM posts WHERE id = ?').bind(contentId).first();
      if (!post) return errorResponse('Post not found', 404);
    }
    const author = await authorIdentity(env, authUser);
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
        author.name,
        author.photo,
        content
      )
      .run();
    if (contentType === 'post') {
      await env.DB.prepare('UPDATE posts SET comments_count = comments_count + 1 WHERE id = ?')
        .bind(contentId)
        .run();
    }
    return jsonResponse({ success: true, id });
  }

  const singleCommentMatch = path.match(/^\/api\/comments\/([^/]+)$/);
  if (singleCommentMatch && method === 'DELETE') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    const commentId = decodeURIComponent(singleCommentMatch[1]);
    const existing = await env.DB.prepare(
      'SELECT author_id, content_id, content_type FROM comments WHERE id = ?'
    )
      .bind(commentId)
      .first<{ author_id: string; content_id: string; content_type: string }>();
    if (!existing) return errorResponse('Comment not found', 404);
    const canDelete =
      existing.author_id === authUser.uid || (await isUserAdmin(authUser, env));
    if (!canDelete) return errorResponse('Forbidden', 403);

    await env.DB.prepare('DELETE FROM comments WHERE id = ?').bind(commentId).run();
    if (existing.content_type === 'post') {
      await env.DB.prepare('UPDATE posts SET comments_count = MAX(0, comments_count - 1) WHERE id = ?')
        .bind(existing.content_id)
        .run();
    }
    return jsonResponse({ success: true });
  }

  if (path === '/api/reports' && method === 'GET') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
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
    const body = await requireJsonBody(request);
    const targetType = oneOf(body.targetType ?? 'post', 'targetType', REPORT_TARGET_TYPES);
    const targetId = requiredString(body.targetId, 'targetId', { max: 128 });
    const reason = requiredString(body.reason, 'reason', { max: LIMITS.reportReason });
    // Snapshot the reported content from the database, not from the reporter's request.
    const target =
      targetType === 'post'
        ? await env.DB.prepare('SELECT id, content, author_name FROM posts WHERE id = ?').bind(targetId).first<{ id: string; content: string; author_name: string }>()
        : await env.DB.prepare('SELECT content_id AS id, content, author_name FROM comments WHERE id = ?').bind(targetId).first<{ id: string; content: string; author_name: string }>();
    if (!target) return errorResponse(`${targetType === 'post' ? 'Post' : 'Comment'} not found`, 404);
    const duplicate = await env.DB.prepare(
      "SELECT id FROM reports WHERE reported_by = ? AND target_type = ? AND target_id = ? AND status = 'pending'"
    )
      .bind(authUser.uid, targetType, targetId)
      .first();
    if (duplicate) return jsonResponse({ success: true, id: (duplicate as { id: string }).id, duplicate: true });
    const id = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO reports (id, target_type, target_id, post_id, content, author_name, reported_by, reason, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
    )
      .bind(
        id,
        targetType,
        targetId,
        targetType === 'post' ? targetId : target.id,
        String(target.content || '').slice(0, 150),
        target.author_name || 'Unknown',
        authUser.uid,
        reason
      )
      .run();
    return jsonResponse({ success: true, id });
  }

  const reportMatch = path.match(/^\/api\/reports\/([^/]+)$/);
  if (reportMatch && method === 'PATCH') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
    const reportId = decodeURIComponent(reportMatch[1]);
    const body = await requireJsonBody<{ action: 'dismiss' | 'resolve'; targetType?: string; targetId?: string }>(request);
    oneOf(body.action, 'action', ['dismiss', 'resolve'] as const);
    if (body.action === 'resolve' && body.targetId) {
      if (body.targetType === 'comment') {
        await env.DB.prepare('DELETE FROM comments WHERE id = ?').bind(body.targetId).run();
      } else {
        await env.DB.prepare("DELETE FROM comments WHERE content_id = ? AND content_type = 'post'")
          .bind(body.targetId)
          .run();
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
    if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
    const body = await readJsonBody<Record<string, any>>(request);
    if (!body?.title || !body?.fileUrl) return errorResponse('Missing title or fileUrl', 400);

    const resolvedScriptureId = await resolveOrCreateBookScripture(env, {
      scriptureId: body.scriptureId,
      bookTitle: body.bookTitle,
      bookSubtitle: body.bookSubtitle,
      bookDescription: body.bookDescription || body.description,
      bookCategory: body.bookCategory,
      bookTradition: body.bookTradition,
      bookYuga: body.bookYuga,
      bookAuthor: body.bookAuthor,
      bookCoverImage: body.bookCoverImage,
    });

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
        resolvedScriptureId,
        body.storagePath || null
      )
      .run();

    if (resolvedScriptureId) {
      await env.DB.prepare("UPDATE scriptures SET updated_at = datetime('now') WHERE id = ?")
        .bind(resolvedScriptureId)
        .run();
    }
    return jsonResponse({ success: true, id, scriptureId: resolvedScriptureId });
  }

  // Upload binary PDF/media directly into Cloudflare KV (up to 24 MiB) + optional Book creation
  if (path === '/api/media/upload' && method === 'POST') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return errorResponse('Expected multipart/form-data upload', 400);
    }

    const fileEntry = form.get('file');
    if (!fileEntry || typeof fileEntry === 'string') {
      return errorResponse('Missing PDF/media file in form field "file"', 400);
    }

    const fileObj = fileEntry as unknown as File;
    // Some browsers send PDFs with an empty MIME type; fall back to the extension.
    const declaredType =
      normalizeContentType(fileObj.type) || (fileObj.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : '');
    const contentType = await assertUploadAllowed(fileObj, true, declaredType);

    const title = String(form.get('title') || fileObj.name.replace(/\.[^.]+$/, '') || 'Book PDF').trim();
    const description = String(form.get('description') || '').trim();
    const fileType = String(form.get('fileType') || 'pdf').trim() || 'pdf';
    const orderIndex = Number(form.get('orderIndex') || 1);
    const resolvedScriptureId = await resolveOrCreateBookScripture(env, {
      scriptureId: String(form.get('scriptureId') || ''),
      bookTitle: String(form.get('bookTitle') || ''),
      bookSubtitle: String(form.get('bookSubtitle') || ''),
      bookDescription: String(form.get('bookDescription') || description),
      bookCategory: String(form.get('bookCategory') || ''),
      bookTradition: String(form.get('bookTradition') || ''),
      bookYuga: String(form.get('bookYuga') || ''),
      bookAuthor: String(form.get('bookAuthor') || ''),
      bookCoverImage: String(form.get('bookCoverImage') || ''),
    });

    const id = crypto.randomUUID();
    const kvKey = `pdf:${id}`;

    const buffer = await fileObj.arrayBuffer();
    await env.KV.put(kvKey, buffer, {
      metadata: {
        contentType,
        fileName: fileObj.name,
        size: fileObj.size,
      },
    });

    const fileUrl = `${url.origin}/api/media/${id}/file`;
    await env.DB.prepare(
      `INSERT INTO media (id, title, description, file_url, file_type, file_name, order_index, scripture_id, storage_path)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        title,
        description,
        fileUrl,
        fileType,
        fileObj.name || `${title}.pdf`,
        Number.isFinite(orderIndex) ? orderIndex : 1,
        resolvedScriptureId,
        `kv:${kvKey}`
      )
      .run();

    if (resolvedScriptureId) {
      await env.DB.prepare("UPDATE scriptures SET updated_at = datetime('now') WHERE id = ?")
        .bind(resolvedScriptureId)
        .run();
    }

    return jsonResponse({ success: true, id, scriptureId: resolvedScriptureId, fileUrl });
  }

  // Public PDF/Media stream & CORS proxy: GET/HEAD /api/media/:id/file
  const mediaFileMatch = path.match(/^\/api\/media\/([^/]+)\/file$/);
  if (mediaFileMatch && (method === 'GET' || method === 'HEAD')) {
    const id = decodeURIComponent(mediaFileMatch[1]);
    const row = await env.DB.prepare(
      'SELECT id, file_url, file_type, file_name, storage_path FROM media WHERE id = ?'
    )
      .bind(id)
      .first<{
        id: string;
        file_url: string;
        file_type: string;
        file_name: string;
        storage_path: string | null;
      }>();

    if (!row) return errorResponse('Media file not found', 404);

    if (row.storage_path?.startsWith('kv:')) {
      const kvKey = row.storage_path.slice(3);
      const kvEntry = await env.KV.getWithMetadata<{ contentType?: string; fileName?: string }>(
        kvKey,
        'arrayBuffer'
      );
      if (!kvEntry?.value) return errorResponse('Stored file binary not found', 404);

      const totalSize = (kvEntry.value as ArrayBuffer).byteLength;
      const contentType =
        kvEntry.metadata?.contentType ||
        (row.file_type === 'pdf' ? 'application/pdf' : 'application/octet-stream');
      const baseHeaders: Record<string, string> = {
        ...CORS_HEADERS,
        ...servedFileHeaders(contentType, kvEntry.metadata?.fileName || row.file_name || 'book.pdf'),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'public, max-age=86400',
      };

      const rangeHeader = request.headers.get('Range');
      if (rangeHeader && rangeHeader.startsWith('bytes=')) {
        const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
        const start = startStr ? Math.max(0, Number(startStr)) : 0;
        const end = endStr ? Math.min(totalSize - 1, Number(endStr)) : totalSize - 1;
        if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= totalSize) {
          return new Response(null, {
            status: 416,
            headers: { ...baseHeaders, 'Content-Range': `bytes */${totalSize}` },
          });
        }
        const chunk = (kvEntry.value as ArrayBuffer).slice(start, end + 1);
        return new Response(method === 'HEAD' ? null : chunk, {
          status: 206,
          headers: {
            ...baseHeaders,
            'Content-Length': String(end - start + 1),
            'Content-Range': `bytes ${start}-${end}/${totalSize}`,
          },
        });
      }

      return new Response(method === 'HEAD' ? null : (kvEntry.value as ArrayBuffer), {
        status: 200,
        headers: {
          ...baseHeaders,
          'Content-Length': String(totalSize),
        },
      });
    }

    // Proxy external/Firebase URLs with permissive CORS headers for in-app Book PDF reading
    if (row.file_url && !row.file_url.endsWith(`/api/media/${id}/file`)) {
      const upstream = await fetch(row.file_url, {
        method,
        headers: request.headers.get('Range') ? { Range: request.headers.get('Range')! } : undefined,
      });
      const proxyHeaders = new Headers(upstream.headers);
      for (const [k, v] of Object.entries(CORS_HEADERS)) {
        proxyHeaders.set(k, v);
      }
      const upstreamType =
        row.file_type === 'pdf' && !proxyHeaders.get('Content-Type')?.includes('pdf')
          ? 'application/pdf'
          : proxyHeaders.get('Content-Type') || 'application/octet-stream';
      for (const [k, v] of Object.entries(servedFileHeaders(upstreamType, row.file_name || 'book.pdf'))) {
        proxyHeaders.set(k, v);
      }
      proxyHeaders.delete('Set-Cookie');
      return new Response(method === 'HEAD' ? null : upstream.body, {
        status: upstream.status,
        headers: proxyHeaders,
      });
    }

    return errorResponse('Invalid media source', 404);
  }

  const mediaMatch = path.match(/^\/api\/media\/([^/]+)$/);
  if (mediaMatch) {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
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
      const existing = await env.DB.prepare('SELECT storage_path, scripture_id FROM media WHERE id = ?')
        .bind(id)
        .first<{ storage_path: string | null; scripture_id: string | null }>();
      if (existing?.storage_path?.startsWith('kv:')) {
        await env.KV.delete(existing.storage_path.slice(3));
      }
      await env.DB.prepare('DELETE FROM media WHERE id = ?').bind(id).run();
      if (existing?.scripture_id) {
        await env.DB.prepare("UPDATE scriptures SET updated_at = datetime('now') WHERE id = ?")
          .bind(existing.scripture_id)
          .run();
      }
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
      if (!(await isUserAdmin(authUser, env))) return errorResponse('Forbidden', 403);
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
