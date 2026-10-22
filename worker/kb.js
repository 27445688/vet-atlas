// The knowledge base as the Worker holds it: D1 rows, and an in-memory search index built once per
// publish. Used by the read-only API (api.js), the page metadata (pages.js) and 病例助手's retrieval
// (ai/retrieve.js). `db` only needs D1's prepare().bind().all()/first(), so the same code runs against
// Cloudflare D1 and the Node SQLite test helper.
import { normalize } from '../src/kb/normalize.js';
import { stripMarkup } from '../src/kb/text.js';
import { texts } from '../src/kb/fields.js';
import { makeIndex } from '../src/kb/rank.js';
import { expandQuery } from '../src/kb/synonyms.js';

export const all = async (db, q, ...args) => (await db.prepare(q).bind(...args).all()).results;
export const first = (db, q, ...args) => db.prepare(q).bind(...args).first();
// A JSON column: the fallback when it is empty or unreadable.
export const parseJSON = (v, fallback = null) => { if (v == null) return fallback; try { return JSON.parse(v); } catch { return fallback; } };

export const ENTRY_COLS = 'id, type, name, en, latin, system, species, only_sp, sex, kind, urgency, ord, aliases, summary, body, review_status, reviewed_by, reviewed_at, updated_at, changed_after_review';

export const indexEntry = (r) => ({
  id: r.id, type: r.type, name: r.name, en: r.en, latin: r.latin, system: r.system, species: parseJSON(r.species, []),
  only: r.only_sp, sex: r.sex, kind: r.kind, urgency: r.urgency, order: r.ord, review: { status: r.review_status },
});
export const fullEntry = (r) => ({
  ...indexEntry(r), aliases: parseJSON(r.aliases, []), summary: r.summary, ...parseJSON(r.body, {}),
  review: { status: r.review_status, by: r.reviewed_by, date: r.reviewed_at },
  updated: r.updated_at, changedAfterReview: !!r.changed_after_review,
});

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
  const names = rows.map((r) => ({ id: r.id, names: [r.name, r.en, ...parseJSON(r.aliases, [])].map(nameMatcher).filter(Boolean) }));
  const index = {
    search(q, { limit = 20, weight = () => 1 } = {}) {
      const qq = expandQuery(q), query = { nq: normalize(q), words: latinWords(q) };
      const score = new Map(body.search(qq, { limit: 500, weight }).map((h) => [h.id, h.score]));
      const top = Math.max(1, ...score.values());
      for (const n of names) if (n.names.some((m) => m(query))) score.set(n.id, (score.get(n.id) ?? 0) + NAME_BONUS * top * weight(n.id));
      return [...score].filter(([, s]) => s > 0).map(([id, s]) => ({ id, score: s })).sort((a, b) => b.score - a.score).slice(0, limit);
    },
  };
  return { rows: byId, index, nameOf };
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
