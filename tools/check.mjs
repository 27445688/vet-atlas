// Knowledge-base integrity check: required fields, cross-links (structure <-> disease <-> source)
// and 1:1 coverage between knowledge entries and the procedural 3D models. Run: npm run check
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import('file://' + root + '/src/' + p);
const { STRUCTURES } = await imp('data/structures.js');
const { DISEASES, DISEASE_BY_ID } = await imp('data/diseases.js');
const { SOURCES } = await imp('data/sources.js');
const { SYSTEM_BY_ID } = await imp('data/systems.js');
const { buildAnimal } = await imp('three/animal.js');
const errs = [];
for (const [id, s] of Object.entries(STRUCTURES)) {
  for (const k of ['name','latin','en','sys','summary','dog','cat','clinical','diseases','sources']) if (s[k] == null) errs.push(`struct ${id} missing ${k}`);
  if (!SYSTEM_BY_ID[s.sys]) errs.push(`struct ${id} bad sys ${s.sys}`);
  for (const d of s.diseases || []) if (!DISEASE_BY_ID[d]) errs.push(`struct ${id} -> missing disease ${d}`);
  for (const r of s.sources || []) if (!SOURCES[r]) errs.push(`struct ${id} -> missing source ${r}`);
}
for (const d of DISEASES) {
  for (const k of ['name','en','species','sys','urgency','structures','summary','risk','signs','dx','tx','prognosis','tips','sources']) if (d[k] == null) errs.push(`disease ${d.id} missing ${k}`);
  for (const s of d.structures) if (!STRUCTURES[s]) errs.push(`disease ${d.id} -> missing struct ${s}`);
  for (const r of d.sources) if (!SOURCES[r]) errs.push(`disease ${d.id} -> missing source ${r}`);
}
const ids3d = new Set();
for (const sp of ['dog','cat']) for (const sex of ['male','female']) {
  const parts = buildAnimal(sp, sex);
  for (const p of parts) { ids3d.add(p.id); if (!STRUCTURES[p.id]) errs.push(`3D ${sp}/${sex} id ${p.id} has no knowledge entry`); else if (STRUCTURES[p.id].sys !== p.sys) errs.push(`3D ${p.id} sys ${p.sys} != knowledge ${STRUCTURES[p.id].sys}`);
    const pos = p.geo.attributes.position.array; for (let i=0;i<pos.length;i++) if (!Number.isFinite(pos[i])) { errs.push(`NaN in ${sp} ${p.id}`); break; } }
  console.log(sp, sex, 'parts', parts.length, 'ids', new Set(parts.map(p=>p.id)).size, 'tris', parts.reduce((a,p)=>a+(p.geo.index?p.geo.index.count/3:0),0));
}
for (const id of Object.keys(STRUCTURES)) if (!ids3d.has(id)) errs.push(`knowledge ${id} not in any 3D model`);
console.log('structures', Object.keys(STRUCTURES).length, 'diseases', DISEASES.length, 'sources', Object.keys(SOURCES).length);
console.log(errs.length ? errs.join('\n') : 'ALL OK');
if (errs.length) process.exit(1);
