import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadContent } from '../kb/load.mjs';
import { buildRows, toSQL } from '../kb/build.mjs';
import { makeD1 } from './helpers/d1.mjs';
import { parseModels } from '../worker/ai/models.js';
import { retrieve } from '../worker/ai/retrieve.js';
import { SYSTEM_PROMPT, buildMessages } from '../worker/ai/prompt.js';
import { trimHistory } from '../src/ai/history.js';
import { VARS } from './helpers/vars.mjs';

const schema = await readFile('kb/schema.sql', 'utf8');
const realDb = makeD1(toSQL(buildRows(await loadContent('content'), { dates: new Map(), version: 'v', builtAt: '2026-10-19T00:00:00Z' }), schema));

test('模型清单只在 wrangler.toml：默认最新旗舰；没有配置时不提供任何模型', () => {
  assert.equal(parseModels(VARS.AI_MODELS)[0].id, 'qwen3.8-max');
  assert.deepEqual(parseModels('a:A,b:B'), [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]);
  assert.ok(parseModels(VARS.AI_MODELS).some((m) => m.id === 'gemini/gemini-4-argon'));
  assert.deepEqual(parseModels(undefined), []);
});

test('检索：病例描述找到相关疾病，每条带 [[id]] 开头的上下文，最多 8 条', async () => {
  const refs = await retrieve(realDb, '3岁公猫一天多次蹲猫砂盆尿很少');
  assert.ok(refs.some((r) => r.id === 'fic'), refs.map((r) => r.id).join());
  assert.ok(refs.length <= 8 && refs.every((r) => r.context.startsWith(`[[${r.id}]]`)));
  assert.ok(refs.filter((r) => r.type !== 'disease').length <= 2);
  assert.ok(!refs.some((r) => /\[@/.test(r.context)), '上下文去掉引用标记');
});

test('检索：只有标点时返回空列表', async () => {
  assert.deepEqual(await retrieve(realDb, '！！'), []);
});

test('提示词：规则、资料与问题拼在最后一条；长对话发病例卡和最近两轮回答', () => {
  assert.ok(SYSTEM_PROMPT.includes('【模型补充】'));
  const refs = [{ id: 'fic', context: '[[fic]] 特发性膀胱炎\n概述：x' }];
  const msgs = buildMessages([{ role: 'user', content: '公猫尿少怎么办' }], refs);
  assert.equal(msgs[0].role, 'system');
  assert.ok(msgs.at(-1).content.includes('[[fic]] 特发性膀胱炎') && msgs.at(-1).content.includes('公猫尿少怎么办'));
  const long = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `m${i}` }));
  long.push({ role: 'user', content: 'last' });
  const built = buildMessages(trimHistory(long), []);
  assert.equal(built.length, 6, '系统提示、病例卡、最近两轮问答、新问题');
  assert.ok(built[1].content.startsWith('【病例卡】\n病例描述：m0'), built[1].content);
  assert.ok(buildMessages([{ role: 'user', content: 'x' }], []).at(-1).content.includes('没有检索到相关条目'));
});

test('检索质量：名称和别名命中优先，口语症状能对上临床用词', async () => {
  const top = async (q, n) => (await retrieve(realDb, q)).slice(0, n).map((r) => r.id);
  const a = await top('猫甲亢和慢性肾病怎么区分', 3); // IRIS 分期速查也相关，可以排在中间
  assert.ok(a.includes('ckd') && a.includes('hyperthyroidism'), a.join());
  const b = await top('大型犬吃饭后干呕肚子胀', 3);
  assert.ok(b.includes('gdv'), b.join());
  const c = await top('狗拉稀好几天了还吐', 4);
  assert.ok(c.includes('acuteGE'), c.join());
});

test('急症优先：资料里没有、但模型怀疑的急症也写进“先排除的急症”，并标明来自模型', () => {
  assert.ok(SYSTEM_PROMPT.includes('（模型补充）'));
});

test('检索质量：页面上的三个示例、典型 ATE 描述和英文病名', async () => {
  const top = async (q, n) => (await retrieve(realDb, q)).slice(0, n).map((r) => r.id);
  const gdv = await top('大型犬晚饭后干呕吐不出来，肚子越来越胀', 3);
  assert.ok(gdv.includes('gdv') && gdv[0] !== 'dystocia', gdv.join());
  const uti = await top('3 岁公猫，一天多次蹲猫砂盆，每次尿很少，一直舔生殖器', 3);
  assert.ok(uti.includes('uo') || uti.includes('fic'), uti.join());
  const thy = await top('猫甲亢和慢性肾病怎么区分？', 3);
  assert.ok(thy.includes('ckd') && thy.includes('hyperthyroidism'), thy.join());
  assert.ok((await top('猫张嘴呼吸，后腿突然瘸了', 8)).includes('ate'));
  assert.ok((await top('gastric dilatation volvulus', 3)).includes('gdv'));
});

test('默认模型清单包含 DeepSeek 最新发布的 deepseek-flash', () => {
  assert.ok(parseModels(VARS.AI_MODELS).some((m) => m.id === 'deepseek/deepseek-flash'));
});

test('检索：问题里单独的“狗”“猫”等单字不参与相关度打分，不把主要疾病挤下去', async () => {
  const ids = (await retrieve(realDb, '狗呕吐，精神不好')).slice(0, 3).map((r) => r.id);
  assert.ok(ids.includes('acuteGE'), ids.join());
});

test('检索：英文缩写和英文名只按整词加分；症状词不再算作别名', async () => {
  const ids = async (q) => (await retrieve(realDb, q)).map((r) => r.id);
  const pss = await ids('PSS 狗术前评估');
  assert.ok(pss.slice(0, 3).includes('portosystemicShunt'), pss.join());
  assert.ok(!pss.includes('pulmonicStenosis'), `别名 PS 不该命中 PSS：${pss.join()}`);
  for (const q of ['specific', 'pacific']) assert.ok(!(await ids(q)).includes('fic'), q);
  assert.equal((await ids('fic 猫'))[0], 'fic');
  assert.ok((await ids('gdv ckd')).slice(0, 2).includes('gdv'));
  const itch = await ids('猫皮肤过敏，一直挠脖子');
  assert.notEqual(itch[0], 'anaphylaxis', itch.join());
});

test('系统提示：可以给剂量但必须注明仅供参考；猫要单独注明；剂量不附 [[id]]', () => {
  assert.ok(SYSTEM_PROMPT.includes('（剂量仅供参考）'), '剂量句末注明');
  assert.ok(!SYSTEM_PROMPT.includes('不提供任何药物剂量'));
  assert.match(SYSTEM_PROMPT, /猫[^。]*(禁用|不同)/);
  assert.match(SYSTEM_PROMPT, /剂量[^。]*不(要)?写 \[\[条目id\]\]/);
});

test('系统提示：有照片时先写“照片所见”，不能只凭照片确诊；照片看不清就说明并建议重拍', () => {
  for (const t of ['### 照片所见', '不能只凭照片确诊', '重拍']) assert.ok(SYSTEM_PROMPT.includes(t), t);
});

test('系统提示：追问时写“根据补充信息更新”，不重复完整结构；像是新病例时提示点“新对话”', () => {
  for (const t of ['### 根据补充信息更新', '不要重复', '新对话']) assert.ok(SYSTEM_PROMPT.includes(t), t);
});

test('系统提示：没有检查结果时不写“确诊”，只说可能性高低', () => {
  assert.ok(SYSTEM_PROMPT.includes('不要写“确诊”'));
});
