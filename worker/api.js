// Read-only knowledge-base API over D1 (routes in handleApi at the end). Rows and the in-memory search
// index come from kb.js.
import { normalize, terms } from '../src/kb/normalize.js';
import { stripMarkup } from '../src/kb/text.js';
import { texts } from '../src/kb/fields.js';
import { splitSpecies, suits } from '../src/kb/species.js';
import { json } from './http.js';
import { all, first, parseJSON, ENTRY_COLS, indexEntry, fullEntry, entryIndex } from './kb.js';

const notFound = () => json({ error: 'not_found' }, 404);
const TYPES = ['disease', 'structure', 'topic', 'reference'];

const source = (s) => ({
  id: s.id, tier: s.tier, title: s.title, who: s.who, year: s.year, journal: s.journal, doi: s.doi, url: s.url, note: s.note, verified: !!s.verified,
});

// Card fields per list type (the full entry is fetched on the detail page). Disease cards carry the
// entry's normalized search text, so the disease list filters with exactly the words site search uses.
const CARD = {
  disease: (e, r) => ({ id: e.id, name: e.name, en: e.en, summary: e.summary, species: e.species, system: e.system, urgency: e.urgency, epi: e.epi ?? [], figure: e.figure, search: r.search_text, review: e.review, updated: e.updated }),
  topic: (e) => ({ id: e.id, name: e.name, en: e.en, kind: e.kind, scenario: e.scenario, species: e.species, summary: e.summary, review: e.review, updated: e.updated }),
  structure: (e) => ({ id: e.id, name: e.name, en: e.en, latin: e.latin, system: e.system, summary: e.summary, only: e.only, sex: e.sex }),
};

async function meta(db) {
  const m = Object.fromEntries((await all(db, 'SELECT key, value FROM meta')).map((r) => [r.key, r.value]));
  return { version: m.version, builtAt: m.builtAt, counts: parseJSON(m.counts, {}), review: parseJSON(m.review, {}) };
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
  const rows = await all(db, `SELECT ${ENTRY_COLS}, search_text FROM entries WHERE type = ? ORDER BY ord`, type);
  return json({ items: rows.map((r) => CARD[type](fullEntry(r), r)) });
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
  const g = Object.fromEntries(global.map((r) => [r.key, parseJSON(r.body)]));
  const out = {
    compare: compare.map((r) => [r.name, r.dog_pct, r.cat_pct]), compareNote: g.compareNote ?? null,
    studies: studies.map((r) => ({ id: r.id, ...parseJSON(r.body, {}) })), ranks: g.ranks ?? {}, notes: g.notes ?? [], kpis: g.kpis ?? [],
  };
  for (const d of sets) {
    const mine = rows.filter((r) => r.dataset_id === d.id);
    out[d.species] = {
      meta: { n: d.n, clinics: d.clinics, year: d.year, withDisorder: d.with_disorder, source: d.source_id, sampleNote: d.sample_note },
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

const PER_GROUP = 20;
const rowSuits = (row, species) => suits(parseJSON(row?.species, []), species);

async function search(db, q) {
  const { text, species } = splitSpecies(q);
  const ts = terms(text);
  if (!ts.length) return json({ q, groups: [] });
  // Every word must appear in the entry's search text; matched in memory, so a search reads no rows
  // from D1 (the index is already loaded) and long Chinese words need no LIKE pattern.
  const { index, rows: byId, nameOf } = await entryIndex(db);
  const rows = [...byId.values()].filter((r) => rowSuits(r, species) && ts.every((t) => r.search_text?.includes(t)));
  const nq = normalize(q);
  const rank = (r) => {
    const has = (s) => ts.every((t) => normalize(s).includes(t));
    // The entry whose name or alias *is* the query ("心脏", "猫哮喘") leads, ahead of every partial hit.
    if ([r.name, r.en, ...parseJSON(r.aliases, [])].some((n) => normalize(n) === nq)) return -1;
    if (has(r.name) || has(parseJSON(r.aliases, []).join(' '))) return 0;
    if (has(`${r.en ?? ''} ${r.latin ?? ''}`)) return 1;
    // Search keywords (symptom words, lay phrases) weigh like the summary: relevant, but not a name.
    if (has(stripMarkup(r.summary ?? '')) || has((parseJSON(r.body, {}).keywords ?? []).join(' '))) return 2;
    return 3;
  };
  const weight = (id) => (rowSuits(byId.get(id), species) ? 1 : 0);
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
