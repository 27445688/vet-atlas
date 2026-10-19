// Read-only knowledge-base API over D1. `db` only needs D1's prepare().bind().all()/first(),
// so the same code runs against Cloudflare D1 and the Node SQLite test helper.
import { normalize, terms } from '../src/kb/normalize.js';
import { stripMarkup } from '../src/kb/text.js';
import { texts } from '../kb/fields.mjs';
import { makeIndex } from '../src/kb/rank.js';
import { expandQuery } from '../src/kb/synonyms.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
const notFound = () => json({ error: 'not_found' }, 404);
const parse = (v, fallback = null) => (v == null ? fallback : JSON.parse(v));
const all = async (db, q, ...args) => (await db.prepare(q).bind(...args).all()).results;
const first = (db, q, ...args) => db.prepare(q).bind(...args).first();

const TYPES = ['disease', 'structure', 'topic', 'reference'];
const ENTRY_COLS = 'id, type, name, en, latin, system, species, only_sp, sex, kind, urgency, ord, aliases, summary, body, review_status, reviewed_by, reviewed_at, updated_at, changed_after_review';

const indexEntry = (r) => ({
  id: r.id, type: r.type, name: r.name, en: r.en, latin: r.latin, system: r.system, species: parse(r.species, []),
  only: r.only_sp, sex: r.sex, kind: r.kind, urgency: r.urgency, order: r.ord, review: { status: r.review_status },
});
export const fullEntry = (r) => ({
  ...indexEntry(r), aliases: parse(r.aliases, []), summary: r.summary, ...parse(r.body, {}),
  review: { status: r.review_status, by: r.reviewed_by, date: r.reviewed_at },
  updated: r.updated_at, changedAfterReview: !!r.changed_after_review,
});
const source = (s) => ({
  id: s.id, tier: s.tier, title: s.title, who: s.who, year: s.year, journal: s.journal, doi: s.doi, url: s.url, note: s.note, verified: !!s.verified,
});

// Card fields per list type (the full entry is fetched on the detail page).
const CARD = {
  disease: (e) => ({ id: e.id, name: e.name, en: e.en, summary: e.summary, species: e.species, system: e.system, urgency: e.urgency, aliases: e.aliases, keywords: e.keywords ?? [], signs: e.signs, epi: e.epi ?? [], figure: e.figure, review: e.review, updated: e.updated }),
  topic: (e) => ({ id: e.id, name: e.name, en: e.en, kind: e.kind, scenario: e.scenario, species: e.species, summary: e.summary, review: e.review, updated: e.updated }),
  structure: (e) => ({ id: e.id, name: e.name, en: e.en, latin: e.latin, system: e.system, summary: e.summary, only: e.only, sex: e.sex }),
};

async function meta(db) {
  const m = Object.fromEntries((await all(db, 'SELECT key, value FROM meta')).map((r) => [r.key, r.value]));
  return { version: m.version, builtAt: m.builtAt, counts: parse(m.counts, {}), review: parse(m.review, {}) };
}

async function index(db) {
  const [m, systems, entries, links] = await Promise.all([
    meta(db),
    all(db, 'SELECT id, name, en, latin, color, descr, ord FROM systems ORDER BY ord'),
    all(db, `SELECT ${ENTRY_COLS} FROM entries ORDER BY type, ord`),
    all(db, 'SELECT a, b, kind FROM links'),
  ]);
  return {
    meta: m,
    systems: systems.map((s) => ({ id: s.id, name: s.name, en: s.en, latin: s.latin, color: s.color, desc: s.descr, order: s.ord })),
    entries: entries.map(indexEntry),
    links: links.map((l) => [l.a, l.b, l.kind]),
  };
}

async function entry(db, id) {
  const r = await first(db, `SELECT ${ENTRY_COLS} FROM entries WHERE id = ?`, id);
  if (!r) return notFound();
  const [srcs, related] = await Promise.all([
    all(db, 'SELECT s.* FROM citations c JOIN sources s ON s.id = c.source_id WHERE c.entry_id = ? ORDER BY c.pos', id),
    all(db, `SELECT e.id, e.type, e.name, e.system, e.only_sp, e.sex, e.ord FROM links l JOIN entries e ON e.id = CASE WHEN l.a = ? THEN l.b ELSE l.a END
             WHERE l.a = ? OR l.b = ? ORDER BY e.type, e.ord`, id, id, id),
  ]);
  return json({
    entry: fullEntry(r), sources: srcs.map(source),
    related: related.map((x) => ({ id: x.id, type: x.type, name: x.name, system: x.system, only: x.only_sp, sex: x.sex })),
  });
}

async function list(db, type) {
  if (!Object.hasOwn(CARD, type)) return notFound(); // not __proto__, constructor …
  const rows = await all(db, `SELECT ${ENTRY_COLS} FROM entries WHERE type = ? ORDER BY ord`, type);
  return json({ items: rows.map((r) => CARD[type](fullEntry(r))) });
}

async function sources(db) {
  const [tiers, rows] = await Promise.all([all(db, 'SELECT * FROM tiers ORDER BY tier'), all(db, 'SELECT * FROM sources ORDER BY tier, ord')]);
  return json({
    tiers: Object.fromEntries(tiers.map((t) => [t.tier, { name: t.name, desc: t.descr }])),
    sources: rows.map((s) => ({ ...source(s), citedBy: s.cited_by })),
  });
}

async function epi(db) {
  const [sets, rows, compare, studies, global] = await Promise.all([
    all(db, 'SELECT * FROM epi_datasets'), all(db, 'SELECT * FROM epi_rows ORDER BY dataset_id, kind, rank'), all(db, 'SELECT * FROM epi_compare ORDER BY ord'),
    all(db, 'SELECT id, body FROM epi_studies ORDER BY ord'), all(db, 'SELECT key, body FROM epi_global'),
  ]);
  const g = Object.fromEntries(global.map((r) => [r.key, JSON.parse(r.body)]));
  const out = {
    compare: compare.map((r) => [r.name, r.dog_pct, r.cat_pct]),
    studies: studies.map((r) => ({ id: r.id, ...JSON.parse(r.body) })), ranks: g.ranks ?? {}, notes: g.notes ?? [],
  };
  for (const d of sets) {
    const mine = rows.filter((r) => r.dataset_id === d.id);
    out[d.species] = {
      meta: { n: d.n, clinics: d.clinics, year: d.year, withDisorder: d.with_disorder, source: d.source_id },
      precise: mine.filter((r) => r.kind === 'precise').map((r) => [r.name, r.en, r.pct, r.lo, r.hi, r.disease_id]),
      grouped: mine.filter((r) => r.kind === 'grouped').map((r) => [r.name, r.en, r.pct]),
    };
  }
  return json(out);
}

async function reference(db) {
  const [rows, cites] = await Promise.all([
    all(db, `SELECT ${ENTRY_COLS} FROM entries WHERE type = 'reference' ORDER BY ord`),
    all(db, "SELECT c.entry_id, s.* FROM citations c JOIN sources s ON s.id = c.source_id JOIN entries e ON e.id = c.entry_id WHERE e.type = 'reference' ORDER BY c.entry_id, c.pos"),
  ]);
  return json({
    blocks: rows.map((r) => {
      const e = fullEntry(r);
      return {
        id: e.id, name: e.name, short: e.short, latin: e.latin, note: e.note, footnote: e.footnote, data: e.data,
        sources: cites.filter((c) => c.entry_id === e.id).map(source), review: e.review, updated: e.updated, changedAfterReview: e.changedAfterReview,
      };
    }),
  });
}

const SNIP = 24;
// Snippet around the first query word found in the entry's readable text.
function snippet(e, ts, nameOf) {
  const plain = texts(e.type, e).map((t) => stripMarkup(t.text, nameOf)).join('；'); // [[fic]] → its name, not the id
  const hay = plain.normalize('NFKC').toLowerCase();
  for (const t of ts) {
    const i = hay.indexOf(t);
    if (i >= 0) {
      const a = Math.max(0, i - SNIP), b = Math.min(plain.length, i + t.length + SNIP);
      return (a > 0 ? '…' : '') + plain.slice(a, b) + (b < plain.length ? '…' : '');
    }
  }
  return stripMarkup(e.summary ?? '', nameOf).slice(0, SNIP * 2);
}

// The whole knowledge base fits in memory: one index per database and publish. A publish is the
// version plus its build time (an uncommitted tree keeps the same -dirty version across publishes).
// Concurrent first requests share one build; a failed build is not kept.
const indexCache = new WeakMap();
const lower = (t) => String(t ?? '').normalize('NFKC').toLowerCase();
export async function entryIndex(db) {
  const m = Object.fromEntries((await all(db, "SELECT key, value FROM meta WHERE key IN ('version', 'builtAt')")).map((r) => [r.key, r.value]));
  const key = `${m.version ?? ''} ${m.builtAt ?? ''}`;
  const hit = indexCache.get(db);
  if (hit?.key === key) return hit.built;
  const built = buildIndex(db);
  indexCache.set(db, { key, built });
  built.catch(() => { if (indexCache.get(db)?.built === built) indexCache.delete(db); });
  return built;
}

async function buildIndex(db) {
  const rows = await all(db, `SELECT ${ENTRY_COLS}, search_text FROM entries`);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const nameOf = (id) => byId.get(id)?.name;
  // Index readable text (lower case, word boundaries kept) rather than search_text, whose
  // normalize() glues English words together ("gastric dilatation volvulus" must still match).
  const docs = rows.map((r) => {
    const e = fullEntry(r);
    const parts = [e.name, e.en, e.latin, ...(e.aliases ?? []), ...(e.keywords ?? []), e.summary, ...texts(e.type, e).map((t) => t.text)];
    return { id: r.id, text: parts.filter(Boolean).map((t) => lower(stripMarkup(t, nameOf))).join('\u0001') };
  });
  const body = makeIndex(docs);
  // An entry named in the question ("猫甲亢和慢性肾病") gets a bonus — only for a whole name or alias,
  // never for shared fragments (吐不出来 vs 生不出来).
  const names = rows.map((r) => ({ id: r.id, names: [r.name, r.en, ...parse(r.aliases, [])].map(nameMatcher).filter(Boolean) }));
  const index = {
    search(q, { limit = 20, weight = () => 1 } = {}) {
      const qq = expandQuery(q), query = { nq: normalize(q), words: latinWords(q) };
      const score = new Map(body.search(qq, { limit: 500, weight }).map((h) => [h.id, h.score]));
      const top = Math.max(1, ...score.values());
      for (const n of names) if (n.names.some((m) => m(query))) score.set(n.id, (score.get(n.id) ?? 0) + NAME_BONUS * top * weight(n.id));
      return [...score].filter(([, s]) => s > 0).map(([id, s]) => ({ id, score: s })).sort((a, b) => b.score - a.score).slice(0, limit);
    },
  };
  return { rows: byId, index };
}
const NAME_BONUS = 0.6;

// Latin names and abbreviations count only as whole words in the question (with its spaces kept):
// "PS" is not inside "PSS", nor "fic" inside "specific". Chinese names count anywhere, but a Latin
// letter or digit at their edge must not run on into a Latin word.
const HAN = /\p{Script=Han}/u, LATIN = /[\p{Script=Latin}\p{N}]/u;
const latinWords = (s) => lower(s).match(/[\p{Script=Latin}\p{N}]+/gu) ?? [];
function nameMatcher(name) {
  if (!name) return null;
  if (HAN.test(name)) {
    const n = normalize(name);
    if (n.length < 2) return null;
    const edge = (ch) => !!ch && LATIN.test(ch);
    return ({ nq }) => {
      for (let i = nq.indexOf(n); i >= 0; i = nq.indexOf(n, i + 1)) {
        if (!(edge(n[0]) && edge(nq[i - 1])) && !(edge(n.at(-1)) && edge(nq[i + n.length]))) return true;
      }
      return false;
    };
  }
  const w = latinWords(name);
  if (w.join('').length < 2) return null;
  return ({ words }) => words.some((_, i) => w.every((x, j) => words[i + j] === x));
}

const PER_GROUP = 20;

// 犬/狗/猫 in a search pick a species instead of matching as text: "犬 呕吐" must find 急性呕吐与腹泻,
// whose text never says 犬. A species character that starts a longer word (猫腹泻, 猫哮喘) is split
// off; two-character names (猫瘟, 犬瘟) stay whole. A query of species words alone matches the word.
const SPECIES = { 犬: 'dog', 狗: 'dog', 猫: 'cat' };
const SPECIES_WORD = { dog: '犬', cat: '猫' };
export function splitSpecies(q) {
  const species = new Set();
  const words = String(q ?? '').split(/\s+/).map((w) => {
    let n = normalize(w), s = w.normalize('NFKC');
    if (n && [...n].every((ch) => SPECIES[ch])) { for (const ch of n) species.add(SPECIES[ch]); return ''; }
    while (n.length >= 3 && SPECIES[n[0]]) { species.add(SPECIES[n[0]]); s = s.replace(n[0], ''); n = n.slice(1); }
    return s;
  }).filter((w) => normalize(w));
  const text = words.length ? words.join(' ') : [...species].map((sp) => SPECIES_WORD[sp]).join(' ');
  return { text, species: [...species] };
}
// Entries without a species (reference blocks) suit every species.
const suits = (row, species) => !species.length || !row?.species || parse(row.species, []).some((s) => species.includes(s));

async function search(db, q) {
  const { text, species } = splitSpecies(q);
  const ts = terms(text);
  if (!ts.length) return json({ q, groups: [] });
  // Every word must appear in the entry's search text; matched in memory, so a search reads no rows
  // from D1 (the index is already loaded) and long Chinese words need no LIKE pattern.
  const { index, rows: byId } = await entryIndex(db);
  const rows = [...byId.values()].filter((r) => suits(r, species) && ts.every((t) => r.search_text?.includes(t)));
  const nq = normalize(q);
  const rank = (r) => {
    const has = (s) => ts.every((t) => normalize(s).includes(t));
    // The entry whose name or alias *is* the query ("心脏", "猫哮喘") leads, ahead of every partial hit.
    if ([r.name, r.en, ...parse(r.aliases, [])].some((n) => normalize(n) === nq)) return -1;
    if (has(r.name) || has(parse(r.aliases, []).join(' '))) return 0;
    if (has(`${r.en ?? ''} ${r.latin ?? ''}`)) return 1;
    // Search keywords (symptom words, lay phrases) weigh like the summary: relevant, but not a name.
    if (has(stripMarkup(r.summary ?? '')) || has((parse(r.body, {}).keywords ?? []).join(' '))) return 2;
    return 3;
  };
  const nameOf = (id) => byId.get(id)?.name;
  const weight = (id) => (suits(byId.get(id), species) ? 1 : 0);
  // Within a tier the more relevant entry leads (the main disease, not whichever has the lowest order).
  const score = new Map(index.search(text, { limit: 1000, weight }).map((h) => [h.id, h.score]));
  const rel = (r) => score.get(r.id) ?? 0;
  const ranked = rows.map((r) => ({ r, k: rank(r) })).sort((x, y) => x.k - y.k || rel(y.r) - rel(x.r) || x.r.ord - y.r.ord);
  // A sentence ("3 岁公猫一天多次蹲猫砂盆") rarely has every word in one entry: top up by relevance.
  if (rows.length < 3) {
    const have = new Set(rows.map((r) => r.id));
    for (const h of index.search(text, { limit: 12, weight })) if (!have.has(h.id)) ranked.push({ r: byId.get(h.id), k: 4 });
  }
  // Groups follow their best match (a name hit beats body hits elsewhere); ties keep TYPES order.
  const best = (type) => Math.min(...ranked.filter(({ r }) => r.type === type).map(({ k }) => k), 9);
  const groups = [...TYPES].sort((a, b) => best(a) - best(b)).map((type) => ({
    type,
    items: ranked.filter(({ r }) => r.type === type).slice(0, PER_GROUP).map(({ r, k }) => {
      const e = fullEntry(r);
      return { id: e.id, type: e.type, name: e.name, sub: e.en ?? e.latin ?? '', snippet: snippet(e, ts, nameOf), only: e.only, sex: e.sex, ...(k === -1 ? { exact: true } : {}) };
    }),
  })).filter((g) => g.items.length);
  return json({ q, groups });
}

const decode = (s) => { try { return decodeURIComponent(s); } catch { return null; } };

export async function handleApi(url, db) {
  const parts = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean).map(decode);
  if (parts.includes(null)) return notFound();
  switch (parts[0]) {
    case 'meta': return json(await meta(db));
    case 'index': return json(await index(db));
    case 'entry': return parts[1] ? entry(db, parts[1]) : notFound();
    case 'list': return list(db, parts[1]);
    case 'sources': return sources(db);
    case 'epi': return epi(db);
    case 'reference': return reference(db);
    case 'search': return search(db, url.searchParams.get('q') ?? '');
    default: return notFound();
  }
}
