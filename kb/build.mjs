// Content → database rows → one SQL file that rebuilds the D1 database from scratch.
import { parseMarkers, stripMarkup } from '../src/kb/text.js';
import { normalize } from '../src/kb/normalize.js';
import { texts } from '../src/kb/fields.js';

const TABLES = ['entries', 'links', 'systems', 'tiers', 'sources', 'citations', 'epi_datasets', 'epi_rows', 'epi_compare', 'epi_studies', 'epi_global', 'meta'];
const INDEX_KEYS = ['id', 'name', 'en', 'latin', 'system', 'species', 'only', 'sex', 'kind', 'urgency', 'order', 'aliases', 'summary', 'review'];
const SEP = '\u0001'; // keeps a query from matching across two fields (normalize() leaves control chars alone)

const json = (v) => (v === undefined ? null : JSON.stringify(v));
const omit = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));

export function buildRows(c, { dates = new Map(), reviewChanged = new Set(), version, builtAt }) {
  const today = builtAt.slice(0, 10);
  const structById = new Map(c.structures.map((s) => [s.id, s]));
  const nameOf = (id) => structById.get(id)?.name ?? c.diseases.find((d) => d.id === id)?.name ?? c.topics.find((t) => t.id === id)?.name;
  const plain = (t) => stripMarkup(t, nameOf);
  const rows = Object.fromEntries(TABLES.map((t) => [t, []]));

  const searchText = (parts) => parts.flat().filter((p) => typeof p === 'string' && p).map((p) => normalize(plain(p))).join(SEP);
  const resolveFigure = (d) => {
    const figs = d.figure.structures.map((id) => structById.get(id));
    return {
      structures: d.figure.structures,
      species: d.figure.species ?? figs.find((s) => s?.only)?.only ?? d.species[0],
      sex: figs.find((s) => s?.sex)?.sex ?? 'male',
    };
  };

  const add = (type, e, extra) => {
    const updated = dates.get(e._file) ?? today;
    const rv = e.review ?? { status: 'pending' };
    rows.entries.push({
      id: e.id, type, name: e.name, en: e.en ?? null, latin: e.latin ?? null, system: e.system ?? null,
      species: json(e.species ?? (e.only ? [e.only] : type === 'structure' ? ['dog', 'cat'] : undefined)),
      only_sp: e.only ?? null, sex: e.sex ?? null, kind: e.kind ?? null, urgency: e.urgency ?? null, ord: e.order,
      aliases: json(e.aliases ?? []), summary: e.summary ?? null,
      body: JSON.stringify({ ...omit(e, INDEX_KEYS), ...extra.body }),
      // keywords: symptom words and lay phrases people search with — searchable, but not names.
      search_text: searchText([e.name, e.en, e.latin, e.aliases ?? [], e.keywords ?? [], ...extra.search]),
      review_status: rv.status, reviewed_by: rv.by ?? null, reviewed_at: rv.date ?? null,
      updated_at: updated, changed_after_review: rv.status === 'reviewed' && reviewChanged.has(e._file) ? 1 : 0,
    });
    // Citation numbering: inline citations in reading order, then entry-level sources not cited inline.
    const order = [];
    for (const { text } of texts(type, e)) for (const ci of parseMarkers(text).cites) if (!order.some((o) => o.id === ci.id)) order.push({ id: ci.id, inline: 1 });
    for (const s of e.sources ?? []) if (!order.some((o) => o.id === s)) order.push({ id: s, inline: 0 });
    order.forEach((o, i) => rows.citations.push({ entry_id: e.id, source_id: o.id, pos: i + 1, inline: o.inline }));
  };

  // Structure–disease links may be declared on either side; both entries list the union.
  const sdPairs = [];
  for (const s of c.structures) for (const d of s.diseases ?? []) sdPairs.push([s.id, d]);
  for (const d of c.diseases) for (const s of d.structures) sdPairs.push([s, d.id]);
  const union = (own, extra) => [...new Set([...(own ?? []), ...extra])];
  const diseasesOf = (sid) => c.diseases.filter((d) => sdPairs.some(([s, x]) => s === sid && x === d.id)).map((d) => d.id);
  const structuresOf = (did) => sdPairs.filter(([, x]) => x === did).map(([s]) => s);

  for (const s of c.structures) add('structure', s, { body: { diseases: union(s.diseases, diseasesOf(s.id)) }, search: [s.summary, s.dog, s.cat, s.clinical] });
  for (const d of c.diseases) add('disease', d, { body: { figure: resolveFigure(d), structures: union(d.structures, structuresOf(d.id)) }, search: [d.summary, d.signs, d.risk, d.dx] });
  for (const t of c.topics) add('topic', t, { body: {}, search: [t.scenario, t.summary, ...t.sections.flatMap((s) => [s.heading, s.text, s.items ?? []])] });
  for (const b of c.reference) add('reference', b, { body: {}, search: [b.short, b.note, b.footnote, texts('reference', b).map((x) => x.text)] });

  const sd = new Set(sdPairs.map(([s, d]) => `${s}\n${d}`));
  for (const k of [...sd].sort()) { const [a, b] = k.split('\n'); rows.links.push({ a, b, kind: 'sd' }); }
  for (const t of c.topics) for (const b of t.related) rows.links.push({ a: t.id, b, kind: 'rel' });

  c.systems.forEach((s) => rows.systems.push({ id: s.id, name: s.name, en: s.en, latin: s.latin, color: s.color, descr: s.desc, ord: s.order }));
  for (const [tier, t] of Object.entries(c.tiers)) rows.tiers.push({ tier, name: t.name, descr: t.desc });
  // Sources shown on the data page count once more ("cited by the data page").
  const g = c.epi.global ?? { notes: [], ranks: {}, kpis: [] };
  const prose = [...(c.epi.studies ?? []).map((s) => s.note), ...g.notes, ...(g.kpis ?? []).map((k) => k.sub), ...c.epi.datasets.map((d) => d.sampleNote), c.epi.compareNote];
  const onDataPage = new Set([
    ...c.epi.datasets.map((d) => d.source), ...(c.epi.studies ?? []).flatMap((s) => [s.source, ...(s.kind === 'single' ? (s.rows ?? []).map((r) => r[6]).filter(Boolean) : [])]),
    ...Object.values(g.ranks).flatMap((m) => m.cols.map((col) => col.source)),
    ...prose.flatMap((t) => (t ? parseMarkers(t).cites.map((ci) => ci.id) : [])),
  ]);
  const citedBy = (id) => new Set(rows.citations.filter((r) => r.source_id === id).map((r) => r.entry_id)).size + (onDataPage.has(id) ? 1 : 0);
  c.sources.forEach((s, i) => rows.sources.push({
    id: s.id, tier: s.tier, title: s.title, who: s.who, year: s.year, journal: s.journal ?? null, doi: s.doi ?? null,
    url: s.url ?? null, note: s.note ?? null, verified: s.verified ? 1 : 0, ord: i, cited_by: citedBy(s.id),
  }));

  for (const d of c.epi.datasets) {
    rows.epi_datasets.push({ id: d.id, source_id: d.source, species: d.species, year: d.year, n: d.n, clinics: d.clinics ?? null, with_disorder: d.withDisorder, sample_note: d.sampleNote ?? null });
    d.precise.forEach((r, i) => rows.epi_rows.push({ dataset_id: d.id, kind: 'precise', rank: i + 1, name: r[0], en: r[1], pct: r[2], lo: r[3], hi: r[4], disease_id: r[5] ?? null }));
    d.grouped.forEach((r, i) => rows.epi_rows.push({ dataset_id: d.id, kind: 'grouped', rank: i + 1, name: r[0], en: r[1], pct: r[2], lo: null, hi: null, disease_id: null }));
  }
  c.epi.compare.forEach((r, i) => rows.epi_compare.push({ ord: i, name: r[0], dog_pct: r[1], cat_pct: r[2] }));
  (c.epi.studies ?? []).forEach((st, i) => rows.epi_studies.push({ id: st.id, ord: i, body: JSON.stringify(omit(st, ['id', 'order'])) }));
  rows.epi_global.push(
    { key: 'ranks', body: JSON.stringify(g.ranks) }, { key: 'notes', body: JSON.stringify(g.notes) },
    { key: 'kpis', body: JSON.stringify(g.kpis ?? []) }, { key: 'compareNote', body: JSON.stringify(c.epi.compareNote ?? null) },
  );

  const count = (type) => rows.entries.filter((e) => e.type === type).length;
  const meta = {
    version, builtAt,
    counts: JSON.stringify({ structure: count('structure'), disease: count('disease'), topic: count('topic'), reference: count('reference'), source: c.sources.length }),
    review: JSON.stringify({
      reviewed: rows.entries.filter((e) => e.review_status === 'reviewed').length,
      pending: rows.entries.filter((e) => e.review_status !== 'reviewed').length,
      changedAfterReview: rows.entries.filter((e) => e.changed_after_review).length,
    }),
  };
  for (const [key, value] of Object.entries(meta)) rows.meta.push({ key, value });
  return rows;
}

const lit = (v) => {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') { if (!Number.isFinite(v)) throw new Error(`non-finite number ${v}`); return String(v); }
  if (typeof v === 'boolean') return v ? '1' : '0';
  return `'${String(v).replace(/'/g, "''")}'`;
};

// No BEGIN/COMMIT: D1 file imports reject explicit transactions.
export function toSQL(rows, schemaSql) {
  const out = TABLES.map((t) => `DROP TABLE IF EXISTS ${t};`);
  out.push(schemaSql.trim());
  for (const t of TABLES) for (const r of rows[t]) {
    const cols = Object.keys(r);
    out.push(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map((k) => lit(r[k])).join(', ')});`);
  }
  return out.join('\n') + '\n';
}
