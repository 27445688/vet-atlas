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

test('搜索词 keywords 是可选的文字列表', async () => {
  const c = await base(); c.diseases[0].keywords = ['心脏杂音']; c.structures[0].keywords = ['心音'];
  assert.deepEqual(errorsOf(c), []);
  c.diseases[0].keywords = '心脏杂音';
  has(errorsOf(c), 'keywords 应为文字列表');
});

test('不写药物剂量：mg/kg、q12h、bid 等报错；化验和生理单位不算', async () => {
  const dosed = async (text, where = (c) => c.diseases[0].tx) => { const c = await base(); where(c).push(text); return errorsOf(c); };
  for (const t of ['美洛昔康 0.2 mg/kg SC q24h', '每 q12h 复查一次', '0.1–0.2 mg/kg 静脉', '胰岛素 0.5 U/kg', '卡铂 300 mg/m2', '25 μg/kg', '每日 bid 口服', '按 10 IU/kg']) {
    has(await dosed(t), '药物剂量');
  }
  has(await dosed('维持 2 mg/kg', (c) => c.structures[0].clinical), '药物剂量');
  has(await dosed('剂量 5 mg/kg', (c) => c.reference[0].data.table[0]), '药物剂量');
  for (const t of ['尿量 1–2 mL/kg/h', '血糖 5 mmol/L', '肌酐 > 250 μmol/L', 'ALT 120 U/L', '总蛋白 60 g/L', '胆固醇 300 mg/dL', '血容量约 90 mL/kg', '尿比重 1.035', 'Rapid 检测']) {
    assert.ok(!(await dosed(t)).some((e) => e.includes('药物剂量')), t);
  }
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

test('警告：审核后有修改、未被引用的来源、仅条目级引用', async () => {
  const c = await base();
  Object.assign(c.diseases[0].review, { status: 'reviewed', by: '张医生', date: '2026-10-01' });
  c.sources.push({ id: 'unused', tier: 'B', title: 'x', who: 'y', year: 2020 });
  const { errors, warnings } = validate(c, { modelIds: MODEL, reviewChanged: new Set([c.diseases[0]._file]) });
  assert.deepEqual(errors, []);
  has(warnings, '审核后有修改'); has(warnings, '来源 unused 未被引用'); has(warnings, '仅有条目级引用');
});

test('红旗征关联的疾病不是急症时给出警告（AI 的急症规则按“急症”标记）', async () => {
  const c = await base();
  const flag = (id) => ({ title: 't', text: 'x', id });
  const block = { id: 'flags', name: '急诊红旗征', latin: 'Signa periculi', order: 80, sources: ['msd'], review: { status: 'pending', by: null, date: null }, data: { flags: [flag('mmvd'), flag(null)] } };
  c.reference.push(Object.defineProperty(block, '_file', { value: 'tests/fixtures/content-min/reference/flags.yaml' }));
  const { errors, warnings } = validate(c, { modelIds: MODEL });
  assert.deepEqual(errors, []);
  has(warnings, '红旗征 t 关联的 mmvd 不是急症');
  c.diseases[0].urgency = 'emergency';
  assert.ok(!validate(c, { modelIds: MODEL }).warnings.some((w) => w.includes('不是急症')));
});

test('速查块和其他条目一样必须有来源（sources 或句内引用），否则报错', async () => {
  const c = await base();
  c.reference[0].sources = [];
  has(errorsOf(c), '没有任何来源');
  c.reference[0].footnote = '参考值见 [@msd]';
  assert.deepEqual(errorsOf(c), []);
});

test('列表字段写成单个值时报清楚的错误，而不是崩溃或拆成单个字母', async () => {
  const c = await base();
  c.diseases[0].structures = 'heart'; c.diseases[0].figure = { structures: 'heart' }; c.structures[1].sources = 'msd'; c.structures[0].sources = 5;
  const e = errorsOf(c);
  has(e, '字段 structures 应为 id 列表'); has(e, '字段 sources 应为 id 列表'); has(e, '字段 figure');
  assert.ok(!e.some((x) => /不存在的来源 [msd]$/.test(x)), e.join('\n'));
});

test('速查块：10 个块都必须存在，且页面读取的字段要齐全', async () => {
  const c = await base();
  assert.ok(!errorsOf(c).some((x) => x.includes('缺少速查块')), '样例只含 vitals，默认不要求齐全');
  has(errorsOf(c, { modelIds: MODEL, allBlocks: true }), '缺少速查块 flags');
  c.reference[0].data.vitals[0].dg = c.reference[0].data.vitals[0].dog; delete c.reference[0].data.vitals[0].dog;
  has(errorsOf(c), 'vitals 第 1 项缺少 dog');
});

test('速查数据里写标记会被拒绝（页面不渲染这些标记）', async () => {
  const c = await base(); c.reference[0].data.table[0][3] = '延长提示[@msd]灌注不足';
  has(errorsOf(c), '速查数据里不支持标记');
});

test('系统、来源里的 HTML 和非 http 链接被拒绝', async () => {
  const c = await base();
  c.systems[0].desc = '<img src=x onerror=alert(1)>'; c.sources[0].url = 'javascript:alert(1)'; c.systems[1].color = 'red;background:url(x)';
  const e = errorsOf(c); has(e, '不允许 HTML 标签'); has(e, 'url 必须以 http:// 或 https:// 开头'); has(e, 'color 应为 #RRGGBB');
});

test('全球研究卡片：字段、类型、行格式和疾病链接', async () => {
  const c = await base(); const [jp, us] = c.epi.studies;
  jp.population = 'blog'; jp.series[0].rows[0] = ['循环系统', '循環器疾患', '4.6%', 'mmvd'];
  us.series[0].rows[0] = ['心脏病', 'Heart disease', 'nope', 8];
  c.epi.studies.push({ id: 'one', order: 30, region: '英国', name: 'x', source: 'msd', period: '2019', population: 'clinic', n: '1', metric: 'm', kind: 'single', rows: [['急性腹泻', 'horse', 8.18, 7.83, 8.55, null]] });
  const e = errorsOf(c);
  has(e, 'sample-jp.yaml: 字段 population'); has(e, 'series 第 1 组第 1 行'); has(e, '链接到不存在的疾病 nope'); has(e, 'rows 第 1 行');
});

test('全球研究卡片：来源、说明里的引用要存在', async () => {
  const c = await base(); const [jp] = c.epi.studies;
  jp.source = 'nosuch'; jp.note = '见[@nosuch2]';
  const e = errorsOf(c); has(e, '引用了不存在的来源 nosuch'); has(e, '未知来源 nosuch2');
});

test('位次对照：列来源、单元格格式与列数', async () => {
  const c = await base(); const { dog } = c.epi.global.ranks;
  dog.cols[1].source = 'zz'; dog.rows[0].cells = [['one', 'x']];
  const e = errorsOf(c);
  has(e, 'global.yaml'); has(e, '引用了不存在的来源 zz'); has(e, '应有 2 列');
  dog.rows[0].cells = [['one', 'x'], null];
  has(errorsOf(c), 'dog 第 1 行第 1 列');
});

test('单值卡片每行可单独注明来源，来源必须存在；可选 decimals 为整数', async () => {
  const c = await base();
  c.epi.studies.push({ id: 'uk', order: 30, region: '英国', name: 'x', source: 'msd', period: 2019, population: 'clinic', n: '1', metric: 'm', kind: 'single', decimals: 2,
    rows: [['急性腹泻', 'dog', 8.18, 7.83, 8.55, null, 'msd'], ['糖尿病', 'cat', 0.39, 0.37, 0.42, null, 'nosuch']] });
  const e = errorsOf(c);
  assert.ok(!e.some((x) => x.includes('rows 第 1 行')), e.join('\n'));
  has(e, '引用了不存在的来源 nosuch');
  c.epi.studies.at(-1).decimals = 'two';
  has(errorsOf(c), '字段 decimals');
});

test('数据页依赖的字段：生命体征要有 axis，位次对照要有犬和猫', async () => {
  const c = await base();
  delete c.reference[0].data.vitals[0].axis;
  has(errorsOf(c), 'vitals 第 1 项缺少 axis');
  const c2 = await base(); delete c2.epi.global.ranks.cat;
  has(errorsOf(c2), 'ranks 缺少 cat');
});

test('流行病学数据行：百分比必须是 0–100 的数字，置信区间要包住估计值', async () => {
  const rowErr = async (f) => { const c = await base(); f(c.epi.datasets[0]); return errorsOf(c); };
  has(await rowErr((d) => { d.precise[0][2] = '2.13%'; }), '心杂音');
  has(await rowErr((d) => { d.precise[0][3] = 3; }), '置信区间');
  has(await rowErr((d) => { d.grouped[0][2] = 120; }), '心脏病');
  has(await rowErr((d) => { d.precise[0] = ['心杂音', 'Heart murmur', 2.13]; }), '应为 [中文名, 英文名, 百分比, 下限, 上限, 疾病 id 或 null]');
});

test('compare.yaml 的 rows 必须是 [名称, 犬 %, 猫 %] 列表；写成映射时报错而不是让构建崩溃', async () => {
  const c = await base(); c.epi.compare = { 心脏病: [2.83, 6] };
  has(errorsOf(c), 'compare.yaml');
  const c2 = await base(); c2.epi.compare = [['心脏病', '2.83', 6]];
  has(errorsOf(c2), 'compare.yaml 第 1 行');
});

test('示意图的物种必须是这个病适用的物种', async () => {
  const c = await base(); const d = c.diseases[0];
  d.species = ['dog']; d.figure.species = 'cat';
  has(errorsOf(c), 'figure.species 为 cat，但这个病只适用于 dog');
});
