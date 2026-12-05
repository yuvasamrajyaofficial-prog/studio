import type { AuthUser, Env } from '../types';
import { isUserAdmin } from '../auth';
import { CORS_HEADERS, errorResponse, jsonResponse } from '../utils';

const ADMIN_ONLY_FOLDERS = new Set(['media-vault', 'books', 'blog-covers', 'scripture-covers']);
const MAX_KV_UPLOAD_BYTES = 24 * 1024 * 1024; // Cloudflare KV 25 MiB limit per value

function sanitizeSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^_+|_+$/g, '') || 'file';
}

export async function handleStorageRoute(
  request: Request,
  env: Env,
  path: string,
  authUser: AuthUser | null
): Promise<Response | null> {
  if (!path.startsWith('/api/storage')) {
    return null;
  }

  const method = request.method;
  const url = new URL(request.url);

  // Admin: list stored assets & total storage footprint
  if (path === '/api/storage' && method === 'GET') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    if (!(await isUserAdmin(authUser.uid, authUser.email, env))) {
      return errorResponse('Forbidden', 403);
    }
    const { results } = await env.DB.prepare(
      'SELECT * FROM storage_assets ORDER BY created_at DESC LIMIT 200'
    ).all<Record<string, any>>();
    const totalBytes = results.reduce((sum, r) => sum + Number(r.size_bytes || 0), 0);
    return jsonResponse({
      totalBytes,
      count: results.length,
      assets: results.map((r) => ({
        id: r.id,
        ownerUid: r.owner_uid,
        folder: r.folder,
        fileName: r.file_name,
        contentType: r.content_type,
        sizeBytes: Number(r.size_bytes || 0),
        kvKey: r.kv_key,
        url: r.url,
        createdAt: r.created_at,
      })),
    });
  }

  // Upload any user or admin binary (avatar, soul-id card, cover image, general media) into Cloudflare KV
  if (path === '/api/storage/upload' && method === 'POST') {
    if (!authUser) return errorResponse('Unauthorized', 401);

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return errorResponse('Expected multipart/form-data upload', 400);
    }

    const fileEntry = form.get('file');
    if (!fileEntry || typeof fileEntry === 'string') {
      return errorResponse('Missing binary in form field "file"', 400);
    }

    const fileObj = fileEntry as unknown as File;
    if (fileObj.size <= 0) {
      return errorResponse('Uploaded file is empty', 400);
    }
    if (fileObj.size > MAX_KV_UPLOAD_BYTES) {
      return errorResponse('File exceeds Cloudflare KV 24 MiB upload limit', 413);
    }

    const folder = sanitizeSegment(String(form.get('folder') || 'user-uploads'));
    if (ADMIN_ONLY_FOLDERS.has(folder)) {
      if (!(await isUserAdmin(authUser.uid, authUser.email, env))) {
        return errorResponse('Admin privileges required for this folder', 403);
      }
    }

    const customAssetId = String(form.get('assetId') || '').trim();
    const assetId = customAssetId ? sanitizeSegment(customAssetId) : crypto.randomUUID();
    const fileName = sanitizeSegment(fileObj.name || `${assetId}.bin`);
    const contentType = fileObj.type || 'application/octet-stream';
    const kvKey = `asset:${folder}:${assetId}`;

    // If re-uploading with a deterministic assetId (e.g. avatar_${uid}), enforce ownership
    if (customAssetId) {
      const existing = await env.DB.prepare('SELECT owner_uid, kv_key FROM storage_assets WHERE id = ?')
        .bind(assetId)
        .first<{ owner_uid: string; kv_key: string }>();
      if (existing && existing.owner_uid !== authUser.uid) {
        if (!(await isUserAdmin(authUser.uid, authUser.email, env))) {
          return errorResponse('Forbidden', 403);
        }
      }
      if (existing?.kv_key && existing.kv_key !== kvKey) {
        await env.KV.delete(existing.kv_key);
      }
    }

    const buffer = await fileObj.arrayBuffer();
    await env.KV.put(kvKey, buffer, {
      metadata: {
        contentType,
        fileName,
        size: fileObj.size,
        ownerUid: authUser.uid,
        folder,
      },
    });

    const publicUrl = `${url.origin}/api/storage/${encodeURIComponent(assetId)}`;
    await env.DB.prepare(
      `INSERT INTO storage_assets (id, owner_uid, folder, file_name, content_type, size_bytes, kv_key, url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         folder = excluded.folder,
         file_name = excluded.file_name,
         content_type = excluded.content_type,
         size_bytes = excluded.size_bytes,
         kv_key = excluded.kv_key,
         url = excluded.url,
         created_at = datetime('now')`
    )
      .bind(assetId, authUser.uid, folder, fileName, contentType, fileObj.size, kvKey, publicUrl)
      .run();

    return jsonResponse({
      success: true,
      id: assetId,
      kvKey,
      url: publicUrl,
      contentType,
      sizeBytes: fileObj.size,
      fileName,
    });
  }

  // Delete by KV key/path or URL: DELETE /api/storage/by-path?path=...
  if (path === '/api/storage/by-path' && method === 'DELETE') {
    if (!authUser) return errorResponse('Unauthorized', 401);
    const targetPath = (url.searchParams.get('path') || '').trim();
    if (!targetPath) return errorResponse('Missing path', 400);

    const row = await env.DB.prepare(
      'SELECT id, owner_uid, kv_key FROM storage_assets WHERE id = ? OR kv_key = ? OR url = ?'
    )
      .bind(targetPath, targetPath, targetPath)
      .first<{ id: string; owner_uid: string; kv_key: string }>();

    if (row) {
      const canDelete =
        row.owner_uid === authUser.uid || (await isUserAdmin(authUser.uid, authUser.email, env));
      if (!canDelete) return errorResponse('Forbidden', 403);
      await env.KV.delete(row.kv_key);
      await env.DB.prepare('DELETE FROM storage_assets WHERE id = ?').bind(row.id).run();
      return jsonResponse({ success: true, deletedId: row.id });
    }

    // Legacy KV media prefix cleanup (admin only)
    if (targetPath.startsWith('kv:') && (await isUserAdmin(authUser.uid, authUser.email, env))) {
      await env.KV.delete(targetPath.slice(3));
      return jsonResponse({ success: true });
    }

    return jsonResponse({ success: true, notFound: true });
  }

  // Stream / Delete single asset by ID: /api/storage/:id
  const assetMatch = path.match(/^\/api\/storage\/([^/]+)$/);
  if (assetMatch) {
    const assetId = decodeURIComponent(assetMatch[1]);

    if (method === 'GET' || method === 'HEAD') {
      const row = await env.DB.prepare(
        'SELECT id, kv_key, content_type, file_name FROM storage_assets WHERE id = ?'
      )
        .bind(assetId)
        .first<{ id: string; kv_key: string; content_type: string; file_name: string }>();

      const kvKey = row?.kv_key || `asset:user-uploads:${assetId}`;
      const kvEntry = await env.KV.getWithMetadata<{ contentType?: string; fileName?: string }>(
        kvKey,
        'arrayBuffer'
      );

      if (!kvEntry?.value) {
        return errorResponse('Asset not found', 404);
      }

      const buf = kvEntry.value as ArrayBuffer;
      const contentType = row?.content_type || kvEntry.metadata?.contentType || 'application/octet-stream';
      const safeName = (row?.file_name || kvEntry.metadata?.fileName || assetId).replace(/"/g, '');

      return new Response(method === 'HEAD' ? null : buf, {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': contentType,
          'Content-Length': String(buf.byteLength),
          'Content-Disposition': `inline; filename="${safeName}"`,
          'Cache-Control': 'public, max-age=86400',
        },
      });
    }

    if (method === 'DELETE') {
      if (!authUser) return errorResponse('Unauthorized', 401);
      const row = await env.DB.prepare('SELECT id, owner_uid, kv_key FROM storage_assets WHERE id = ?')
        .bind(assetId)
        .first<{ id: string; owner_uid: string; kv_key: string }>();
      if (!row) return errorResponse('Asset not found', 404);

      const canDelete =
        row.owner_uid === authUser.uid || (await isUserAdmin(authUser.uid, authUser.email, env));
      if (!canDelete) return errorResponse('Forbidden', 403);

      await env.KV.delete(row.kv_key);
      await env.DB.prepare('DELETE FROM storage_assets WHERE id = ?').bind(row.id).run();
      return jsonResponse({ success: true });
    }
  }

  return null;
}
