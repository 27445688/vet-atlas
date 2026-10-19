import { test } from 'node:test';
import assert from 'node:assert/strict';
import { streamChat, AiError } from '../worker/ai/stream.js';
import { PROVIDERS } from '../worker/ai/models.js';

const enc = new TextEncoder();
const sse = (chunks, status = 200) => async (url, init) => {
  sse.last = { url, init };
  return new Response(new ReadableStream({ start(c) { for (const x of chunks) c.enqueue(enc.encode(x)); c.close(); } }), { status });
};
const collect = async (it) => { const out = []; for await (const e of it) out.push(e); return out; };
const base = { baseUrl: 'https://ds.test/compatible-mode/v1/', key: 'test-key', model: 'qwen3.8-max', messages: [{ role: 'user', content: 'hi' }], extra: PROVIDERS.dashscope.body(false) };

test('解析流式回答：跨块的事件、思考提示只发一次、[DONE] 结束', async () => {
  const fetchImpl = sse([
    'data: {"choices":[{"delta":{"reasoning_content":"想"}}]}\n\ndata: {"choices":[{"delta":{"reasoning_content":"再想"}}]}\n\ndata: {"choices":[{"del',
    'ta":{"content":"你好"}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"。"}}]}\n\ndata: {"choices":[],"usage":{"total_tokens":9}}\n\ndata: [DONE]\n\n',
  ]);
  const events = await collect(streamChat({ ...base, fetchImpl }));
  assert.deepEqual(events, [{ type: 'thinking' }, { type: 'delta', text: '你好' }, { type: 'delta', text: '。' }, { type: 'done' }]);
  assert.equal(sse.last.url, 'https://ds.test/compatible-mode/v1/chat/completions');
  assert.equal(sse.last.init.headers.authorization, 'Bearer test-key');
  const body = JSON.parse(sse.last.init.body);
  assert.equal(body.stream, true); assert.equal(body.enable_thinking, false); assert.equal(body.model, 'qwen3.8-max');
  assert.equal(body.max_tokens, 2400); assert.equal(body.thinking_budget, undefined);
});

test('深度思考打开时带上思考预算（通义千问）', async () => {
  const fetchImpl = sse(['data: [DONE]\n\n']);
  await collect(streamChat({ ...base, extra: PROVIDERS.dashscope.body(true), fetchImpl }));
  const body = JSON.parse(sse.last.init.body);
  assert.equal(body.enable_thinking, true); assert.equal(body.thinking_budget, 4000);
});

test('上游错误映射为错误码；中途断开算中断', async () => {
  await assert.rejects(collect(streamChat({ ...base, fetchImpl: sse(['{"error":{"message":"rate"}}'], 429) })), (e) => e instanceof AiError && e.code === 'busy');
  await assert.rejects(collect(streamChat({ ...base, fetchImpl: sse(['{}'], 401) })), (e) => e.code === 'auth');
  await assert.rejects(collect(streamChat({ ...base, fetchImpl: sse(['data: {"choices":[{"delta":{"content":"半"}}]}\n\n']) })), (e) => e.code === 'interrupted');
});

test('没有 [DONE] 但收到了 finish_reason（Gemini 兼容接口）也算正常结束', async () => {
  const fetchImpl = sse(['data: {"choices":[{"delta":{"content":"好"},"finish_reason":null}]}\n\n', 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n']);
  assert.deepEqual(await collect(streamChat({ ...base, fetchImpl })), [{ type: 'delta', text: '好' }, { type: 'done' }]);
});

test('回答被截断（finish_reason 为 length 或 content_filter）时，done 带上 truncated', async () => {
  const cut = (reason, tail = []) => sse([`data: {"choices":[{"delta":{"content":"半"},"finish_reason":null}]}\n\n`, `data: {"choices":[{"delta":{},"finish_reason":"${reason}"}]}\n\n`, ...tail]);
  assert.deepEqual(await collect(streamChat({ ...base, fetchImpl: cut('length') })), [{ type: 'delta', text: '半' }, { type: 'done', truncated: 'length' }]);
  assert.deepEqual(await collect(streamChat({ ...base, fetchImpl: cut('content_filter', ['data: [DONE]\n\n']) })), [{ type: 'delta', text: '半' }, { type: 'done', truncated: 'content_filter' }]);
  assert.deepEqual(await collect(streamChat({ ...base, fetchImpl: cut('stop', ['data: [DONE]\n\n']) })), [{ type: 'delta', text: '半' }, { type: 'done' }]);
});

test('输出上限：Gemini 不开思考 6000、开思考 16000；DeepSeek 开思考 16000；通义千问不变', () => {
  assert.equal(PROVIDERS.gemini.body(false).max_tokens, 6000);
  assert.equal(PROVIDERS.gemini.body(true).max_tokens, 16000);
  assert.equal(PROVIDERS.deepseek.body(true).max_tokens, 16000);
  assert.equal(PROVIDERS.deepseek.body(false).max_tokens, undefined);
  assert.equal(PROVIDERS.dashscope.body(false).max_tokens, undefined);
  assert.equal(PROVIDERS.dashscope.body(true).thinking_budget, 4000);
});

test('读取服务商的错误说明：对象、数组（Gemini）或纯文本', async () => {
  const msg = async (body) => { try { await collect(streamChat({ ...base, fetchImpl: sse([body], 429) })); } catch (e) { return e.message; } };
  assert.match(await msg('[{"error":{"code":429,"message":"Quota exceeded, limit: 0","status":"RESOURCE_EXHAUSTED"}}]'), /Quota exceeded/);
  assert.match(await msg('{"error":{"message":"Throttling"}}'), /Throttling/);
  assert.match(await msg('upstream overloaded'), /upstream overloaded/);
});

test('额度或付费问题（429 且提到 quota / billing）单独成一类，不当作“繁忙”', async () => {
  const code = async (body) => { try { await collect(streamChat({ ...base, fetchImpl: sse([body], 429) })); } catch (e) { return e.code; } };
  assert.equal(await code('[{"error":{"message":"You exceeded your current quota, please check your plan and billing details."}}]'), 'quota');
  assert.equal(await code('{"error":{"message":"Too many requests"}}'), 'busy');
});

test('余额不足（402）归为额度问题', async () => {
  try { await collect(streamChat({ ...base, fetchImpl: sse(['{"error":{"message":"Insufficient Balance"}}'], 402) })); assert.fail('should throw'); }
  catch (e) { assert.equal(e.code, 'quota'); }
});

test('上游返回 200 但不是流：JSON 错误报出服务商的说明，完整的 JSON 回答照常显示', async () => {
  const reply = (body) => async () => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  await assert.rejects(collect(streamChat({ ...base, fetchImpl: reply({ error: { message: 'model not found' } }) })), (e) => e instanceof AiError && e.code === 'upstream' && /model not found/.test(e.message));
  const evs = await collect(streamChat({ ...base, fetchImpl: reply({ choices: [{ message: { content: '完整回答' }, finish_reason: 'length' }] }) }));
  assert.deepEqual(evs, [{ type: 'delta', text: '完整回答' }, { type: 'done', truncated: 'length' }]);
});
