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

test('renderAnswer：“2.5 小时内送医”这类以小数开头的行保持原样，不变成列表', () => {
  assert.equal(renderAnswer('2.5 小时内送医', refs), '<p>2.5 小时内送医</p>');
  assert.equal(renderAnswer('12.5% 的病例', refs), '<p>12.5% 的病例</p>');
});

test('renderAnswer：编号列表保留模型写的序号，缩进的子要点嵌在当前条目里，整个排序是一个 <ol>', () => {
  const html = renderAnswer('1. GDV\n   - 干呕\n2. 胰腺炎\n   - 腹痛\n3. 异物', refs);
  assert.equal((html.match(/<ol>/g) || []).length, 1, html);
  assert.deepEqual([...html.matchAll(/<li value="(\d+)">/g)].map((m) => m[1]), ['1', '2', '3'], html);
  assert.ok(html.includes('<ol><li value="1">GDV<ul><li>干呕</li></ul></li><li value="2">胰腺炎<ul><li>腹痛</li></ul></li><li value="3">异物</li></ol>'), html);
  assert.ok(renderAnswer('1. A\n说明\n2. B', refs).includes('<li value="2">B</li>'), '编号被打断后，仍显示模型写的序号');
  assert.ok(renderAnswer('  - a\n  - b', refs).includes('<ul><li>a</li><li>b</li></ul>'), '整体缩进的列表不是子列表');
});

test('renderAnswer：本站没有检索到条目时，整段回答放进“模型补充”框', () => {
  const html = renderAnswer('### 可能的诊断\n- 犬瘟热\n正文\n【模型补充】更多', new Map(), { modelOnly: true });
  assert.ok(html.startsWith('<div class="ai-extra"><span class="ai-extra-tag">模型补充 · 未经本站核对</span><h4>可能的诊断</h4>'), html);
  assert.ok(html.endsWith('</div>') && html.includes('更多'));
  assert.equal((html.match(/class="ai-extra"/g) || []).length, 1, html);
});

test('renderAnswer：句末注明“（模型补充）”的行带一个看得见的小标签', () => {
  const html = renderAnswer('### 先排除的急症\n- 犬瘟热神经型（模型补充）\n- 尿道梗阻[[uo]]\n**破伤风**（模型补充）。', refs);
  assert.ok(html.includes('<li><span class="ai-extra-inline">犬瘟热神经型</span><span class="ai-extra-mark" title="模型自身知识，未经本站核对">模型补充</span></li>'), html);
  assert.ok(html.includes('<p><span class="ai-extra-inline"><b>破伤风</b>。</span><span class="ai-extra-mark"'), html);
  assert.ok(!html.includes('（模型补充）'), html);
  assert.ok(html.includes('<li>尿道梗阻<a class="u" href="#/disease/uo">'), html);
});

test('renderAnswer：不在本次参考里的 [[id]] 显示条目名称（普通文字），不显示原始 id', () => {
  const html = renderAnswer('另见[[gdv]]和[[nope]]，还有[[uo]]', refs, { nameOf: (id) => ({ gdv: '胃扩张扭转' }[id]) });
  assert.ok(html.includes('另见胃扩张扭转和nope，还有<a class="u" href="#/disease/uo">公猫尿道梗阻</a>'), html);
  assert.ok(!html.includes('gdv') && !html.includes('href="#/disease/gdv"'), html);
});

import { aiConfig } from '../src/ai/client.js';
test('aiConfig：网络或服务器出错时标为 error（页面显示“暂时无法读取”和重试），不当成“AI 暂未开通”', async () => {
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  const net = await aiConfig();
  assert.equal(net.enabled, false); assert.equal(net.error, true);
  globalThis.fetch = async () => new Response('<html>bad gateway</html>', { status: 502 });
  assert.equal((await aiConfig()).error, true, '5xx 之后会重新请求，并且仍标为 error');
  globalThis.fetch = async () => Response.json({ enabled: false, models: [], default: null });
  const off = await aiConfig();
  assert.equal(off.enabled, false); assert.ok(!off.error, '服务器明确说没开通时不是 error');
});

test('renderAnswer：写在行中间的【模型补充】，它后面的文字进标注框，前面的留在正文', () => {
  const html = renderAnswer('- 甲状腺功能亢进的可能性最大。【模型补充】还应考虑肢端肥大症。', refs);
  const at = html.indexOf('class="ai-extra"');
  assert.ok(at > 0, html);
  assert.ok(html.slice(0, at).includes('甲状腺功能亢进') && !html.slice(0, at).includes('肢端肥大症'), html);
  assert.ok(html.slice(at).includes('还应考虑肢端肥大症'), html);
  assert.ok(!html.includes('【模型补充】'), '标记本身不显示');
  const bold = renderAnswer('正文。**【模型补充】**另一种说法。', refs);
  assert.ok(bold.slice(bold.indexOf('class="ai-extra"')).includes('另一种说法') && !bold.includes('**'), bold);
});

test('renderAnswer：含剂量的行带“剂量仅供参考”标记，化验单位不算', () => {
  const html = renderAnswer('- 美洛昔康 0.05 mg/kg PO q24h（剂量仅供参考）\n- 血糖 5 mmol/L', refs);
  const [first, second] = html.split('</li>');
  assert.ok(first.includes('class="ai-dose-mark"'), html);
  assert.equal(first.split('剂量仅供参考').length - 1, 1, '模型自己写的“（剂量仅供参考）”不重复');
  assert.ok(!second.includes('ai-dose-mark'), html);
});

test('模型选择框：有照片时不能看图的模型置灰并注明；visionDefault 选能看图的模型', async () => {
  const { modelOptions, visionDefault } = await import('../src/ai/models.js');
  const models = [{ id: 'q', label: 'Qwen', group: 'A', vision: false }, { id: 'g', label: 'Gemini', group: 'B', vision: true }];
  const html = modelOptions(models, 'q', { needVision: true });
  assert.match(html, /<option value="q"[^>]*\bdisabled\b[^>]*>Qwen（不能看图片）<\/option>/);
  assert.match(html, /<option value="g">Gemini<\/option>/);
  assert.doesNotMatch(modelOptions(models, 'q'), /disabled|不能看图片/);
  assert.equal(visionDefault(models, 'q'), 'g');
  assert.equal(visionDefault(models, 'g'), 'g');
  assert.equal(visionDefault([{ id: 'q', vision: false }], 'q'), null);
});

test('renderAnswer：模型把“（剂量仅供参考）”写在句号前或句中，也不会和标记重复', () => {
  for (const s of ['- 塞拉菌素：猫 6 mg/kg 外用，每 30 天一次（剂量仅供参考）。', '- 泼尼松龙 0.5 mg/kg（剂量仅供参考），PO q24h，短期使用']) {
    const html = renderAnswer(s, refs);
    assert.ok(html.includes('class="ai-dose-mark"'), html);
    assert.equal(html.split('剂量仅供参考').length - 1, 1, html);
  }
});
