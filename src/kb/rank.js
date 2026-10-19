// Relevance ranking for free-text queries ("3 岁公猫一天多次蹲猫砂盆，尿很少"), where requiring every
// word to match finds nothing. BM25 over Chinese character bigrams and Latin/digit words: no word
// segmentation or vector store needed for a knowledge base of a few thousand entries.
const HAN = /\p{Script=Han}/u, WORD = /[a-z0-9]/;
const K1 = 1.2, B = 0.75;

// text: already normalize()d (lower case, NFKC). Anything that is neither Han nor [a-z0-9] —
// including the \u0001 field separator — ends a run.
export function tokens(text) {
  const out = [];
  let run = '', kind = null;
  const flush = () => {
    if (kind === 'han') { if (run.length === 1) out.push(run); else for (let i = 0; i < run.length - 1; i++) out.push(run.slice(i, i + 2)); }
    else if (kind === 'word') out.push(run);
    run = ''; kind = null;
  };
  for (const ch of String(text ?? '')) {
    const k = HAN.test(ch) ? 'han' : WORD.test(ch) ? 'word' : null;
    if (k !== kind) flush();
    if (k) { run += ch; kind = k; }
  }
  flush();
  return out;
}

// Query text keeps its word and punctuation boundaries, so no bigram spans "猫砂盆，尿很少".
// Single characters are dropped: documents are indexed as bigrams, so a lone 狗 or 猫 only matches
// the rare spot where it stands alone, earns a high IDF and outweighs the real symptoms (species
// is weighed separately by the callers).
const queryTokens = (q) => [...new Set(tokens(String(q ?? '').normalize('NFKC').toLowerCase()))].filter((t) => [...t].length > 1);

export function makeIndex(docs) {
  const tf = docs.map((d) => {
    const m = new Map();
    for (const t of tokens(d.text)) m.set(t, (m.get(t) ?? 0) + 1);
    return m;
  });
  const len = tf.map((m) => [...m.values()].reduce((a, b) => a + b, 0));
  const avg = len.reduce((a, b) => a + b, 0) / Math.max(docs.length, 1) || 1;
  const df = new Map();
  for (const m of tf) for (const t of m.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const idf = (t) => Math.log(1 + (docs.length - (df.get(t) ?? 0) + 0.5) / ((df.get(t) ?? 0) + 0.5));

  return {
    search(query, { limit = 20, weight = () => 1 } = {}) {
      const qs = queryTokens(query).filter((t) => df.has(t));
      if (!qs.length) return [];
      const scored = docs.map((d, i) => {
        let s = 0;
        for (const t of qs) {
          const f = tf[i].get(t);
          if (f) s += idf(t) * ((f * (K1 + 1)) / (f + K1 * (1 - B + (B * len[i]) / avg)));
        }
        return { id: d.id, score: s * weight(d.id) };
      });
      return scored.filter((r) => r.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
    },
  };
}
