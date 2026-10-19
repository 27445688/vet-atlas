// Worker entry. Runs only for /api/* and /video/* (run_worker_first in wrangler.toml);
// everything else is served straight from the static assets.
import { handleApi } from './api.js';
import { serveRange } from './range.js';
import { handleAi } from './ai/handler.js';

const API_CACHE = 'public, max-age=60'; // a new publish is visible within a minute
// public/_headers covers static assets only; the Worker's own responses get these here.
const SECURITY = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' };
function secure(res) {
  const out = new Response(res.body, res); // responses from fetch() have immutable headers
  for (const [k, v] of Object.entries(SECURITY)) out.headers.set(k, v);
  return out;
}

async function api(request, env, ctx) {
  const cache = request.method === 'GET' ? globalThis.caches?.default : null; // only on the custom domain
  const hit = cache && (await cache.match(request));
  if (hit) return hit;
  let res;
  try { res = await handleApi(new URL(request.url), env.DB); } catch (e) {
    console.error('api error', e);
    return new Response(JSON.stringify({ error: 'server_error' }), { status: 500, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
  }
  res.headers.set('cache-control', res.ok ? API_CACHE : 'no-store');
  if (cache && res.ok) ctx.waitUntil?.(cache.put(request, res.clone()));
  return res;
}

async function route(request, env, ctx) {
  const { pathname } = new URL(request.url);
  if (pathname.startsWith('/api/ai/')) { // streamed, never cached
    try { return await handleAi(request, env, { waitUntil: (p) => ctx.waitUntil?.(p) }); } catch (e) {
      console.error('ai_error', e?.name ?? 'unknown');
      return new Response(JSON.stringify({ error: 'server_error' }), { status: 500, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
    }
  }
  if (pathname.startsWith('/api/')) return api(request, env, ctx);
  if (pathname.startsWith('/video/')) return serveRange(request, env.ASSETS);
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env, ctx) {
    return secure(await route(request, env, ctx));
  },
};
