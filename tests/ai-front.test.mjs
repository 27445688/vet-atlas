import { test } from 'node:test';
import assert from 'node:assert/strict';
import { looksLikeAsk } from '../src/ai/intent.js';
import { parseSSE, ask } from '../src/ai/client.js';
import { renderAnswer } from '../src/ai/render.js';

test('looksLikeAsk：短词走搜索，病例和问题走 AI', () => {
  for (const q of ['gdv', '心脏', '猫瘟', '坐骨神经']) assert.equal(looksLikeAsk(q), false, q);
  for (const q of ['猫甲亢和CKD怎么区分', '3岁公猫尿少', '狗吐了怎么办', '犬一直咳嗽两周了还没好']) assert.equal(looksLikeAsk(q), true, q);
});

test('parseSSE：事件跨块到达也能拼完整', () => {
  const a = parseSSE('event: meta\ndata: {"model":"m"}\n\nevent: delta\ndata: {"t":"你', '');
  assert.deepEqual(a.events, [{ event: 'meta', data: { model: 'm' } }]);
  const b = parseSSE('好"}\n\n', a.carry);
  assert.deepEqual(b.events, [{ event: 'delta', data: { t: '你好' } }]);
  assert.equal(b.carry, '');
});

test('ask：把流式事件逐个交给回调；HTTP 错误抛出带状态码的错误', async () => {
  const enc = new TextEncoder();
  globalThis.fetch = async () => new Response(new ReadableStream({ start(c) { c.enqueue(enc.encode('event: delta\ndata: {"t":"a"}\n\nevent: do')); c.enqueue(enc.encode('ne\ndata: {}\n\n')); c.close(); } }), { headers: { 'content-type': 'text/event-stream' } });
  const got = [];
  await ask({ messages: [{ role: 'user', content: 'x' }] }, (event, data) => got.push([event, data]));
  assert.deepEqual(got, [['delta', { t: 'a' }], ['done', {}]]);
  globalThis.fetch = async () => new Response('{"error":"too_long","message":"每条消息最多 2000 字"}', { status: 400 });
  await assert.rejects(ask({ messages: [] }, () => {}), (e) => e.status === 400 && e.message.includes('2000'));
});

const refs = new Map([['uo', { href: '#/disease/uo', name: '公猫尿道梗阻' }]]);
test('renderAnswer：只有本次参考条目变成链接，其他 id 是普通文字，HTML 被转义', () => {
  const html = renderAnswer('### 先排除的急症\n- 先排除[[uo]]\n- 再看[[nope]]\n<script>x</script>', refs);
  assert.ok(/<h4[^>]*>.*先排除的急症<\/h4>/.test(html));
  assert.ok(html.includes('<a class="u" href="#/disease/uo">公猫尿道梗阻</a>'));
  assert.ok(html.includes('nope') && !html.includes('href="#/disease/nope"'));
  assert.ok(html.includes('&lt;script&gt;') && !html.includes('<script>'));
  assert.ok(/<ul><li>先排除/.test(html));
});

test('renderAnswer：模型补充放进标注框；半截标记显示为文字', () => {
  const html = renderAnswer('正文\n【模型补充】补充内容', refs);
  assert.ok(html.includes('class="ai-extra"') && html.includes('模型补充 · 未经本站核对') && html.includes('补充内容'));
  const partial = renderAnswer('半截[[u', refs);
  assert.ok(!partial.includes('<a') && partial.includes('半截[[u'));
  assert.ok(!renderAnswer('引用[@msd]', refs).includes('msd'));
});

test('renderAnswer：模型不能给真实条目换上别的名字；“先排除的急症”带急症标记', () => {
  const html = renderAnswer('见[[uo|胰腺炎]]', refs);
  assert.ok(html.includes('>公猫尿道梗阻</a>') && !html.includes('>胰腺炎</a>'), html);
  const em = renderAnswer('### 先排除的急症\n- x', refs);
  assert.ok(/<h4 class="urgent"><svg[^>]*>.*<\/svg>先排除的急症<\/h4>/.test(em), em);
});

import { EXAMPLES, pickExamples } from '../src/ai/examples.js';
test('示例问题：每次随机挑选，不重复，提示语也从题库里换', () => {
  assert.ok(EXAMPLES.length >= 10 && new Set(EXAMPLES).size === EXAMPLES.length);
  let seed = 1; const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const a = pickExamples(4, rng), b = pickExamples(4, rng);
  assert.equal(a.length, 4); assert.equal(new Set(a).size, 4);
  assert.ok(a.every((x) => EXAMPLES.includes(x)));
  assert.notDeepEqual(a, b);
  assert.equal(pickExamples(99, rng).length, EXAMPLES.length);
});

import { modelOptions } from '../src/ai/models.js';
test('模型选择框按平台分组（optgroup），保留选中项并转义名称', () => {
  const html = modelOptions([
    { id: 'qwen3.8-max', label: 'Qwen3.8-Max', group: '通义千问 · 阿里云' }, { id: 'qwen3.8-flash', label: 'Qwen<3>', group: '通义千问 · 阿里云' },
    { id: 'gemini/gemini-4-argon', label: 'Gemini 4 Argon', group: 'Gemini · Google' }, { id: 'deepseek/deepseek-flash', label: 'DeepSeek V4.1 Flash', group: 'DeepSeek' },
  ], 'gemini/gemini-4-argon');
  assert.equal((html.match(/<optgroup /g) || []).length, 3);
  assert.ok(html.indexOf('label="通义千问 · 阿里云"') < html.indexOf('label="Gemini · Google"') && html.indexOf('label="Gemini · Google"') < html.indexOf('label="DeepSeek"'));
  assert.match(html, /<option value="gemini\/gemini-4-argon" selected>/);
  assert.ok(html.includes('Qwen&lt;3&gt;'));
  assert.ok(!modelOptions([{ id: 'x', label: 'X' }], 'x').includes('<optgroup'), '没有平台信息时不分组');
});

test('renderAnswer：列表项里的【模型补充】也放进标注框', () => {
  const html = renderAnswer('- 正文[[uo]]\n- 【模型补充】补充内容', refs);
  assert.ok(html.includes('class="ai-extra"') && /ai-extra[\s\S]*补充内容/.test(html), html);
});

test('ask：请求失败时给中文说明，不显示 server_error 之类的代码', async () => {
  const cases = [[500, '{"error":"server_error"}'], [403, '{"error":"forbidden_origin"}'], [400, '{"error":"bad_request"}'], [502, '<html>bad gateway</html>']];
  for (const [status, body] of cases) {
    globalThis.fetch = async () => new Response(body, { status });
    await assert.rejects(ask({ messages: [{ role: 'user', content: 'x' }] }, () => {}), (e) => /[一-龥]/.test(e.message) && !/server_error|forbidden_origin|bad_request|HTTP/.test(e.message), `${status}`);
  }
});

import { isStaleChunk } from '../src/render.js';
test('识别“新版本发布后旧页面加载不到模块”的错误', () => {
  assert.ok(isStaleChunk(new TypeError('Failed to fetch dynamically imported module: https://x/assets/data-abc.js')));
  assert.ok(isStaleChunk(new TypeError('Importing a module script failed.')));
  assert.ok(isStaleChunk(new Error("error loading dynamically imported module")));
  assert.ok(!isStaleChunk(new TypeError('x is undefined')));
});
