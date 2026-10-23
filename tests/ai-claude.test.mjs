// Claude (Anthropic) as a 病例助手 provider: the website with the server's ANTHROPIC_API_KEY, the iOS
// app with the visitor's own key. Calls go through the official SDK (@anthropic-ai/sdk); these tests
// stand in for the network with fetchImpl and Anthropic's own SSE event format.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadContent } from '../kb/load.mjs';
import { buildRows, toSQL } from '../kb/build.mjs';
import { makeD1 } from './helpers/d1.mjs';
import { handleAi } from '../worker/ai/handler.js';
import { PROVIDERS, providerOf, upstreamId, parseModels } from '../worker/ai/models.js';
import { toClaude, streamClaude } from '../worker/ai/claude.js';
import { VARS } from './helpers/vars.mjs';

const db = makeD1(toSQL(buildRows(await loadContent('content'), { dates: new Map(), version: 'v', builtAt: '2026-10-19T00:00:00Z' }), await readFile('kb/schema.sql', 'utf8')));
const ORIGIN = 'https://vet.test';
const post = (body, headers = {}) => new Request(`${ORIGIN}/api/ai/chat`, { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN, ...headers }, body: JSON.stringify(body) });
const events = (text) => text.split('\n\n').filter(Boolean).map((b) => ({ event: b.match(/^event: (.+)$/m)?.[1], data: JSON.parse(b.match(/^data: (.+)$/m)?.[1] ?? 'null') }));
const sse = (evs) => new Response(evs.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
const MSG = { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 0 } };
const answer = (text, stop = 'end_turn') => [
  { type: 'message_start', message: MSG },
  { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: '' } },
  { type: 'content_block_stop', index: 0 },
  { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } },
  { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text } },
  { type: 'content_block_stop', index: 1 },
  { type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 5 } },
  { type: 'message_stop' },
];
const collect = async (it) => { const out = []; for await (const e of it) out.push(e); return out; };
// The key as the SDK sends it (x-api-key, or Authorization: Bearer in current SDKs).
const sentKey = (init) => { const h = new Headers(init.headers); return h.get('x-api-key') ?? h.get('authorization')?.replace(/^Bearer /, '') ?? null; };

test('Claude 是第四个平台：模型 id 以 anthropic/ 开头，密钥 ANTHROPIC_API_KEY；默认模型清单里有 Claude Opus 5.5，能看图', () => {
  assert.equal(providerOf('anthropic/claude-opus-5-5'), 'anthropic');
  assert.equal(upstreamId('anthropic/claude-opus-5-5'), 'claude-opus-5-5');
  assert.equal(PROVIDERS.anthropic.keyVar, 'ANTHROPIC_API_KEY');
  assert.equal(PROVIDERS.anthropic.group, 'Claude · Anthropic');
  assert.ok(parseModels(VARS.AI_MODELS).some((m) => m.id === 'anthropic/claude-opus-5-5'));
  assert.ok(VARS.AI_VISION.split(',').includes('anthropic/claude-opus-5-5'));
  assert.equal(parseModels(VARS.AI_MODELS)[0].id, 'qwen3.8-max', '网站的默认模型不变');
});

test('Claude 有两个模型：Opus 5.5 在前，Fable 5.1（最强，较贵）在后，都能看图；网站开通 Claude 后两个都出现', async () => {
  const ids = parseModels(VARS.AI_MODELS).map((m) => m.id).filter((id) => id.startsWith('anthropic/'));
  assert.deepEqual(ids, ['anthropic/claude-opus-5-5', 'anthropic/claude-fable-5-1']);
  assert.ok(VARS.AI_VISION.split(',').includes('anthropic/claude-fable-5-1'));
  const env = { DB: db, AI_MODELS: VARS.AI_MODELS, AI_VISION: VARS.AI_VISION, ANTHROPIC_API_KEY: 'server-key' };
  const cfg = await (await handleAi(new Request(`${ORIGIN}/api/ai/config`), env)).json();
  assert.deepEqual(cfg.models.map((m) => m.id), ['anthropic/claude-opus-5-5', 'anthropic/claude-fable-5-1']);
  let init;
  const fetchImpl = async (u, i) => { init = i; return sse(answer('好')); };
  await (await handleAi(post({ messages: [{ role: 'user', content: '猫' }], model: 'anthropic/claude-fable-5-1', think: true }), env, { fetchImpl })).text();
  const body = JSON.parse(init.body);
  assert.equal(body.model, 'claude-fable-5-1');
  assert.deepEqual(body.thinking, { type: 'adaptive' }, 'Fable 5.1 只接受自适应思考（disabled 或 budget_tokens 会 400）');
  assert.equal(body.output_config.effort, 'high');
  assert.equal(body.fallbacks, 'default');
});

test('消息换成 Anthropic 的格式：系统提示单独放，照片（data URL）换成 base64 图片块', () => {
  const { system, messages } = toClaude([
    { role: 'system', content: '规则' },
    { role: 'user', content: [{ type: 'text', text: '病例' }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAAA' } }] },
    { role: 'assistant', content: '回答' },
    { role: 'user', content: '追问' },
  ]);
  assert.equal(system, '规则');
  assert.deepEqual(messages[0].content, [{ type: 'text', text: '病例' }, { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' } }]);
  assert.deepEqual(messages.slice(1), [{ role: 'assistant', content: '回答' }, { role: 'user', content: '追问' }]);
});

test('流式回答：思考开始时报一次 thinking，正文逐段给出；请求用自适应思考、深度思考时 effort 高，带拒答时的服务端备用模型和缓存', async () => {
  let url, init;
  const fetchImpl = async (u, i) => { url = String(u); init = i; return sse(answer('猫呕吐需要先排除…')); };
  const out = await collect(streamClaude({ key: 'sk-test', model: 'claude-opus-5-5', messages: [{ role: 'system', content: '规则' }, { role: 'user', content: '猫呕吐' }], think: true, fetchImpl }));
  assert.deepEqual(out, [{ type: 'thinking' }, { type: 'delta', text: '猫呕吐需要先排除…' }, { type: 'done' }]);
  assert.equal(url, 'https://api.anthropic.com/v1/messages?beta=true');
  const h = new Headers(init.headers);
  assert.equal(sentKey(init), 'sk-test');
  assert.match(h.get('anthropic-beta'), /server-side-fallback-2026-07-01/);
  const body = JSON.parse(init.body);
  assert.equal(body.model, 'claude-opus-5-5'); assert.equal(body.stream, true); assert.equal(body.system, '规则');
  assert.deepEqual(body.thinking, { type: 'adaptive' });
  assert.equal(body.output_config.effort, 'high');
  assert.equal(body.fallbacks, 'default');
  assert.deepEqual(body.cache_control, { type: 'ephemeral' });
  assert.ok(body.max_tokens >= 16000, '思考也算在输出里，额度不能太小');
  await collect(streamClaude({ key: 'k', model: 'claude-opus-5-5', messages: [{ role: 'user', content: '猫' }], think: false, fetchImpl }));
  assert.equal(JSON.parse(init.body).output_config.effort, 'low', '不开深度思考时快一些');
});

test('回答被截断或被拒：max_tokens 记为 length，refusal 记为 content_filter', async () => {
  const cut = await collect(streamClaude({ key: 'k', model: 'm', messages: [{ role: 'user', content: '猫' }], fetchImpl: async () => sse(answer('一半', 'max_tokens')) }));
  assert.deepEqual(cut.at(-1), { type: 'done', truncated: 'length' });
  const refused = await collect(streamClaude({ key: 'k', model: 'm', messages: [{ role: 'user', content: '猫' }], fetchImpl: async () => sse(answer('', 'refusal')) }));
  assert.deepEqual(refused.at(-1), { type: 'done', truncated: 'content_filter' });
});

test('出错时换成站内统一的错误码：401 密钥无效，429 繁忙，余额不足是额度问题；不重试，免得用户多等', async () => {
  const fail = (status, message) => async () => new Response(JSON.stringify({ type: 'error', error: { type: 'x', message } }), { status, headers: { 'content-type': 'application/json' } });
  const codeOf = async (f) => { try { await collect(streamClaude({ key: 'k', model: 'm', messages: [{ role: 'user', content: '猫' }], fetchImpl: f })); return null; } catch (e) { return e.code; } };
  assert.equal(await codeOf(fail(401, 'invalid x-api-key')), 'auth');
  assert.equal(await codeOf(fail(403, 'forbidden')), 'auth');
  assert.equal(await codeOf(fail(429, 'rate limited')), 'busy');
  assert.equal(await codeOf(fail(400, 'Your credit balance is too low to access the Anthropic API.')), 'quota');
  let calls = 0;
  await codeOf(async () => { calls++; return new Response('{}', { status: 529 }); });
  assert.equal(calls, 1);
});

test('网站：服务器设了 ANTHROPIC_API_KEY 才出现 Claude；病例助手的问题经 Claude 回答，照片一起发', async () => {
  const env = { DB: db, AI_MODELS: VARS.AI_MODELS, AI_VISION: VARS.AI_VISION, ANTHROPIC_API_KEY: 'server-key' };
  const cfg = await (await handleAi(new Request(`${ORIGIN}/api/ai/config`), env)).json();
  assert.deepEqual(cfg.models.map((m) => m.id), ['anthropic/claude-opus-5-5', 'anthropic/claude-fable-5-1']);
  assert.equal(cfg.models[0].group, 'Claude · Anthropic'); assert.equal(cfg.models[0].vision, true);
  const off = await (await handleAi(new Request(`${ORIGIN}/api/ai/config`), { ...env, ANTHROPIC_API_KEY: undefined })).json();
  assert.ok(!off.models.some((m) => m.provider === 'anthropic'));
  let init;
  const fetchImpl = async (u, i) => { init = i; return sse(answer('好')); };
  const photo = 'data:image/png;base64,iVBORw0KGgo=';
  const evs = events(await (await handleAi(post({ messages: [{ role: 'user', content: '猫皮肤红' }], model: 'anthropic/claude-opus-5-5', images: [photo] }), env, { fetchImpl })).text());
  assert.deepEqual(evs.map((e) => e.event), ['meta', 'thinking', 'delta', 'done']);
  assert.equal(sentKey(init), 'server-key');
  const body = JSON.parse(init.body);
  assert.ok(body.system.includes('宠医图谱'));
  assert.deepEqual(body.messages[0].content.find((p) => p.type === 'image'), { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo=' } });
});

test('App：用访客自己的 Claude key（不用服务器的）；“测试连接”查模型列表，不产生对话费用', async () => {
  const env = { DB: db, AI_MODELS: VARS.AI_MODELS, AI_VISION: VARS.AI_VISION, ANTHROPIC_API_KEY: 'server-key' };
  let init;
  const fetchImpl = async (u, i) => { init = i; return sse(answer('好')); };
  await (await handleAi(post({ messages: [{ role: 'user', content: '猫' }], model: 'anthropic/claude-opus-5-5' }, { 'x-ai-key': 'visitor-key' }), env, { fetchImpl })).text();
  assert.equal(sentKey(init), 'visitor-key');
  let url;
  const check = async (key, status) => {
    const f = async (u, i) => { url = String(u); init = i; return new Response(JSON.stringify(status === 200 ? { data: [], has_more: false, first_id: null, last_id: null } : { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }), { status, headers: { 'content-type': 'application/json' } }); };
    return (await handleAi(new Request(`${ORIGIN}/api/ai/check`, { method: 'POST', headers: { origin: ORIGIN, 'x-ai-key': key, 'content-type': 'application/json' }, body: JSON.stringify({ provider: 'anthropic' }) }), env, { fetchImpl: f })).json();
  };
  assert.deepEqual(await check('good', 200), { ok: true });
  assert.match(url, /^https:\/\/api\.anthropic\.com\/v1\/models/);
  assert.equal(sentKey(init), 'good');
  assert.deepEqual(await check('bad', 401), { ok: false, code: 'auth' });
});

test('App 设置里多一行 Claude 的 key', async () => {
  const { PROVIDERS_UI } = await import('../src/app/settings-model.js');
  assert.deepEqual(PROVIDERS_UI.find((p) => p.id === 'anthropic'), { id: 'anthropic', name: 'Anthropic Claude' });
});

test('Claude 的 key 没绑定工作区（Anthropic 回 400 要求工作区）：说清楚是这个原因、怎么办，不说成“密钥无效”', async () => {
  const scoped = async () => new Response(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'This API key is not scoped to a workspace, so this request must include the anthropic-workspace-id header with the ID of the workspace to use. Add the header, or use an API key that is scoped to a workspace.' } }), { status: 400, headers: { 'content-type': 'application/json' } });
  let code = null;
  try { await collect(streamClaude({ key: 'k', model: 'm', messages: [{ role: 'user', content: '猫' }], fetchImpl: scoped })); } catch (e) { code = e.code; }
  assert.equal(code, 'workspace');
  const env = { DB: db, AI_MODELS: VARS.AI_MODELS, AI_VISION: VARS.AI_VISION, ANTHROPIC_API_KEY: 'org-key' };
  const evs = events(await (await handleAi(post({ messages: [{ role: 'user', content: '猫' }], model: 'anthropic/claude-opus-5-5' }), env, { fetchImpl: scoped })).text());
  assert.equal(evs.at(-1).data.code, 'workspace');
  assert.match(evs.at(-1).data.message, /工作区/);
  const check = await (await handleAi(new Request(`${ORIGIN}/api/ai/check`, { method: 'POST', headers: { origin: ORIGIN, 'x-ai-key': 'org-key', 'content-type': 'application/json' }, body: JSON.stringify({ provider: 'anthropic' }) }), env, { fetchImpl: scoped })).json();
  assert.deepEqual(check, { ok: false, code: 'workspace' });
  const { checkText } = await import('../src/app/settings-model.js');
  assert.match(checkText(check), /工作区/);
});
