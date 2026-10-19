// Search normalization, shared by the data build (search_text) and the API/site (query terms):
// full-width → half-width, lower case, no whitespace, punctuation or control characters (the field
// separator \u0001 must never become a search term that matches every entry).
export const normalize = (s) => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s\p{Cc}]+/gu, '');

const MAX_TERMS = 5, MAX_TERM_LEN = 32;

// A query is a list of words that must all match.
export function terms(q) {
  const out = [];
  for (const w of String(q ?? '').split(/\s+/)) {
    const t = normalize(w).slice(0, MAX_TERM_LEN);
    if (t && !out.includes(t)) out.push(t);
  }
  return out.slice(0, MAX_TERMS);
}
