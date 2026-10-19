// Browser side of the knowledge base: one lightweight index at start-up (names, systems, links —
// enough for navigation, 3D labels and lists), then each page's details on demand from /api/*.
export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; } // status 0 = network failure
}

async function getJSON(path) {
  let res;
  try { res = await fetch(path, { headers: { accept: 'application/json' } }); } catch (e) { throw new ApiError(0, '网络连接失败'); }
  if (!res.ok) throw new ApiError(res.status, `HTTP ${res.status}`);
  return res.json();
}

let index = null, booting = null;
const byId = new Map(), sysById = new Map(), links = new Map(), memo = new Map();

export const kb = {
  get ready() { return !!index; },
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
export function _reset() { index = null; booting = null; byId.clear(); sysById.clear(); links.clear(); memo.clear(); }
