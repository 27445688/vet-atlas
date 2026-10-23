// Worker entry. Runs only for the paths in run_worker_first (wrangler.toml): /api/*, /video/*, the
// site's pages and /sitemap.xml; every other file is served straight from the static assets.
import { handleApi } from './api.js';
import { serveRange } from './range.js';
import { handleAi } from './ai/handler.js';
import { handleCheer } from './extras/cheer.js';
import { servePage, sitemap } from './pages.js';
import { serverError, secure, READ_CORS, aiCors, AI_PREFLIGHT } from './http.js';
import { isPage } from '../src/pages.js';

const API_CACHE = 'public, max-age=60'; // a new publish is visible within a minute

async function api(request, env, ctx) {
  const cache = request.method === 'GET' ? globalThis.caches?.default : null; // only on the custom domain
  // A cached copy goes out with this Worker's own browser lifetime: served from the cache as it is, it
  // would carry the zone's Browser Cache TTL (4 h), and browsers would keep data from before a publish.
  const hit = cache && (await cache.match(request));
  if (hit) { const res = new Response(hit.body, hit); res.headers.set('cache-control', API_CACHE); withHeaders(res, READ_CORS); return res; }
  let res;
  try { res = await handleApi(new URL(request.url), env.DB); } catch (e) {
    console.error('api error', e);
    return withHeaders(serverError(), READ_CORS);
  }
  res.headers.set('cache-control', res.ok ? API_CACHE : 'no-store');
  withHeaders(res, READ_CORS);
  if (cache && res.ok) ctx.waitUntil?.(cache.put(request, res.clone()));
  return res;
}

const withHeaders = (res, headers) => { for (const [k, v] of Object.entries(headers)) res.headers.set(k, v); return res; };

// AI responses are streamed and never cached. A failure logs only the error's name (never content).
// The iOS app calls them cross-origin: its preflight is answered here, and every answer carries the
// app's origin.
async function ai(handler, request, env, ctx) {
  let cors = {};
  try { cors = aiCors(request, env); } catch { /* an env that throws is reported below */ }
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, ...AI_PREFLIGHT } });
  let res;
  try { res = await handler(request, env, { waitUntil: (p) => ctx.waitUntil?.(p) }); } catch (e) {
    console.error('ai_error', e?.name ?? 'unknown');
    res = serverError();
  }
  return withHeaders(new Response(res.body, res), cors);
}

async function route(request, env, ctx) {
  const { pathname } = new URL(request.url);
  if (pathname === '/api/ai/cheer') return ai(handleCheer, request, env, ctx);
  if (pathname.startsWith('/api/ai/')) return ai(handleAi, request, env, ctx);
  if (pathname.startsWith('/api/')) return api(request, env, ctx);
  if (pathname.startsWith('/video/')) return serveRange(request, env.ASSETS);
  if (pathname === '/sitemap.xml') { try { return await sitemap(request, env); } catch (e) { console.error('sitemap', e?.message ?? 'unknown'); return serverError(); } }
  if ((request.method === 'GET' || request.method === 'HEAD') && isPage(pathname)) return servePage(request, env);
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env, ctx) {
    return secure(await route(request, env, ctx));
  },
};
