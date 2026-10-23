// Response and request helpers shared by every Worker route.
export const NO_STORE = { 'cache-control': 'no-store' };
export const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } });
// An internal failure, as JSON rather than Cloudflare's error page.
export const serverError = () => json({ error: 'server_error' }, 500, NO_STORE);

// public/_headers covers static assets only; the Worker's own responses get these here.
const SECURITY = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' };
export function secure(res) {
  const out = new Response(res.body, res); // responses from fetch() have immutable headers
  for (const [k, v] of Object.entries(SECURITY)) out.headers.set(k, v);
  return out;
}
// The read-only API is public data, and the edge cache keys it by address alone, so every response
// allows any origin (a copy cached for the website must also work for the iOS app).
export const READ_CORS = { 'access-control-allow-origin': '*' };
// The iOS app's pages (Capacitor) come from this origin.
export const APP_ORIGINS = ['capacitor://localhost'];
export const isAppOrigin = (request) => APP_ORIGINS.includes(request.headers.get('origin'));
// AI endpoints answer cross-origin only to the app (and, on the local dev Worker, localhost pages).
export function aiCors(request, env = {}) {
  const origin = request.headers.get('origin');
  let local = false;
  try { local = env.LOCAL_DEV === '1' && LOCAL.includes(new URL(origin).hostname); } catch { /* no origin */ }
  if (!origin || !(APP_ORIGINS.includes(origin) || local)) return {};
  return { 'access-control-allow-origin': origin, vary: 'origin' };
}
export const AI_PREFLIGHT = { 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type, x-ai-key', 'access-control-max-age': '86400' };
// The visitor's own AI key (the app's 设置), without the spaces or line breaks a paste may bring; null when absent.
export const userKey = (request) => request.headers.get('x-ai-key')?.trim() || null;

// HTML the Worker serves itself (pages with their own title) may not be framed by other sites either.
export const FRAME = { 'content-security-policy': "frame-ancestors 'self'", 'x-frame-options': 'SAMEORIGIN' };

// Only pages of this site may call the AI endpoints. In local development the page (Vite) runs on
// another port; `npm run dev` sets LOCAL_DEV for the local Worker (wrangler dev rewrites the request
// URL to the live host, so the URL can't tell), and the live site never accepts a localhost page.
const LOCAL = ['localhost', '127.0.0.1'];
export function originOk(request, env) {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  if (APP_ORIGINS.includes(origin)) return true;
  try {
    const o = new URL(origin);
    return o.host === new URL(request.url).host || (env.LOCAL_DEV === '1' && LOCAL.includes(o.hostname));
  } catch { return false; }
}

// The body as text, or null once it passes `max` bytes (stops reading instead of buffering it all).
export async function readCapped(request, max) {
  if (Number(request.headers.get('content-length')) > max) return null;
  if (!request.body) return '';
  const reader = request.body.getReader(), chunks = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { reader.cancel().catch(() => {}); return null; }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { all.set(c, at); at += c.byteLength; }
  return new TextDecoder().decode(all);
}
