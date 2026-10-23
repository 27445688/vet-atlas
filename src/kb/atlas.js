// The 3D atlas's rules, shared by the website's page and the iOS app's.
import { normalize } from './normalize.js';

// The address (/anatomy?sp=&sex=&s=&sys=) → what the atlas shows. A structure that exists in one
// species or sex only picks that model (?s=uterus → a female dog). s= that isn't a structure (a
// disease id, a typo) and an unknown system are ignored. kb: { get(id), system(id) }.
export function atlasState(params, kb) {
  let sp = params.get('sp') === 'cat' ? 'cat' : 'dog';
  let sex = params.get('sex') === 'female' ? 'female' : 'male';
  const id = params.get('s'), s = id && kb.get(id)?.type === 'structure' ? kb.get(id) : null;
  if (s?.only) sp = s.only;
  if (s?.sex) sex = s.sex;
  const sys = kb.system(params.get('sys')) ? params.get('sys') : null;
  return { sp, sex, sel: s?.id ?? null, sys };
}

// Finding a structure by name: the site search's text rules (full/half width, case, spaces and
// punctuation don't matter), over its Chinese, Latin and English names. An empty query matches all.
export const structureMatches = (s, q) => normalize([s.name, s.latin, s.en].join(' ')).includes(normalize(q));
