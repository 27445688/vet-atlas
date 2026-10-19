// Every image on the site is rendered from the site's own 3D models by tools/render.html.
// FIG / DX_FIGURES are the legacy figure table, kept only for tools/render.js and the migration test (removed in plan Task 11).
import { DISEASES } from './data/diseases.js';
import { STRUCTURES } from './data/structures.js';

// Which structures illustrate each disease (first id = the one linked in captions). Species defaults to the disease's first species.
const FIG = {
  periodontal: ['teeth', 'mandible'], otitisExterna: ['earCanal', 'tympanicBulla'], obesity: ['abdominalWall', 'epaxial'], analSac: ['analSacs'],
  fleaAllergy: ['caudal', 'sacrum'], atopicDermatitis: ['skin', 'earCanal', 'manus'], acuteGE: ['stomach', 'smallIntestine', 'colon'],
  osteoarthritis: ['femur', 'pelvis', 'tibiaFibula'], ckd: ['kidneys', 'renalVessels'], hyperthyroidism: ['thyroid'], diabetes: ['pancreas'],
  hcm: ['heart', 'coronary'], mmvd: ['heart', 'pulmonaryVeins'], parvo: ['smallIntestine'], distemper: ['lungs', 'cerebrum'],
  panleukopenia: ['smallIntestine'], furtd: ['nasalCavity', 'eye'], fic: ['bladder', 'urethra'], uo: ['urethra', 'bladder', 'penis'],
  urolithiasis: ['bladder', 'ureters', 'kidneys'], gdv: ['stomach', 'spleen'], pyometra: ['uterus', 'ovaries'], ivdd: ['spinalCord', 'thoracic', 'lumbar'],
  ccl: ['tibiaFibula', 'femur', 'patella'], mpl: ['patella', 'femur'], hipDysplasia: ['pelvis', 'femur'], mammaryTumor: ['mammary'],
  pancreatitis: ['pancreas'], hepaticLipidosis: ['liver', 'gallbladder'], gifb: ['smallIntestine', 'stomach'], boas: ['softPalate', 'nasalCavity', 'larynx'],
  trachealCollapse: ['trachea', 'larynx'], lymphoma: ['lymphNodes', 'deepLymphNodes', 'spleen'], hsa: ['spleen'], hypothyroidism: ['thyroid'],
  cushings: ['adrenals', 'pituitary'], addisons: ['adrenals'], fip: ['deepLymphNodes', 'kidneys'], epilepsy: ['cerebrum', 'cerebellum', 'brainstem'], cornealUlcer: ['eye'],
};
const SPECIES_OVERRIDE = { diabetes: 'cat', gifb: 'cat' };

// Reproductive plates: dog shown female, cat shown male, so both sexes appear across the atlas.
export const PLATE_SEX = { dog: 'female', cat: 'male' };

// Disease figure for a list/entry item from the API (figure is resolved at build time).
export const figureOf = (d) => ({ s: d.figure.structures[0], ids: d.figure.structures, sp: d.figure.species, sex: d.figure.sex });

export function dxFigure(d) {
  const ids = FIG[d.id] || [d.structures[0]];
  const st = ids.map((i) => STRUCTURES[i]);
  const sp = st.find((x) => x?.only)?.only || SPECIES_OVERRIDE[d.id] || d.species[0];
  const sex = st.find((x) => x?.sex)?.sex || 'male';
  return { s: ids[0], ids, sp, sex };
}
export const DX_FIGURES = DISEASES.map((d) => ({ id: d.id, ...dxFigure(d) }));

export const plateSrc = (sp, sys) => `/img/plates/${sp}-${sys}.webp`;
export const dxSrc = (id) => `/img/dx/${id}.webp`;
export const posterSrc = (sp) => `/img/poster-${sp}.webp`;
