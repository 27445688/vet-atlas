// One-time migration: legacy src/data/*.js → content/*.yaml (text copied verbatim).
// Verified by tests/migration.test.mjs; both are removed once the site reads from D1.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Document, isMap, isSeq, isScalar, visit } from 'yaml';
import { STRUCTURES } from '../src/data/structures.js';
import { DISEASES } from '../src/data/diseases.js';
import { SOURCES, TIERS } from '../src/data/sources.js';
import { SYSTEMS } from '../src/data/systems.js';
import * as R from '../src/data/reference.js';
import * as E from '../src/data/epi.js';
import { DX_FIGURES } from '../src/images.js';

const OUT = 'content';
const REVIEW = { status: 'pending', by: null, date: null };
const drop = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

// Short scalar lists (ids, species, table rows) and small maps read better inline; prose lists stay one item per line.
const PROSE = new Set(['clinical', 'signs', 'dx', 'tx', 'tips', 'items', 'conditionalCore', 'notes', 'steps']);
function toYaml(obj) {
  const doc = new Document(obj);
  visit(doc, {
    Seq(_, node, path) {
      const parent = path[path.length - 1];
      if (parent && isScalar(parent.key) && PROSE.has(parent.key.value)) return; // one sentence per line
      const scalars = node.items.every((i) => isScalar(i));
      if (scalars && node.items.map((i) => String(i.value)).join(', ').length <= 100) node.flow = true;
    },
    Map(key, node, path) {
      const parent = path[path.length - 1];
      const name = parent && isScalar(parent.key) ? parent.key.value : null;
      if (['review', 'figure'].includes(name) || (isSeq(parent) && node.items.length <= 4 && node.items.every((p) => isScalar(p.value)))) node.flow = true;
    },
  });
  return doc.toString({ lineWidth: 0 });
}
const put = async (file, obj) => {
  await mkdir(path.dirname(path.join(OUT, file)), { recursive: true });
  await writeFile(path.join(OUT, file), toYaml(obj));
};

await rm(OUT, { recursive: true, force: true });

await put('systems.yaml', { systems: SYSTEMS.map((s, i) => ({ ...s, order: (i + 1) * 10 })) });
await put('sources.yaml', { tiers: TIERS, sources: Object.entries(SOURCES).map(([id, s]) => ({ id, ...s })) });

for (const [i, [id, s]] of Object.entries(STRUCTURES).entries()) {
  await put(`structures/${id}.yaml`, drop({
    id, name: s.name, latin: s.latin, en: s.en, system: s.sys, only: s.only, sex: s.sex, order: (i + 1) * 10,
    summary: s.summary, dog: s.dog, cat: s.cat, clinical: s.clinical, diseases: s.diseases, sources: s.sources, review: REVIEW,
  }));
}

for (const [i, d] of DISEASES.entries()) {
  const fig = DX_FIGURES[i];
  await put(`diseases/${d.id}.yaml`, drop({
    id: d.id, name: d.name, en: d.en, system: d.sys, species: d.species, urgency: d.urgency, order: (i + 1) * 10,
    structures: d.structures,
    figure: drop({ structures: fig.ids, species: fig.sp !== d.species[0] ? fig.sp : undefined }),
    epi: d.epi, summary: d.summary, risk: d.risk, signs: d.signs, dx: d.dx, tx: d.tx, prognosis: d.prognosis, tips: d.tips, diff: d.diff,
    sources: d.sources, review: REVIEW,
  }));
}

// 临床速查：标题、说明和来源原本写在 src/views/reference.js 里，这里一并迁出。
const BLOCKS = [
  { id: 'vitals', name: '生命体征与常用参考值', short: '生命体征', latin: 'Signa vitalia', note: '来源：MSD Veterinary Manual；血压分级：ACVIM 2018 高血压共识；IRIS。', sources: ['msd', 'acvim_htn', 'iris'], data: { vitals: R.VITALS, table: R.VITAL_TABLE } },
  { id: 'vaccines', name: '疫苗程序（WSAVA 2024）', short: '疫苗程序', latin: 'Vaccinatio', note: '已逐条对照 WSAVA 2024 指南官方中文版核对。具体产品请遵循说明书和当地法规（如狂犬病强制免疫）。', sources: ['wsava_vacc'], data: R.VACCINES },
  { id: 'bcs', name: '体况评分（9 分制）', short: '体况与肌肉评分', latin: 'Habitus corporis', note: 'WSAVA 全球营养委员会推荐；以 4–5 分为理想，每高于 5 分 1 分约对应超重 10%。', footnote: '体况评分与肌肉评分要分开评估：肥胖动物也可能同时有肌肉流失（如慢性病、老年）。触诊部位见 3D 模型：[[masticatory|颞肌]]、[[epaxial|轴上肌]]。', sources: ['wsava_nutrition', 'laflamme'], data: { bcs: R.BCS, mcs: R.MCS } },
  { id: 'pain', name: '疼痛评估', short: '疼痛评估', latin: 'Dolor', note: 'WSAVA 2022 疼痛指南推荐使用经过验证的量表，并在给予镇痛后复评。', sources: ['wsava_pain', 'cmps', 'fgs'], data: { scales: R.PAIN } },
  { id: 'dehydration', name: '脱水程度估计', short: '脱水评估', latin: 'Dehydratio', note: '体检估计不够精确，要结合体重变化、红细胞压积/总蛋白和尿比重综合判断。', footnote: '补液量估算：体重（kg）× 脱水百分比 = 需补充的缺失量（升）；再加上维持量和持续丢失量。', sources: ['dibartola'], data: { levels: R.DEHYDRATION } },
  { id: 'toxins', name: '常见中毒物质', short: '常见中毒', latin: 'Toxica', note: '怀疑中毒时尽快就诊并带上包装。是否催吐由兽医判断：腐蚀性物质、已出现神经症状或意识不清时禁止催吐；猫的催吐药物与犬不同。', sources: ['aspca', 'msd'], data: { toxins: R.TOXINS } },
  { id: 'access', name: '采血、给药与穿刺部位', short: '采血与注射部位', latin: 'Accessus vasorum', note: '点击可在 3D 模型中定位对应结构。', sources: [], data: { venipuncture: R.VENIPUNCTURE, injection: R.INJECTION_SITES } },
  { id: 'flags', name: '急诊红旗征', short: '急诊红旗征', latin: 'Signa periculi', note: '电话咨询或分诊时遇到以下情况，应建议立即就诊。', sources: [], data: { flags: R.RED_FLAGS } },
  { id: 'cpr', name: '心肺复苏（CPR）要点', short: '心肺复苏要点', latin: 'Resuscitatio', note: '依据 RECOVER 指南整理的基本生命支持要点；药物和除颤请使用医院的 CPR 剂量卡。', sources: ['recover'], data: { steps: R.CPR } },
  { id: 'iris', name: 'IRIS 慢性肾病分期', short: 'IRIS 肾病分期', latin: 'Morbus renalis chronicus', sources: ['iris'], data: R.IRIS },
];
for (const [i, b] of BLOCKS.entries()) {
  const { data, ...meta } = b;
  await put(`reference/${b.id}.yaml`, drop({ ...meta, order: (i + 1) * 10, review: REVIEW, data }));
}

const ds = (id, meta, species, precise, grouped) => drop({
  id, source: meta.source, species, year: meta.year, n: meta.n, clinics: meta.clinics ?? undefined, withDisorder: meta.withDisorder, precise, grouped,
});
await put('epi/vetcompass-dog-2016.yaml', ds('vetcompass-dog-2016', E.DOG_META, 'dog', E.DOG_PRECISE, E.DOG_GROUPED));
await put('epi/vetcompass-cat-2019.yaml', ds('vetcompass-cat-2019', E.CAT_META, 'cat', E.CAT_PRECISE, E.CAT_GROUPED));
await put('epi/compare.yaml', { rows: E.COMPARE });
await mkdir(path.join(OUT, 'topics'), { recursive: true });
await writeFile(path.join(OUT, 'topics/.gitkeep'), '');

console.log('migrated:', Object.keys(STRUCTURES).length, 'structures,', DISEASES.length, 'diseases,', BLOCKS.length, 'reference blocks');
