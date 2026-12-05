import type { Env, ExecutionContext } from './types';
import { verifyFirebaseToken } from './auth';
import { CORS_HEADERS, errorResponse, jsonResponse } from './utils';
import { handleUsersRoute } from './routes/users';
import { handleScripturesRoute } from './routes/scriptures';
import { handleContentRoute } from './routes/content';
import { handleAiRoute } from './routes/ai';
import { handleStorageRoute } from './routes/storage';
import { handleFeaturesRoute } from './routes/features';

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    console.log(
      JSON.stringify({
        message: 'incoming request',
        method: request.method,
        path,
      })
    );

    try {
      if (path === '/' && (request.method === 'GET' || request.method === 'HEAD')) {
        const dbCheck = await env.DB.prepare('SELECT 1 as ok').first<{ ok: number }>();
        if (request.method === 'HEAD') {
          return new Response(null, { status: 200, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } });
        }
        return jsonResponse({
          service: 'malola-api',
          status: 'ok',
          db: dbCheck?.ok === 1,
          endpoints: [
            '/api/health',
            '/api/stats/public',
            '/api/scriptures',
            '/api/blogs',
            '/api/wisdom',
            '/api/posts',
            '/api/media',
            '/api/storage/upload',
            '/api/progress',
            '/api/bookmarks',
            '/api/sadhana',
            '/api/contact',
            '/api/newsletter',
            '/api/system-config',
          ],
          timestamp: new Date().toISOString(),
        });
      }

      if (path === '/api/health' && (request.method === 'GET' || request.method === 'HEAD')) {
        const dbCheck = await env.DB.prepare('SELECT 1 as ok').first<{ ok: number }>();
        if (request.method === 'HEAD') {
          return new Response(null, { status: 200, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } });
        }
        return jsonResponse({
          status: 'ok',
          service: 'malola-api',
          db: dbCheck?.ok === 1,
          timestamp: new Date().toISOString(),
        });
      }

      const authUser = await verifyFirebaseToken(request, env);

      const routes = [
        handleStorageRoute,
        handleFeaturesRoute,
        handleUsersRoute,
        handleScripturesRoute,
        handleContentRoute,
        handleAiRoute,
      ];
      for (const handler of routes) {
        const res = await handler(request, env, path, authUser);
        if (res) return res;
      }

      return errorResponse('Not Found', 404);
    } catch (error) {
      console.error(
        JSON.stringify({
          message: 'request failed',
          method: request.method,
          path,
          error: error instanceof Error ? error.message : String(error),
        })
      );
      return errorResponse('Internal Server Error', 500);
    }
  },
};
