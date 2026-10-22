// Pages served with their own <title>, description and canonical address (src/pages.js lists them),
// so each disease, guide and structure has an address search engines can index and link previews can
// describe. The page itself is still the single-page app's index.html; only its <head> changes.
import { PAGES, parsePath, entryOf, entryPath, canonicalPath, pageTitle } from '../src/pages.js';
import { esc, stripMarkup } from '../src/kb/text.js';
import { FRAME } from './http.js';
import { entryIndex, fullEntry } from './kb.js';

// index.html names hashed bundles that a new deploy replaces, so it is never cached for long.
const PAGE_CACHE = 'public, max-age=0, must-revalidate';
const DESC_MAX = 150;
// The site's own origin for canonical addresses: always https (wrangler dev and plain-http requests
// would otherwise put http:// into what search engines see), except on a local machine.
export const siteOrigin = (url) => (['localhost', '127.0.0.1'].includes(url.hostname) ? url.origin : `https://${url.host}`);
const clip = (s) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > DESC_MAX ? `${t.slice(0, DESC_MAX - 1)}…` : t; };

// → { title, description, canonical, status }. An unknown disease or guide is a 404 (the page says
// so too); an unknown ?s= on the 3D atlas is ignored, as the page ignores it.
export async function pageMeta(url, db) {
  const r = parsePath(url.pathname, url.search);
  const page = PAGES[r.path];
  const origin = siteOrigin(url);
  const meta = { title: pageTitle(page.title), description: page.description, canonical: origin + canonicalPath(r), status: 200 };
  const ref = entryOf(r);
  if (!page.entry) return meta;
  const missing = () => (page.entry.param
    ? { ...meta, canonical: origin + r.path }
    : { ...meta, title: pageTitle('页面不存在'), canonical: origin + url.pathname, status: 404 });
  if (!ref) return missing();
  const { rows, nameOf } = await entryIndex(db);
  const row = rows.get(ref.id);
  if (row?.type !== ref.type) return missing();
  const e = fullEntry(row);
  return { ...meta, title: pageTitle(page.entry.title(e.name)), description: clip(stripMarkup(e.summary ?? '', nameOf)) || page.description };
}

// The page's own <head>: title, description, Open Graph, and a canonical link — or, on a 404, noindex instead.
export function withMeta(html, { title, description, canonical, status }) {
  const attr = (name, key, value) => (s) => {
    const re = new RegExp(`(<meta\\s+${name}="${key}"\\s+content=")[^"]*(")`);
    return re.test(s) ? s.replace(re, (m, a, b) => `${a}${esc(value)}${b}`) : s.replace('</head>', `<meta ${name}="${key}" content="${esc(value)}" />\n</head>`);
  };
  const steps = [
    (s) => s.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`),
    attr('name', 'description', description), attr('property', 'og:title', title),
    attr('property', 'og:description', description), attr('property', 'og:url', canonical),
    (s) => s.replace('</head>', `${status === 404 ? '<meta name="robots" content="noindex" />' : `<link rel="canonical" href="${esc(canonical)}" />`}\n</head>`),
  ];
  return steps.reduce((s, f) => f(s), html);
}

export async function servePage(request, env) {
  const url = new URL(request.url);
  const asset = await env.ASSETS.fetch(new Request(new URL('/', url), { headers: { accept: 'text/html' } }));
  if (!asset.ok) return asset;
  let meta;
  // Without the knowledge base the page still opens, with the page's general title.
  try { meta = await pageMeta(url, env.DB); } catch (e) {
    console.error('page_meta', e?.message ?? 'unknown');
    const r = parsePath(url.pathname, url.search);
    meta = { title: pageTitle(PAGES[r.path].title), description: PAGES[r.path].description, canonical: siteOrigin(url) + r.path, status: 200 };
  }
  const html = withMeta(await asset.text(), meta);
  return new Response(request.method === 'HEAD' ? null : html, {
    status: meta.status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': PAGE_CACHE, ...FRAME },
  });
}

// /sitemap.xml: every page and every entry that has a page of its own, with its last update.
export async function sitemap(request, env) {
  const origin = siteOrigin(new URL(request.url));
  const { rows } = await entryIndex(env.DB);
  const entries = [...rows.values()].sort((a, b) => a.type.localeCompare(b.type) || a.ord - b.ord);
  const hasTopics = entries.some((r) => r.type === 'topic');
  const urls = Object.entries(PAGES)
    .filter(([path, p]) => !(p.entry && !p.entry.param) && (path !== '/guides' || hasTopics))
    .map(([path]) => ({ loc: path }));
  for (const r of entries) { const loc = entryPath(r.type, r.id); if (loc) urls.push({ loc, lastmod: r.updated_at }); }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${esc(origin + u.loc)}</loc>${u.lastmod ? `<lastmod>${esc(u.lastmod)}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
