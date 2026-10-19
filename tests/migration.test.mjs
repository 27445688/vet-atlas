// One-time migration check: content/ must reproduce the legacy src/data modules exactly.
// Deleted together with tools/migrate.mjs once the site no longer reads src/data (plan Task 11).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadContent } from '../kb/load.mjs';
import { STRUCTURES } from '../src/data/structures.js';
import { DISEASES } from '../src/data/diseases.js';
import { SOURCES, TIERS } from '../src/data/sources.js';
import { SYSTEMS } from '../src/data/systems.js';
import * as R from '../src/data/reference.js';
import * as E from '../src/data/epi.js';
import { DX_FIGURES } from '../src/images.js';

const c = await loadContent('content');
const clean = (o) => JSON.parse(JSON.stringify(o)); // drop undefined keys

test('系统：12 个，字段与顺序一致', () => {
  assert.deepEqual(c.systems.map((s) => s.id), SYSTEMS.map((s) => s.id));
  for (const [i, s] of c.systems.entries()) for (const k of ['name', 'en', 'latin', 'color', 'desc']) assert.equal(s[k], SYSTEMS[i][k], `${s.id}.${k}`);
});

test('结构：104 条逐字段一致，顺序不变', () => {
  assert.deepEqual(c.structures.map((s) => s.id), Object.keys(STRUCTURES));
  for (const s of c.structures) {
    const o = STRUCTURES[s.id];
    for (const k of ['name', 'latin', 'en', 'summary', 'dog', 'cat', 'clinical', 'sources', 'diseases']) assert.deepEqual(s[k], o[k], `${s.id}.${k}`);
    assert.equal(s.system, o.sys, `${s.id}.system`);
    assert.equal(s.only, o.only, `${s.id}.only`);
    assert.equal(s.sex, o.sex, `${s.id}.sex`);
    assert.deepEqual(s.review, { status: 'pending', by: null, date: null });
  }
});

test('疾病：40 条逐字段一致，顺序不变，示意图配置一致', () => {
  assert.deepEqual(c.diseases.map((d) => d.id), DISEASES.map((d) => d.id));
  for (const [i, d] of c.diseases.entries()) {
    const o = DISEASES[i];
    for (const k of ['name', 'en', 'species', 'urgency', 'structures', 'summary', 'risk', 'signs', 'dx', 'tx', 'prognosis', 'tips', 'diff', 'sources', 'epi']) assert.deepEqual(d[k], o[k], `${d.id}.${k}`);
    assert.equal(d.system, o.sys);
    const fig = DX_FIGURES[i];
    assert.deepEqual(d.figure.structures, fig.ids, `${d.id}.figure`);
    const only = d.figure.structures.map((id) => STRUCTURES[id]?.only).find(Boolean);
    assert.equal(d.figure.species ?? only ?? d.species[0], fig.sp, `${d.id}.figure.species`);
  }
});

test('来源：32 条与分级说明一致', () => {
  assert.deepEqual(c.tiers, TIERS);
  assert.deepEqual(c.sources.map((s) => s.id), Object.keys(SOURCES));
  for (const s of c.sources) { const { id, ...rest } = s; assert.deepEqual(clean(rest), clean(SOURCES[id]), id); }
});

test('速查：10 块，数据与旧导出完全一致', () => {
  const by = Object.fromEntries(c.reference.map((b) => [b.id, b]));
  assert.deepEqual(c.reference.map((b) => b.id), ['vitals', 'vaccines', 'bcs', 'pain', 'dehydration', 'toxins', 'access', 'flags', 'cpr', 'iris']);
  assert.deepEqual(by.vitals.data, { vitals: R.VITALS, table: R.VITAL_TABLE });
  assert.deepEqual(by.vaccines.data, R.VACCINES);
  assert.deepEqual(by.bcs.data, { bcs: R.BCS, mcs: R.MCS });
  assert.deepEqual(by.pain.data, { scales: R.PAIN });
  assert.deepEqual(by.dehydration.data, { levels: R.DEHYDRATION });
  assert.deepEqual(by.toxins.data, { toxins: R.TOXINS });
  assert.deepEqual(by.access.data, { venipuncture: R.VENIPUNCTURE, injection: R.INJECTION_SITES });
  assert.deepEqual(by.flags.data, { flags: R.RED_FLAGS });
  assert.deepEqual(by.cpr.data, { steps: R.CPR });
  assert.deepEqual(by.iris.data, R.IRIS);
  assert.equal(by.vitals.name, '生命体征与常用参考值');
  assert.equal(by.vitals.short, '生命体征');
  assert.deepEqual(by.bcs.sources, ['wsava_nutrition', 'laflamme']);
  assert.ok(by.bcs.footnote.includes('[[masticatory|颞肌]]') && by.bcs.footnote.includes('[[epaxial|轴上肌]]'));
});

test('流行病学：精确诊断、分组、对照表与元信息一致', () => {
  const [cat, dog] = c.epi.datasets; // sorted by file name: vetcompass-cat-2019, vetcompass-dog-2016
  assert.equal(dog.id, 'vetcompass-dog-2016');
  assert.deepEqual(dog.precise, E.DOG_PRECISE); assert.deepEqual(dog.grouped, E.DOG_GROUPED);
  assert.deepEqual(cat.precise, E.CAT_PRECISE); assert.deepEqual(cat.grouped, E.CAT_GROUPED);
  assert.deepEqual(c.epi.compare, E.COMPARE);
  for (const [ds, meta] of [[dog, E.DOG_META], [cat, E.CAT_META]]) {
    assert.equal(ds.n, meta.n); assert.equal(ds.year, meta.year); assert.equal(ds.withDisorder, meta.withDisorder);
    assert.equal(ds.source, meta.source); assert.equal(ds.clinics ?? null, meta.clinics);
  }
});
