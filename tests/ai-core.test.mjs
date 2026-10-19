import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadContent } from '../kb/load.mjs';
import { buildRows, toSQL } from '../kb/build.mjs';
import { makeD1 } from './helpers/d1.mjs';
import { parseModels } from '../worker/ai/models.js';
import { retrieve } from '../worker/ai/retrieve.js';
import { SYSTEM_PROMPT, buildMessages } from '../worker/ai/prompt.js';

const schema = await readFile('kb/schema.sql', 'utf8');
const realDb = makeD1(toSQL(buildRows(await loadContent('content'), { dates: new Map(), version: 'v', builtAt: '2026-10-19T00:00:00Z' }), schema));

test('模型清单：默认最新旗舰，可由配置覆盖', () => {
  assert.equal(parseModels(undefined)[0].id, 'qwen3.8-max');
  assert.deepEqual(parseModels('a:A,b:B'), [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]);
  assert.ok(parseModels(undefined).some((m) => m.id === 'gemini/gemini-4-argon'));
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

test('提示词：规则、资料与问题拼在最后一条，历史只留最近 12 条', () => {
  assert.ok(SYSTEM_PROMPT.includes('不提供任何药物剂量') && SYSTEM_PROMPT.includes('【模型补充】'));
  const refs = [{ id: 'fic', context: '[[fic]] 特发性膀胱炎\n概述：x' }];
  const msgs = buildMessages([{ role: 'user', content: '公猫尿少怎么办' }], refs);
  assert.equal(msgs[0].role, 'system');
  assert.ok(msgs.at(-1).content.includes('[[fic]] 特发性膀胱炎') && msgs.at(-1).content.includes('公猫尿少怎么办'));
  const long = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `m${i}` }));
  long.push({ role: 'user', content: 'last' });
  assert.equal(buildMessages(long, []).length, 13);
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
