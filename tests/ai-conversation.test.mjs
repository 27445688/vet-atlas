// 病例助手's conversation without a page: asking, streaming, stopping, retrying, photos and what is
// kept in storage. The website's page and the iOS app both draw from this controller.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createConversation, MAX_CHARS } from '../src/ai/conversation.js';
import { CHAT_KEY } from '../src/ai/session.js';
import { ApiError } from '../src/kb.js';

const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
const CONFIG = { enabled: true, default: 'qwen', models: [{ id: 'qwen', label: 'Qwen', provider: 'dashscope', vision: false }, { id: 'gemini/g', label: 'G', provider: 'gemini', vision: true }] };
const PHOTO = 'data:image/jpeg;base64,AAAA';
// A request that answers with the given events (each [event, data]); records what it was asked.
const answering = (events, calls = []) => async (req, onEvent) => { calls.push(req); for (const [e, d] of events) onEvent(e, d); };
const make = ({ storage = memory(), ...o } = {}) => {
  const changes = [];
  const c = createConversation({ config: CONFIG, storage: () => storage, compress: async (f) => { if (f.bad) throw new Error('decode'); return PHOTO; }, onChange: (k) => changes.push(k), ...o });
  return { c, storage, changes };
};
const saved = (s) => JSON.parse(s.getItem(CHAT_KEY));

test('提问：meta 写入参考条目和模型，delta 拼接回答，done 结束并保存', async () => {
  const calls = [];
  const { c, storage, changes } = make({ askFn: answering([['meta', { model: 'qwen', refs: [{ id: 'uo', name: '公猫尿道梗阻' }] }], ['delta', { t: '先排除' }], ['delta', { t: '梗阻' }], ['done', {}]], calls) });
  assert.equal(await c.submit('  猫尿少 '), null);
  const t = c.state.turns[0];
  assert.deepEqual([t.q, t.answer, t.status, t.model, t.refs[0].id, t.meta], ['猫尿少', '先排除梗阻', 'done', 'qwen', 'uo', true]);
  assert.equal(calls[0].provider, 'dashscope');
  assert.deepEqual(calls[0].messages, [{ role: 'user', content: '猫尿少' }]);
  assert.equal(saved(storage).turns[0].answer, '先排除梗阻');
  assert.ok(changes.includes('submitted') && changes.includes('refs') && changes.includes('finished'));
});

test('done 带 truncated 时记下；error 事件变成错误状态并带服务商说明', async () => {
  const a = make({ askFn: answering([['delta', { t: 'x' }], ['done', { truncated: 'length' }]]) });
  await a.c.submit('q');
  assert.equal(a.c.state.turns[0].truncated, 'length');
  const b = make({ askFn: answering([['error', { code: 'auth', message: 'key 无效' }]]) });
  await b.c.submit('q');
  assert.deepEqual([b.c.state.turns[0].status, b.c.state.turns[0].error, b.c.state.turns[0].errorCode], ['error', 'key 无效', 'auth']);
});

test('流结束却没有 done → “回答中途断开了，可以重试。”；中止 → stopped；网络失败 → 提示检查网络；接口错误带服务器说明', async () => {
  const a = make({ askFn: answering([['delta', { t: 'x' }]]) });
  await a.c.submit('q');
  assert.equal(a.c.state.turns[0].error, '回答中途断开了，可以重试。');
  const b = make({ askFn: ({ signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(Object.assign(new Error('a'), { name: 'AbortError' })))) });
  const p = b.c.submit('q');
  assert.equal(b.c.streaming(), true);
  b.c.stop(); await p;
  assert.equal(b.c.state.turns[0].status, 'stopped');
  const n = make({ askFn: async () => { throw new ApiError(0, '网络连接失败'); } });
  await n.c.submit('q');
  assert.equal(n.c.state.turns[0].error, '网络连接失败，请检查网络后重试。');
  const k = make({ askFn: async () => { throw new ApiError(401, '请先在设置里填写大模型的 key。'); } });
  await k.c.submit('q');
  assert.deepEqual([k.c.state.turns[0].error, k.c.state.turns[0].errorCode], ['请先在设置里填写大模型的 key。', 'http_401']);
});

test('AI 未开通时列出本站相关条目（最多 8 条），回答由页面写明原因', async () => {
  const items = Array.from({ length: 10 }, (_, i) => ({ id: `d${i}`, name: `病${i}`, snippet: `摘要${i}` }));
  const { c } = make({ config: { ...CONFIG, enabled: false, models: [] }, searchFn: async () => ({ groups: [{ items }] }) });
  await c.submit('猫尿少');
  const t = c.state.turns[0];
  assert.equal(t.refs.length, 8); assert.equal(t.refs[0].summary, '摘要0');
  assert.equal(t.offline, true); assert.equal(t.status, 'done');
  assert.match(t.answer, /^AI 暂未开通。/);
  const e = make({ config: { enabled: false, error: true, models: [] }, searchFn: async () => ({ groups: [] }) });
  await e.c.submit('q');
  assert.match(e.c.state.turns[0].answer, /^AI 配置暂时无法读取，本站也没有找到相关条目/);
});

test('retry 去掉最后一问并重新提问；reset 清空对话和照片', async () => {
  const calls = [];
  const { c, storage } = make({ askFn: answering([['error', { message: '忙' }]], calls) });
  await c.submit('第一问');
  await c.retry();
  assert.equal(c.state.turns.length, 1); assert.equal(calls.length, 2);
  await c.addPhotos([{ type: 'image/jpeg', name: 'a.jpg' }]);
  c.reset();
  assert.deepEqual([c.state.turns.length, c.state.photos.length], [0, 0]);
  assert.deepEqual(saved(storage).turns, []);
});

test('照片：超过 10 张的不加入并计数；打不开的计入 failed；有照片时自动换成能看图的模型；没有能看图的模型时不发请求', async () => {
  const { c } = make();
  const files = Array.from({ length: 12 }, (_, i) => ({ type: 'image/jpeg', name: `${i}.jpg`, bad: i === 0 }));
  const r = await c.addPhotos(files);
  assert.deepEqual([r.failed, r.over, c.state.photos.length], [1, 1, 10]);
  assert.match(r.message, /1 张照片打不开/); assert.match(r.message, /另外 1 张没有加入/);
  const g = make();
  const r2 = await g.c.addPhotos([{ type: 'image/png', name: 'x.png' }]);
  assert.equal(r2.message, '已切换到能看图的模型：G');
  assert.equal(g.c.state.model, 'gemini/g');
  const calls = [];
  const blind = make({ config: { ...CONFIG, models: [CONFIG.models[0]] }, askFn: answering([['done', {}]], calls) });
  await blind.c.addPhotos([{ type: 'image/png', name: 'x.png' }]);
  assert.equal(await blind.c.submit('看看'), 'no_vision');
  assert.equal(calls.length, 0);
});

test('照片：压缩后仍太大的单独说“太大”，不说成格式问题；只有真的打不开才提 HEIC/换格式', async () => {
  const { c } = make({ compress: async (f) => { if (f.big) throw new Error('size'); if (f.bad) throw new Error('decode'); return PHOTO; } });
  const r = await c.addPhotos([{ type: 'image/jpeg', name: 'a.jpg', big: true }, { type: 'image/jpeg', name: 'b.jpg' }]);
  assert.equal(c.state.photos.length, 1);
  assert.match(r.message, /1 张照片太大/);
  assert.doesNotMatch(r.message, /HEIC|打不开/);
  const r2 = await c.addPhotos([{ type: 'image/heic', name: 'c.heic', bad: true }]);
  assert.match(r2.message, /1 张照片打不开/);
});

test(`超过 ${MAX_CHARS} 字的问题不提交；回答进行中不能再提问`, async () => {
  const calls = [];
  const { c } = make({ askFn: answering([['done', {}]], calls) });
  assert.equal(await c.submit('猫'.repeat(MAX_CHARS + 1)), 'too_long');
  assert.equal(await c.submit('   '), 'empty');
  assert.equal(calls.length, 0);
});

test('重新打开时把“正在生成”的最后一问标为 stopped；保存的模型不在列表里时换成默认模型', () => {
  const s = memory();
  s.setItem(CHAT_KEY, JSON.stringify({ turns: [{ q: 'a', answer: '半句', status: 'streaming' }], model: 'gone', think: true, photos: [] }));
  const { c } = make({ storage: s });
  assert.equal(c.state.turns[0].status, 'stopped');
  assert.equal(c.state.model, 'qwen');
  assert.equal(c.state.think, true);
});
