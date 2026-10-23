// Browser side of the knowledge base: one lightweight index at start-up (names, systems, links —
// enough for navigation, 3D labels and lists), then each page's details on demand from /api/*.
export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; } // status 0 = network failure
}

// Where the API lives and whose AI key goes with a request. The website keeps the defaults (same
// origin, no key: the server's keys answer); the iOS app sets the site's address, the visitor's own
// keys and a cache for offline reading.
let cfg = { base: '', aiKey: async () => null, cache: null };
export function configureApi({ base = '', aiKey = async () => null, cache = null } = {}) { cfg = { base, aiKey, cache }; }
export const apiURL = (path) => `${cfg.base}${path}`;
// The x-ai-key header for a provider's models, or none when no key is set.
export async function aiHeaders(provider) {
  const key = provider ? await cfg.aiKey(provider) : null;
  return key ? { 'x-ai-key': key } : {};
}

// A request that hangs (flaky mobile network, stalled edge) counts as a network failure, so the page
// shows “重试” instead of spinning forever.
let timeoutMs = 15000;
// With a cache (the iOS app), a response read before is returned at once and refreshed in the
// background; offline, the cached copy is all there is. Searches are never cached.
let offline = false, offlineListener = () => {};
// Told when that changes: a request with nothing cached to fall back on found no network, or one got
// through again. A failed background refresh is not news (see getJSON).
export const onOfflineChange = (fn) => { offlineListener = fn; };
const setOffline = (v) => { if (offline !== v) { offline = v; offlineListener(v); } };
const cacheable = (path) => path.startsWith('/api/') && !path.startsWith('/api/search');
async function getJSON(path) {
  const cache = cfg.cache && cacheable(path) ? cfg.cache : null;
  const hit = cache?.get(path); // one read: a cached response can be a few hundred KB
  if (hit !== undefined) {
    // A failed refresh changes nothing: the copy on screen is still good. On a shaky connection one
    // request can fail or time out while the phone is online.
    fetchJSON(path).then((j) => { setOffline(false); cache.put(path, j); }, () => {});
    return hit;
  }
  try {
    const j = await fetchJSON(path);
    setOffline(false);
    cache?.put(path, j);
    return j;
  } catch (e) {
    if (e instanceof ApiError && e.status === 0) setOffline(true);
    throw e;
  }
}
async function fetchJSON(path) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    let res;
    try { res = await fetch(apiURL(path), { headers: { accept: 'application/json' }, signal: ctl.signal }); } catch (e) { throw new ApiError(0, '网络连接失败'); }
    if (!res.ok) throw new ApiError(res.status, `HTTP ${res.status}`);
    try { return await res.json(); } catch (e) { throw new ApiError(0, '数据没有完整返回'); }
  } finally { clearTimeout(timer); }
}

let index = null, booting = null;
const byId = new Map(), sysById = new Map(), links = new Map(), memo = new Map();

export const kb = {
  get ready() { return !!index; },
  // The last request found no network (the page may be showing cached content).
  get offline() { return offline; },
  get meta() { return index?.meta ?? {}; },
  get systems() { return index?.systems ?? []; },
  system: (id) => sysById.get(id),
  get: (id) => byId.get(id),
  all: (type) => (index?.entries ?? []).filter((e) => e.type === type),
  linked: (id) => links.get(id) ?? [],
};

export function boot() {
  booting ||= getJSON('/api/index').then((j) => {
    index = j;
    for (const e of j.entries) byId.set(e.id, e);
    for (const s of j.systems) sysById.set(s.id, s);
    for (const [a, b] of j.links) {
      if (!links.has(a)) links.set(a, []); if (!links.has(b)) links.set(b, []);
      links.get(a).push(b); links.get(b).push(a);
    }
  }).catch((e) => { booting = null; throw e; });
  return booting;
}

// Successful responses are kept for the session; failures are forgotten so “重试” really retries.
const cached = (key, path) => {
  if (!memo.has(key)) memo.set(key, getJSON(path).catch((e) => { memo.delete(key); throw e; }));
  return memo.get(key);
};

export const api = {
  entry: (id) => cached(`entry:${id}`, `/api/entry/${encodeURIComponent(id)}`),
  list: (type) => cached(`list:${type}`, `/api/list/${type}`),
  sources: () => cached('sources', '/api/sources'),
  epi: () => cached('epi', '/api/epi'),
  reference: () => cached('reference', '/api/reference'),
  search: (q) => getJSON(`/api/search?q=${encodeURIComponent(q)}`),
};

// Test hook: forget everything loaded so far.
export function _reset({ timeout = 15000 } = {}) { timeoutMs = timeout; offline = false; index = null; booting = null; byId.clear(); sysById.clear(); links.clear(); memo.clear(); }
