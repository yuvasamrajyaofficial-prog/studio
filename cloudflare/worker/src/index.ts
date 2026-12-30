import type { AuthUser, Env, ExecutionContext } from './types';
import { assertAccountMayWrite, verifyFirebaseToken } from './auth';
import { CORS_HEADERS, SECURITY_HEADERS, HttpError, errorResponse, jsonResponse, toErrorResponse } from './utils';
import { handleUsersRoute } from './routes/users';
import { handleScripturesRoute } from './routes/scriptures';
import { handleContentRoute } from './routes/content';
import { handleAiRoute } from './routes/ai';
import { handleStorageRoute } from './routes/storage';
import { handleFeaturesRoute } from './routes/features';
import { handleFilmsRoute } from './routes/films';

const ROUTES = [
  handleStorageRoute,
  handleFeaturesRoute,
  handleUsersRoute,
  handleScripturesRoute,
  handleContentRoute,
  handleFilmsRoute,
  handleAiRoute,
];

/**
 * Routes an already-authenticated request. Exported so tests can drive the full router
 * (including the suspended-account guard) without minting real Firebase tokens.
 */
export async function routeRequest(request: Request, env: Env, authUser: AuthUser | null): Promise<Response> {
  const path = new URL(request.url).pathname;
  try {
    if (authUser) {
      await assertAccountMayWrite(authUser, env, request.method, path);
    }
    for (const handler of ROUTES) {
      const res = await handler(request, env, path, authUser);
      if (res) return res;
    }
    return errorResponse('Not Found', 404);
  } catch (error) {
    if (!(error instanceof HttpError)) throw error; // unexpected: let fetch() log it as a 500
    return toErrorResponse(error);
  }
}

function withRequestId(response: Response, requestId: string): Response {
  // Responses built by the router are mutable; streamed asset bodies are re-wrapped.
  const res = new Response(response.body, response);
  res.headers.set('X-Request-Id', requestId);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    if (!res.headers.has(k)) res.headers.set(k, v);
  }
  return res;
}

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname;
    const requestId = request.headers.get('cf-ray') || crypto.randomUUID();

    try {
      if ((path === '/' || path === '/api/health') && (request.method === 'GET' || request.method === 'HEAD')) {
        const dbCheck = await env.DB.prepare('SELECT 1 as ok').first<{ ok: number }>();
        if (request.method === 'HEAD') {
          return withRequestId(new Response(null, { status: 200, headers: CORS_HEADERS }), requestId);
        }
        return withRequestId(
          jsonResponse({
            status: 'ok',
            service: 'malola-api',
            db: dbCheck?.ok === 1,
            timestamp: new Date().toISOString(),
          }),
          requestId
        );
      }

      const authUser = await verifyFirebaseToken(request, env);
      const response = await routeRequest(request, env, authUser);

      if (response.status >= 400) {
        console.log(
          JSON.stringify({ message: 'request rejected', requestId, method: request.method, path, status: response.status })
        );
      }
      return withRequestId(response, requestId);
    } catch (error) {
      console.error(
        JSON.stringify({
          message: 'request failed',
          requestId,
          method: request.method,
          path,
          error: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
        })
      );
      // Never leak internal error text; the request id lets support find the log line.
      return withRequestId(
        jsonResponse({ error: 'Internal Server Error', code: 'INTERNAL_ERROR', requestId }, 500),
        requestId
      );
    }
  },
};
