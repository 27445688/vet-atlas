// The disease list's filter box, shared by the website's 疾病库 and the iOS app: site search's own
// rules. Each card carries the entry's normalized search text (built from the same fields as
// /api/search), and 犬/狗/猫 in the box pick a species instead of matching text.
import { normalize, terms } from './normalize.js';
import { stripMarkup } from './text.js';
import { splitSpecies, suits } from './species.js';

// A list saved by a browser before cards carried their search text (an older publish) is searched by
// the card's own fields.
const older = new WeakMap();
const searchText = (d) => {
  if (typeof d.search === 'string') return d.search;
  if (!older.has(d)) older.set(d, [d.name, d.en, ...(d.aliases ?? []), ...(d.keywords ?? []), d.summary, ...(d.signs ?? [])].map((t) => normalize(stripMarkup(t ?? ''))).join('\u0001'));
  return older.get(d);
};

export function filterDiseases(list, { q = '', sp = 'all', sys = 'all', u = 'all' } = {}) {
  const { text, species } = splitSpecies(q), ts = terms(text);
  return list.filter((d) => (sp === 'all' || d.species.includes(sp))
    && (sys === 'all' || d.system === sys)
    && (u === 'all' || d.urgency === u)
    && suits(d.species, species)
    && ts.every((t) => searchText(d).includes(t)));
}
