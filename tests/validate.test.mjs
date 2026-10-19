import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadContent } from '../kb/load.mjs';
import { validate } from '../kb/validate.mjs';

const MODEL = new Map([['heart', 'cardiovascular'], ['lungs', 'respiratory']]);
const base = () => loadContent('tests/fixtures/content-min');
const errorsOf = (c, opts = { modelIds: MODEL }) => validate(c, opts).errors;
const has = (list, text) => assert.ok(list.some((e) => e.includes(text)), `expected "${text}" in:\n${list.join('\n')}`);

test('基线内容没有错误', async () => {
  assert.deepEqual(errorsOf(await base()), []);
});

test('字段名拼错：报未知字段和缺少字段，并带文件名', async () => {
  const c = await base(); const d = c.diseases[0];
  d.sumary = d.summary; delete d.summary;
  const e = errorsOf(c);
  has(e, 'tests/fixtures/content-min/diseases/mmvd.yaml'); has(e, '未知字段 sumary'); has(e, '缺少字段 summary');
});

test('枚举值不合法', async () => {
  const c = await base(); c.diseases[0].urgency = 'later'; c.diseases[0].species = ['dog', 'horse'];
  const e = errorsOf(c); has(e, 'urgency'); has(e, 'horse');
});

test('类型不对：order 不是整数、clinical 不是列表', async () => {
  const c = await base(); c.structures[0].order = 'ten'; c.structures[1].clinical = '一句话';
  const e = errorsOf(c); has(e, 'order 应为整数'); has(e, 'clinical 应为文字列表');
});

test('文件名与 id 不一致', async () => {
  const c = await base(); c.topics[0].id = 'triage2';
  has(errorsOf(c), '文件名应为 triage2.yaml');
});

test('id 在不同类型之间重复', async () => {
  const c = await base(); c.topics[0].id = 'heart';
  has(errorsOf(c), 'id heart 重复');
});

test('引用了不存在的结构、疾病和来源', async () => {
  const c = await base();
  c.diseases[0].structures = ['hearts']; c.structures[0].diseases = ['nope']; c.structures[1].sources = ['ghost'];
  const e = errorsOf(c); has(e, '不存在的结构 hearts'); has(e, '不存在的疾病 nope'); has(e, '不存在的来源 ghost');
});

test('句内引用了未知来源、链接到不存在的条目、标记写错', async () => {
  const c = await base();
  c.diseases[0].summary = '甲[@nope]乙[[nowhere]]丙[@ msd]';
  const e = errorsOf(c); has(e, '未知来源 nope'); has(e, '不存在的条目 nowhere'); has(e, '引用标记格式不对');
});

test('临床指引每一项都要有句内引用', async () => {
  const c = await base(); c.topics[0].sections[0].items.push('没有出处的一句话');
  has(errorsOf(c), '第 1 节第 2 项缺少引用');
});

test('条目完全没有来源', async () => {
  const c = await base(); c.structures[1].sources = [];
  has(errorsOf(c), '没有任何来源');
});

test('已审核但缺审核人或日期', async () => {
  const c = await base(); c.diseases[0].review = { status: 'reviewed', by: null, date: '2026-10-01' };
  has(errorsOf(c), '已审核但缺少审核人或日期');
});

test('知识条目与 3D 模型一一对应', async () => {
  const c = await base();
  has(errorsOf(c, { modelIds: new Map([['heart', 'cardiovascular'], ['kidneys', 'urinary']]) }), '3D 模型中没有 lungs');
  has(errorsOf(c, { modelIds: new Map([...MODEL, ['kidneys', 'urinary']]) }), '3D 模型里的 kidneys 没有知识条目');
  has(errorsOf(c, { modelIds: new Map([['heart', 'respiratory'], ['lungs', 'respiratory']]) }), 'heart 的系统');
});

test('流行病学数据关联到不存在的疾病', async () => {
  const c = await base(); c.epi.datasets[0].precise[1][5] = 'lameness';
  has(errorsOf(c), '不存在的疾病 lameness');
});

test('警告：审核后有修改、未被引用的来源、无直接来源的速查块、仅条目级引用', async () => {
  const c = await base();
  Object.assign(c.diseases[0].review, { status: 'reviewed', by: '张医生', date: '2026-10-01' });
  c.sources.push({ id: 'unused', tier: 'B', title: 'x', who: 'y', year: 2020 });
  c.reference[0].sources = [];
  const { errors, warnings } = validate(c, { modelIds: MODEL, dates: new Map([[c.diseases[0]._file, '2026-10-19']]) });
  assert.deepEqual(errors, []);
  has(warnings, '审核后有修改'); has(warnings, '来源 unused 未被引用'); has(warnings, 'vitals 没有直接来源'); has(warnings, '仅有条目级引用');
});
