// The Worker's side of the iOS app: cross-origin reads, the visitor's own AI key, the model catalog
// and the key check. The website's requests must behave exactly as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadContent } from '../kb/load.mjs';
import { buildRows, toSQL } from '../kb/build.mjs';
import { makeD1 } from './helpers/d1.mjs';
import { VARS } from './helpers/vars.mjs';
import { handleAi } from '../worker/ai/handler.js';
import { handleCheer } from '../worker/extras/cheer.js';
import worker from '../worker/index.js';

const db = makeD1(toSQL(buildRows(await loadContent('content'), { dates: new Map(), version: 'v', builtAt: '2026-10-23T00:00:00Z' }), await readFile('kb/schema.sql', 'utf8')));
const SITE = 'https://vet.test', APP = 'capacitor://localhost';
const env = (extra = {}) => ({ DB: db, AI_MODELS: VARS.AI_MODELS, AI_VISION: VARS.AI_VISION, ...extra });
const chat = (origin, key, body = { messages: [{ role: 'user', content: '猫尿少' }] }) => new Request(`${SITE}/api/ai/chat`, {
  method: 'POST', body: JSON.stringify(body),
  headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}), ...(key !== undefined ? { 'x-ai-key': key } : {}) },
});
// Records the upstream request and answers with a one-word stream (or the given status).
const upstream = (status = 200) => {
  const cap = { calls: [] };
  cap.fetchImpl = async (url, init) => {
    cap.calls.push({ url: String(url), auth: init?.headers?.authorization ?? init?.headers?.Authorization, body: init?.body });
    if (status !== 200) return new Response('{"error":{"message":"bad key"}}', { status });
    return new Response('data: {"choices":[{"delta":{"content":"好"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } });
  };
  return cap;
};
const silenced = async (f) => { const logs = [], orig = console.error; console.error = (...a) => logs.push(a.join(' ')); try { await f(); } finally { console.error = orig; } return logs; };

test('只读接口一律带 Access-Control-Allow-Origin: *，缓存命中时也带', async () => {
  const r = await worker.fetch(new Request(`${SITE}/api/meta`, { headers: { origin: APP } }), { DB: db }, { waitUntil() {} });
  assert.equal(r.headers.get('access-control-allow-origin'), '*');
  const prev = globalThis.caches;
  globalThis.caches = { default: { match: async () => new Response('{}', { headers: { 'cache-control': 'public, max-age=14400' } }), put: async () => {} } };
  try {
    const hit = await worker.fetch(new Request(`${SITE}/api/meta`), { DB: db }, { waitUntil() {} });
    assert.equal(hit.headers.get('access-control-allow-origin'), '*');
  } finally { globalThis.caches = prev; }
});

test('AI 接口只对本站和 App 来源回显跨域头；预检返回 204 并允许 x-ai-key', async () => {
  const pre = await worker.fetch(new Request(`${SITE}/api/ai/chat`, { method: 'OPTIONS', headers: { origin: APP, 'access-control-request-headers': 'content-type,x-ai-key' } }), env(), { waitUntil() {} });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('access-control-allow-origin'), APP);
  assert.match(pre.headers.get('access-control-allow-headers'), /x-ai-key/);
  assert.match(pre.headers.get('access-control-allow-headers'), /content-type/);
  assert.match(pre.headers.get('access-control-allow-methods'), /POST/);
  const cfg = await worker.fetch(new Request(`${SITE}/api/ai/config`, { headers: { origin: APP } }), env(), { waitUntil() {} });
  assert.equal(cfg.headers.get('access-control-allow-origin'), APP);
  assert.match(cfg.headers.get('vary') ?? '', /origin/i);
  const evil = await worker.fetch(new Request(`${SITE}/api/ai/config`, { headers: { origin: 'https://evil.example' } }), env(), { waitUntil() {} });
  assert.equal(evil.headers.get('access-control-allow-origin'), null);
});

test('App 来源：带 key 时只用这个 key；不带 key 时 401，绝不回落到服务器 key', async () => {
  const e = env({ DASHSCOPE_API_KEY: 'server-key' });
  const none = await handleAi(chat(APP), e, upstream());
  assert.equal(none.status, 401);
  const j = await none.json();
  assert.equal(j.error, 'key_required'); assert.equal(j.message, '请先在设置里填写大模型的 key。');
  const blank = await handleAi(chat(APP, '   '), e, upstream());
  assert.equal(blank.status, 401, '只有空白的 key 等于没填');
  const cap = upstream();
  const ok = await handleAi(chat(APP, '  user-key \n'), e, cap);
  assert.equal(ok.status, 200); await ok.text();
  assert.equal(cap.calls.length, 1);
  assert.equal(cap.calls[0].auth, 'Bearer user-key');
  assert.ok(!JSON.stringify(cap.calls).includes('server-key'));
  const logs = await silenced(async () => { await (await handleAi(chat(APP, 'user-key'), e, upstream(401))).text(); });
  assert.ok(logs.length && !logs.some((l) => l.includes('user-key')), logs.join('\n'));
});

test('用户 key 可以用服务器没设 key 的那家模型', async () => {
  const cap = upstream();
  const r = await handleAi(chat(APP, 'g-key', { messages: [{ role: 'user', content: '猫尿少' }], model: 'gemini/gemini-4-argon' }), env({ DASHSCOPE_API_KEY: 'server-key' }), cap);
  assert.equal(r.status, 200); await r.text();
  assert.match(cap.calls[0].url, /generativelanguage\.googleapis\.com/);
  assert.equal(cap.calls[0].auth, 'Bearer g-key');
});

test('config 带 catalog：AI_MODELS 里的全部模型，含 provider 和 vision，不受服务器 key 影响', async () => {
  const j = await (await handleAi(new Request(`${SITE}/api/ai/config`), env())).json();
  assert.equal(j.enabled, false);
  assert.equal(j.catalog.length, 7);
  assert.deepEqual({ ...j.catalog[0], label: undefined }, { id: 'qwen3.8-max', label: undefined, group: '通义千问 · 阿里云', provider: 'dashscope', vision: false });
  assert.equal(j.catalog.find((m) => m.id === 'gemini/gemini-4-argon').vision, true);
  const on = await (await handleAi(new Request(`${SITE}/api/ai/config`), env({ DASHSCOPE_API_KEY: 'k' }))).json();
  assert.ok(on.models.every((m) => m.provider === 'dashscope'), '网页的模型列表也带 provider');
});

test('check：模型列表 200 → ok；401 → auth；429 带 quota → quota；网络错误 → network；不带 key → 401', async () => {
  const check = (key, fetchImpl, provider = 'deepseek') => handleAi(new Request(`${SITE}/api/ai/check`, {
    method: 'POST', body: JSON.stringify({ provider }), headers: { 'content-type': 'application/json', origin: APP, ...(key ? { 'x-ai-key': key } : {}) },
  }), env(), { fetchImpl });
  const seen = [];
  const ok = await (await check('k1', async (u, i) => { seen.push([String(u), i?.headers?.authorization]); return new Response('{"data":[]}'); })).json();
  assert.deepEqual(ok, { ok: true });
  assert.deepEqual(seen[0], ['https://api.deepseek.com/models', 'Bearer k1']);
  assert.deepEqual(await (await check('k1', async () => new Response('{}', { status: 401 }))).json(), { ok: false, code: 'auth' });
  assert.deepEqual(await (await check('k1', async () => new Response('{"error":{"message":"insufficient quota"}}', { status: 429 }))).json(), { ok: false, code: 'quota' });
  assert.deepEqual(await (await check('k1', async () => { throw new TypeError('fetch failed'); })).json(), { ok: false, code: 'network' });
  assert.equal((await check(undefined, async () => new Response('{}'))).status, 401);
  assert.equal((await check('k1', async () => new Response('{}'), 'nope')).status, 400);
});

test('check：服务商没有模型列表接口（404）时，用一次 1 个 token 的对话来测', async () => {
  const calls = [];
  const r = await (await handleAi(new Request(`${SITE}/api/ai/check`, {
    method: 'POST', body: JSON.stringify({ provider: 'dashscope' }), headers: { 'content-type': 'application/json', origin: APP, 'x-ai-key': 'k' },
  }), env(), { fetchImpl: async (u, i) => { calls.push([String(u), i?.body]); return calls.length === 1 ? new Response('', { status: 404 }) : new Response('{"choices":[{"message":{"content":"好"}}]}'); } })).json();
  assert.deepEqual(r, { ok: true });
  assert.match(calls[1][0], /\/chat\/completions$/);
  assert.equal(JSON.parse(calls[1][1]).max_tokens, 1);
});

test('Gemini 用 400 说 key 无效：测试连接和提问都当作 key 无效（auth），别的 400 照旧', async () => {
  const geminiBad = async () => new Response('[{"error":{"code":400,"message":"API key not valid. Please pass a valid API key.","status":"INVALID_ARGUMENT"}}]', { status: 400 });
  const checked = await (await handleAi(new Request(`${SITE}/api/ai/check`, {
    method: 'POST', body: JSON.stringify({ provider: 'gemini' }), headers: { 'content-type': 'application/json', origin: APP, 'x-ai-key': 'bad' },
  }), env(), { fetchImpl: geminiBad })).json();
  assert.deepEqual(checked, { ok: false, code: 'auth' });
  const sse = async (fetchImpl) => { let text = ''; await silenced(async () => { text = await (await handleAi(chat(APP, 'bad', { messages: [{ role: 'user', content: '猫尿少' }], model: 'gemini/gemini-4-argon' }), env(), { fetchImpl })).text(); }); return text; };
  assert.match(await sse(geminiBad), /event: error\ndata: \{"code":"auth"/);
  assert.match(await sse(async () => new Response('{"error":{"message":"Invalid value at messages[0]"}}', { status: 400 })), /"code":"bad_request"/);
});

test('彩蛋接口：App 来源不带 key → 401（页面改用本地两段）；带 key 时用它调用通义千问', async () => {
  const req = (key) => new Request(`${SITE}/api/ai/cheer`, { method: 'POST', body: '{}', headers: { 'content-type': 'application/json', origin: APP, ...(key ? { 'x-ai-key': key } : {}) } });
  assert.equal((await handleCheer(req(), env({ DASHSCOPE_API_KEY: 'server-key' }))).status, 401);
  const auths = [];
  const fetchImpl = async (u, i) => { auths.push(i.headers.authorization); return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: JSON.parse(i.body).messages[0].content.includes('JSON') ? '{"quote":"凡是过去，皆为序章。","author":"莎士比亚","book":"暴风雨"}' : '你很好。' } }] })}\n\ndata: [DONE]\n\n`); };
  const r = await handleCheer(req('my-key'), env({ DASHSCOPE_API_KEY: 'server-key' }), { fetchImpl, random: () => 0.1 });
  assert.equal(r.status, 200);
  assert.ok(auths.length && auths.every((a) => a === 'Bearer my-key'), auths.join());
});

test('网页的请求行为不变：本站来源、不带 key 时照旧用服务器 key', async () => {
  const cap = upstream();
  const r = await handleAi(chat(SITE), env({ DASHSCOPE_API_KEY: 'server-key' }), cap);
  assert.equal(r.status, 200); await r.text();
  assert.equal(cap.calls[0].auth, 'Bearer server-key');
  assert.equal((await handleAi(chat('https://evil.example'), env({ DASHSCOPE_API_KEY: 'server-key' }), cap)).status, 403);
});
