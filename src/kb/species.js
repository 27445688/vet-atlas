// Which species a piece of text is about. Shared by site search (worker/api.js), the disease list
// filter, 病例助手's retrieval and links, and the "does this read like a case" check.
import { normalize } from './normalize.js';
import { SPECIES_LABEL } from './labels.js';

const CHAR = { 犬: 'dog', 狗: 'dog', 猫: 'cat' };
const MENTION = { dog: /[犬狗]/, cat: /猫/ };

// The species the text mentions, e.g. ['cat'] for “3 岁公猫尿少”.
export const speciesIn = (text) => Object.keys(MENTION).filter((sp) => MENTION[sp].test(String(text ?? '')));
// The one species the text is about, or null when it names none or both.
export const onlySpecies = (text) => { const s = speciesIn(text); return s.length === 1 ? s[0] : null; };

// 犬/狗/猫 in a search pick a species instead of matching as text: "犬 呕吐" must find 急性呕吐与腹泻,
// whose text never says 犬. A species character that starts a longer word (猫腹泻, 猫哮喘) is split
// off; two-character names (猫瘟, 犬瘟) stay whole. A query of species words alone matches the word.
export function splitSpecies(q) {
  const species = new Set();
  const words = String(q ?? '').split(/\s+/).map((w) => {
    let n = normalize(w), s = w.normalize('NFKC');
    if (n && [...n].every((ch) => CHAR[ch])) { for (const ch of n) species.add(CHAR[ch]); return ''; }
    while (n.length >= 3 && CHAR[n[0]]) { species.add(CHAR[n[0]]); s = s.replace(n[0], ''); n = n.slice(1); }
    return s;
  }).filter((w) => normalize(w));
  const text = words.length ? words.join(' ') : [...species].map((sp) => SPECIES_LABEL[sp]).join(' ');
  return { text, species: [...species] };
}

// An entry suits a species filter when it lists one of them; entries without species suit all.
export const suits = (entrySpecies, species) => !species.length || !entrySpecies?.length || entrySpecies.some((s) => species.includes(s));
