import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadContent } from '../kb/load.mjs';
import { buildRows, toSQL } from '../kb/build.mjs';
import { makeD1 } from './helpers/d1.mjs';
import { handleAi as handleChat } from '../worker/ai/handler.js';
import { handleCheer } from '../worker/extras/cheer.js';
import worker from '../worker/index.js';
import { VARS } from './helpers/vars.mjs';

// The deployed configuration's model list (wrangler.toml is its only source), unless a test sets its own.
const withVars = (env) => ({ AI_MODELS: VARS.AI_MODELS, ...env });
const handleAi = (request, env, deps) => handleChat(request, withVars(env), deps);

const db = makeD1(toSQL(buildRows(await loadContent('content'), { dates: new Map(), version: 'v', builtAt: '2026-10-19T00:00:00Z' }), await readFile('kb/schema.sql', 'utf8')));
const ORIGIN = 'https://vet.test';
const post = (body, origin = ORIGIN) => new Request(`${ORIGIN}/api/ai/chat`, { method: 'POST', headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}) }, body: JSON.stringify(body) });
const ask = (content) => ({ messages: [{ role: 'user', content }] });
const events = (text) => text.split('\n\n').filter(Boolean).map((b) => {
  const ev = b.match(/^event: (.+)$/m)?.[1], data = b.match(/^data: (.+)$/m)?.[1];
  return { event: ev, data: data ? JSON.parse(data) : null };
});
const SECRET = 'test-secret-value';

test('config：没有密钥时未开通；有密钥时开通，默认最新旗舰', async () => {
  const off = await (await handleAi(new Request(`${ORIGIN}/api/ai/config`), { DB: db })).json();
  assert.equal(off.enabled, false);
  const r = await handleAi(new Request(`${ORIGIN}/api/ai/config`), { DB: db, DASHSCOPE_API_KEY: SECRET });
  const on = await r.json();
  assert.equal(on.enabled, true); assert.equal(on.models[0].id, 'qwen3.8-max'); assert.equal(on.default, 'qwen3.8-max');
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.ok(!JSON.stringify(on).includes(SECRET));
});

test('chat：来源、长度、未开通的检查', async () => {
  const env = { DB: db, DASHSCOPE_API_KEY: SECRET };
  assert.equal((await handleAi(post(ask('猫尿少'), 'https://evil.example'), env)).status, 403);
  assert.equal((await handleAi(post(ask('猫尿少'), null), env)).status, 403);
  const long = await handleAi(post(ask('猫'.repeat(2001))), env);
  assert.equal(long.status, 400); assert.equal((await long.json()).error, 'too_long');
  assert.equal((await handleAi(post({ messages: [] }), env)).status, 400);
  assert.equal((await handleAi(post(ask('猫尿少')), { DB: db })).status, 503);
});

test('chat（模拟）：先发参考条目，最后 done，不含密钥', async () => {
  const r = await handleAi(post(ask('3岁公猫一天多次蹲猫砂盆，尿很少')), { DB: db, AI_MOCK: '1', AI_MOCK_DELAY: '0' });
  assert.match(r.headers.get('content-type'), /text\/event-stream/);
  const text = await r.text(), evs = events(text);
  assert.equal(evs[0].event, 'meta');
  assert.ok(evs[0].data.refs.length > 0 && evs[0].data.refs.some((x) => x.id === 'fic'));
  assert.ok(['id', 'type', 'name', 'urgency', 'species', 'summary'].every((k) => k in evs[0].data.refs[0]));
  assert.ok(evs.some((e) => e.event === 'delta'));
  assert.equal(evs.at(-1).event, 'done');
  assert.ok(!/DASHSCOPE|test-secret/.test(text));
});

test('chat：上游密钥无效 → error 事件（auth），请求里带模型与思考开关', async () => {
  let sent;
  const fetchImpl = async (url, init) => { sent = JSON.parse(init.body); return new Response('{"error":{"message":"bad key"}}', { status: 401 }); };
  const r = await handleAi(post({ ...ask('猫甲亢和慢性肾病怎么区分'), model: 'qwen3.8-flash', think: true }), { DB: db, DASHSCOPE_API_KEY: SECRET }, { fetchImpl });
  const evs = events(await r.text());
  assert.equal(evs[0].event, 'meta'); assert.equal(evs[0].data.model, 'qwen3.8-flash');
  assert.deepEqual(evs.at(-1), { event: 'error', data: { code: 'auth', message: evs.at(-1).data.message } });
  assert.ok(evs.at(-1).data.message.length > 4);
  assert.equal(sent.enable_thinking, true);
  assert.ok(sent.messages.at(-1).content.includes('【本站资料】'));
});

test('chat：未知模型回落到默认模型', async () => {
  let sent;
  const fetchImpl = async (url, init) => { sent = JSON.parse(init.body); return new Response('', { status: 500 }); };
  await (await handleAi(post({ ...ask('猫呕吐'), model: 'gpt-x' }), { DB: db, DASHSCOPE_API_KEY: SECRET }, { fetchImpl })).text();
  assert.equal(sent.model, 'qwen3.8-max');
});

test('Worker：/api/ai/chat 走 AI 接口，不进缓存', async () => {
  let puts = 0;
  const prev = globalThis.caches;
  globalThis.caches = { default: { match: async () => undefined, put: async () => { puts++; } } };
  try {
    const r = await worker.fetch(post(ask('猫尿少')), withVars({ DB: db, AI_MOCK: '1', AI_MOCK_DELAY: '0' }), { waitUntil() {} });
    assert.match(r.headers.get('content-type'), /text\/event-stream/);
    await r.text();
    const c = await worker.fetch(new Request(`${ORIGIN}/api/ai/config`), withVars({ DB: db }), { waitUntil() {} });
    assert.equal(c.headers.get('cache-control'), 'no-store');
    assert.equal(puts, 0);
  } finally { globalThis.caches = prev; }
});

test('Gemini：只有设置了 GEMINI_API_KEY 才出现；走谷歌的兼容接口，带自己的思考参数', async () => {
  const both = { DB: db, DASHSCOPE_API_KEY: SECRET, GEMINI_API_KEY: 'g-secret', AI_MODELS: 'qwen3.8-max:Qwen,gemini/gemini-4-argon:Gemini 4 Argon' };
  const c1 = await (await handleAi(new Request(`${ORIGIN}/api/ai/config`), { ...both, GEMINI_API_KEY: undefined })).json();
  assert.deepEqual(c1.models.map((m) => m.id), ['qwen3.8-max']);
  const c2 = await (await handleAi(new Request(`${ORIGIN}/api/ai/config`), both)).json();
  assert.deepEqual(c2.models.map((m) => m.id), ['qwen3.8-max', 'gemini/gemini-4-argon']);
  const c3 = await (await handleAi(new Request(`${ORIGIN}/api/ai/config`), { ...both, DASHSCOPE_API_KEY: undefined })).json();
  assert.equal(c3.default, 'gemini/gemini-4-argon');
  let url, init;
  const fetchImpl = async (u, i) => { url = u; init = i; return new Response('data: [DONE]\n\n', { status: 200 }); };
  await (await handleAi(post({ ...ask('猫呕吐'), model: 'gemini/gemini-4-argon', think: true }), both, { fetchImpl })).text();
  assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
  assert.equal(init.headers.authorization, 'Bearer g-secret');
  const body = JSON.parse(init.body);
  assert.equal(body.model, 'gemini-4-argon'); assert.equal(body.reasoning_effort, 'high'); assert.equal(body.enable_thinking, undefined);
});

test('追问：之前的长回答或空回答不再导致 400；历史截断后不以 assistant 开头', async () => {
  let sent;
  const fetchImpl = async (u, i) => { sent = JSON.parse(i.body); return new Response('data: {"choices":[{"delta":{"content":"好"}}]}\n\ndata: [DONE]\n\n'); };
  const env = { DB: db, DASHSCOPE_API_KEY: SECRET };
  const msgs = [{ role: 'user', content: '猫尿少' }, { role: 'assistant', content: '长'.repeat(2300) }, { role: 'user', content: '再问' }, { role: 'assistant', content: '\n\n' }, { role: 'user', content: '那检查呢' }];
  const r = await handleAi(post({ messages: msgs }), env, { fetchImpl });
  assert.equal(r.status, 200);
  assert.equal(events(await r.text()).at(-1).event, 'done');
  const hist = sent.messages.slice(1);
  assert.ok(hist.every((m) => m.content.trim()), '空回答被丢掉');
  assert.ok(hist.filter((m) => m.role === 'assistant').every((m) => m.content.length <= 4000));
  const many = Array.from({ length: 13 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `m${i}` }));
  await (await handleAi(post({ messages: many }), env, { fetchImpl })).text();
  assert.equal(sent.messages[1].role, 'user');
});

test('回答被截断时 done 事件带 truncated；正常结束时 done 为空对象', async () => {
  const env = { DB: db, DASHSCOPE_API_KEY: SECRET };
  const upstream = (reason) => async () => new Response(`data: {"choices":[{"delta":{"content":"半句"}}]}\n\ndata: {"choices":[{"delta":{},"finish_reason":"${reason}"}]}\n\ndata: [DONE]\n\n`);
  for (const reason of ['length', 'content_filter']) {
    const evs = events(await (await handleAi(post(ask('猫呕吐')), env, { fetchImpl: upstream(reason) })).text());
    assert.deepEqual(evs.at(-1), { event: 'done', data: { truncated: reason } });
  }
  const ok = events(await (await handleAi(post(ask('猫呕吐')), env, { fetchImpl: upstream('stop') })).text());
  assert.deepEqual(ok.at(-1), { event: 'done', data: {} });
});

test('模型只思考、没有给出回答时，报错而不是显示空白的“完成”', async () => {
  const fetchImpl = async () => new Response('data: {"choices":[{"delta":{"reasoning_content":"想"}}]}\n\ndata: [DONE]\n\n');
  const evs = events(await (await handleAi(post(ask('猫呕吐')), { DB: db, DASHSCOPE_API_KEY: SECRET }, { fetchImpl })).text());
  assert.equal(evs.at(-1).event, 'error'); assert.equal(evs.at(-1).data.code, 'empty');
});

test('上游出错时只记录错误码、状态和服务商的说明，不记录问题内容和密钥', async () => {
  const logs = [], orig = console.error;
  console.error = (...a) => logs.push(a.map(String).join(' '));
  try {
    const fetchImpl = async () => new Response('{"error":{"message":"Quota exceeded for model, limit: 0"}}', { status: 429 });
    await (await handleAi(post(ask('秘密病例内容')), { DB: db, DASHSCOPE_API_KEY: SECRET }, { fetchImpl })).text();
  } finally { console.error = orig; }
  const line = logs.join('\n');
  assert.ok(line.includes('quota') && line.includes('429') && line.includes('Quota exceeded'), line);
  assert.ok(!line.includes('秘密病例内容') && !line.includes(SECRET));
});

test('额度不足时提示开通付费或换模型', async () => {
  const fetchImpl = async () => new Response('[{"error":{"message":"You exceeded your current quota, please check your plan and billing details."}}]', { status: 429 });
  const evs = events(await (await handleAi(post(ask('猫呕吐')), { DB: db, DASHSCOPE_API_KEY: SECRET }, { fetchImpl })).text());
  assert.equal(evs.at(-1).data.code, 'quota'); assert.match(evs.at(-1).data.message, /付费|额度/);
});

test('DeepSeek：设置 DEEPSEEK_API_KEY 后出现最新模型；走官方兼容接口，用 thinking 参数开关思考', async () => {
  const env = { DB: db, DEEPSEEK_API_KEY: 'd-secret', AI_MODELS: 'qwen3.8-max:Qwen,deepseek/deepseek-flash:DeepSeek V4.1 Flash,deepseek/deepseek-v4-pro:DeepSeek V4 Pro' };
  const cfg = await (await handleAi(new Request(`${ORIGIN}/api/ai/config`), env)).json();
  assert.deepEqual(cfg.models.map((m) => m.id), ['deepseek/deepseek-flash', 'deepseek/deepseek-v4-pro']);
  let url, init;
  const fetchImpl = async (u, i) => { url = u; init = i; return new Response('data: {"choices":[{"delta":{"content":"好"}}]}\n\ndata: [DONE]\n\n'); };
  await (await handleAi(post({ ...ask('猫呕吐'), model: 'deepseek/deepseek-flash' }), env, { fetchImpl })).text();
  assert.equal(url, 'https://api.deepseek.com/chat/completions');
  assert.equal(init.headers.authorization, 'Bearer d-secret');
  let body = JSON.parse(init.body);
  assert.equal(body.model, 'deepseek-flash'); assert.deepEqual(body.thinking, { type: 'disabled' }); assert.equal(body.enable_thinking, undefined);
  await (await handleAi(post({ ...ask('猫呕吐'), model: 'deepseek/deepseek-flash', think: true }), env, { fetchImpl })).text();
  body = JSON.parse(init.body);
  assert.deepEqual(body.thinking, { type: 'enabled' }); assert.equal(body.reasoning_effort, 'high');
  assert.ok(body.max_tokens >= 8000, '深度思考时思考过程也占回答长度，额度要放宽');
});

test('config：每个模型带上所属平台，便于按平台分组显示', async () => {
  const env = { DB: db, DASHSCOPE_API_KEY: SECRET, GEMINI_API_KEY: 'g', DEEPSEEK_API_KEY: 'd' };
  const { models } = await (await handleAi(new Request(`${ORIGIN}/api/ai/config`), env)).json();
  const groupOf = (id) => models.find((m) => m.id === id)?.group;
  assert.equal(groupOf('qwen3.8-max'), '通义千问 · 阿里云');
  assert.equal(groupOf('gemini/gemini-4-argon'), 'Gemini · Google');
  assert.equal(groupOf('deepseek/deepseek-flash'), 'DeepSeek');
});

test('Worker：AI 接口内部出错时返回 JSON 500，而不是 Cloudflare 的错误页', async () => {
  const broken = new Proxy({}, { get() { throw new Error('bad env'); } }); // any unexpected failure inside the handler
  const orig = console.error; console.error = () => {};
  try {
    const r = await worker.fetch(post(ask('猫尿少')), broken, { waitUntil() {} });
    assert.equal(r.status, 500); assert.deepEqual(await r.json(), { error: 'server_error' });
  } finally { console.error = orig; }
});

test('参考条目的概述把 [[id]] 换成条目名称，不露出 id', async () => {
  const evs = events(await (await handleAi(post(ask('犬细菌性膀胱炎 尿频 尿血')), { DB: db, AI_MOCK: '1', AI_MOCK_DELAY: '0' })).text());
  const refs = evs[0].data.refs;
  assert.ok(refs.length && refs.every((r) => !/\[\[|\]\]/.test(r.summary)));
  const uti = refs.find((r) => r.id === 'uti');
  if (uti) assert.ok(!/见 fic/.test(uti.summary), uti.summary);
});

test('失败或中断的问题留下连续两条 user 消息时，合并成一条再发给模型', async () => {
  let sent;
  const fetchImpl = async (u, i) => { sent = JSON.parse(i.body); return new Response('data: {"choices":[{"delta":{"content":"好"}}]}\n\ndata: [DONE]\n\n'); };
  await (await handleAi(post({ messages: [{ role: 'user', content: '猫尿少' }, { role: 'user', content: '还呕吐' }] }), { DB: db, DASHSCOPE_API_KEY: SECRET }, { fetchImpl })).text();
  const roles = sent.messages.map((m) => m.role);
  assert.deepEqual(roles, ['system', 'user']);
  assert.ok(sent.messages[1].content.includes('猫尿少') && sent.messages[1].content.includes('还呕吐'));
});

test('chat：localhost 来源只在本地开发（npm run dev 设置 LOCAL_DEV）时接受，线上拒绝', async () => {
  const env = { DB: db, AI_MOCK: '1', AI_MOCK_DELAY: '0' };
  assert.equal((await handleAi(post(ask('猫尿少'), 'http://localhost:5173'), env)).status, 403);
  // wrangler dev rewrites the request URL to the route's host, so only the flag can tell local from live.
  assert.equal((await handleAi(post(ask('猫尿少'), 'http://localhost:5173'), { ...env, LOCAL_DEV: '1' })).status, 200);
  assert.equal((await handleAi(post(ask('猫尿少'), 'https://evil.example'), { ...env, LOCAL_DEV: '1' })).status, 403);
});

test('npm run dev 给本地 Worker 设置 LOCAL_DEV；wrangler.toml 的线上变量里没有它', async () => {
  assert.match(await readFile('tools/dev.mjs', 'utf8'), /'--var', 'LOCAL_DEV:1'/);
  assert.doesNotMatch(await readFile('wrangler.toml', 'utf8'), /LOCAL_DEV/);
});

test('chat：请求体过大（413）或消息条数过多（400）时直接拒绝，不解析', async () => {
  const env = { DB: db, AI_MOCK: '1', AI_MOCK_DELAY: '0' };
  const big = await handleAi(post({ messages: [{ role: 'user', content: '问' }], pad: 'x'.repeat(300_000) }), env);
  assert.equal(big.status, 413); assert.equal((await big.json()).error, 'too_large');
  const many = Array.from({ length: 101 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: '问' }));
  const r = await handleAi(post({ messages: many }), env);
  assert.equal(r.status, 400); assert.equal((await r.json()).error, 'too_many');
});

test('知识库（D1）出错时照常回答，只是没有参考条目', async () => {
  const broken = { prepare() { throw new Error('D1 down'); } };
  const errors = [], orig = console.error;
  console.error = (...a) => errors.push(a.join(' '));
  try {
    const r = await handleAi(post(ask('猫尿少')), { DB: broken, AI_MOCK: '1', AI_MOCK_DELAY: '0' });
    assert.equal(r.status, 200);
    const evs = events(await r.text());
    assert.deepEqual(evs[0], { event: 'meta', data: { model: evs[0].data.model, refs: [] } });
    assert.equal(evs.at(-1).event, 'done');
  } finally { console.error = orig; }
  assert.ok(errors.some((e) => e.includes('ai_retrieve')), errors.join('\n'));
});

test('追问时模型收到病例卡：第一问一直在最前面，最近两轮回答也在', async () => {
  let sent;
  const fetchImpl = async (u, i) => { sent = JSON.parse(i.body); return new Response('data: {"choices":[{"delta":{"content":"好"}}]}\n\ndata: [DONE]\n\n'); };
  const msgs = [{ role: 'user', content: '3岁公猫，耳廓发红' }, { role: 'assistant', content: 'A1' }, { role: 'user', content: '两周了' }, { role: 'assistant', content: 'A2' }, { role: 'user', content: '有黑色分泌物' }, { role: 'assistant', content: 'A3' }, { role: 'user', content: '那要做什么检查' }];
  await (await handleAi(post({ messages: msgs }), { DB: db, DASHSCOPE_API_KEY: SECRET }, { fetchImpl })).text();
  const hist = sent.messages.slice(1);
  assert.ok(hist[0].content.startsWith('【病例卡】\n病例描述：3岁公猫，耳廓发红'), hist[0].content);
  const text = hist.map((m) => m.content).join('\n');
  assert.ok(text.includes('A2') && text.includes('A3') && !text.includes('A1'), text);
  assert.ok(hist.at(-1).content.includes('【本站资料】') && hist.at(-1).content.endsWith('那要做什么检查'));
});

test('模拟回答（本地开发）里有一行剂量，用来检查页面上的剂量标记', async () => {
  const { doseIn } = await import('../src/kb/dose.js');
  const evs = events(await (await handleAi(post(ask('猫耳朵红')), { DB: db, AI_MOCK: '1', AI_MOCK_DELAY: '0' })).text());
  const text = evs.filter((e) => e.event === 'delta').map((e) => e.data.t).join('');
  assert.ok(doseIn(text), text);
});

// A photo as the page sends it: a base64 data URL of `bytes` decoded bytes.
const photo = (bytes = 2000, type = 'jpeg') => `data:image/${type};base64,${Buffer.alloc(bytes, 7).toString('base64')}`;
const VISION = { DB: db, DASHSCOPE_API_KEY: SECRET, GEMINI_API_KEY: SECRET, AI_VISION: 'gemini/gemini-4-argon' };
const capture = () => {
  const cap = { body: null };
  cap.fetchImpl = async (u, i) => { cap.body = JSON.parse(i.body); return new Response('data: {"choices":[{"delta":{"content":"好"}}]}\n\ndata: [DONE]\n\n'); };
  return cap;
};

test('config：每个模型带 vision 标记（AI_VISION 列出的才是 true）', async () => {
  const j = await (await handleAi(new Request(`${ORIGIN}/api/ai/config`), VISION)).json();
  assert.equal(j.models.find((m) => m.id === 'gemini/gemini-4-argon').vision, true);
  assert.equal(j.models.find((m) => m.id === 'qwen3.8-max').vision, false);
});

test('照片：最多 10 张，只收 JPEG/PNG/WebP 的 base64，每张不超过 400 KB，错误带中文说明', async () => {
  const send = async (images) => { const r = await handleAi(post({ ...ask('看看这张'), model: 'gemini/gemini-4-argon', images }), VISION, capture()); return [r.status, await r.json()]; };
  const [s1, j1] = await send(Array.from({ length: 11 }, () => photo()));
  assert.equal(s1, 400); assert.equal(j1.error, 'too_many_images'); assert.match(j1.message, /10 张/);
  const [s2, j2] = await send([photo(2000, 'gif')]);
  assert.equal(s2, 400); assert.equal(j2.error, 'bad_image'); assert.match(j2.message, /JPG/);
  const [s3, j3] = await send([photo(500 * 1024)]);
  assert.equal(s3, 413); assert.equal(j3.error, 'image_too_large'); assert.ok(j3.message);
  const [s4] = await send(['data:image/png;base64,not base64!']);
  assert.equal(s4, 400);
});

test('照片：请求体上限 5 MB；纯文字部分仍是 256 KB', async () => {
  const ten = Array.from({ length: 10 }, () => photo(380 * 1024));
  const r = await handleAi(post({ ...ask('看看这些'), model: 'gemini/gemini-4-argon', images: ten }), VISION, capture());
  assert.equal(r.status, 200);
  const text = await handleAi(post({ ...ask('问'), pad: 'x'.repeat(300_000), images: [photo()] , model: 'gemini/gemini-4-argon' }), VISION, capture());
  assert.equal(text.status, 413);
});

test('照片：选了不能看图的模型时返回 400 model_cannot_see，不悄悄丢掉照片', async () => {
  const r = await handleAi(post({ ...ask('看看这张'), model: 'qwen3.8-max', images: [photo()] }), VISION, capture());
  assert.equal(r.status, 400);
  const j = await r.json();
  assert.equal(j.error, 'model_cannot_see'); assert.match(j.message, /看图/);
});

test('照片随每一轮请求转发给服务商，放在病例卡那条消息里；不写进日志', async () => {
  const cap = capture();
  const msgs = [{ role: 'user', content: '3岁公猫，耳廓发红' }, { role: 'assistant', content: 'A1' }, { role: 'user', content: '两周了' }];
  await (await handleAi(post({ messages: msgs, model: 'gemini/gemini-4-argon', images: [photo(), photo(3000, 'png')] }), VISION, cap)).text();
  const card = cap.body.messages[1];
  assert.ok(Array.isArray(card.content), JSON.stringify(card).slice(0, 200));
  assert.equal(card.content.filter((p) => p.type === 'image_url').length, 2);
  assert.ok(card.content[0].text.startsWith('【病例卡】'));
  const logs = [], orig = console.error;
  console.error = (...a) => logs.push(a.join(' '));
  try {
    const fail = async () => new Response('{"error":{"message":"bad key"}}', { status: 401 });
    await (await handleAi(post({ ...ask('看看'), model: 'gemini/gemini-4-argon', images: [photo()] }), VISION, { fetchImpl: fail })).text();
  } finally { console.error = orig; }
  assert.ok(logs.length && !logs.some((l) => /base64|data:image/.test(l)), logs.join('\n'));
});

test('旧页面（没有 images 字段）照常回答', async () => {
  const r = await handleAi(post(ask('猫尿少')), VISION, capture());
  assert.equal(r.status, 200);
});

test('模拟回答：带照片时有“照片所见”', async () => {
  const evs = events(await (await handleAi(post({ ...ask('看看耳朵'), images: [photo()] }), { DB: db, AI_MOCK: '1', AI_MOCK_DELAY: '0' })).text());
  const text = evs.filter((e) => e.event === 'delta').map((e) => e.data.t).join('');
  assert.ok(text.includes('### 照片所见'), text.slice(0, 120));
});

test('请求体是 JSON null 时返回 400，而不是服务器出错', async () => {
  const r = await handleAi(new Request(`${ORIGIN}/api/ai/chat`, { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN }, body: 'null' }), { DB: db, AI_MOCK: '1' });
  assert.equal(r.status, 400);
});

const cheerReq = (origin = ORIGIN) => new Request(`${ORIGIN}/api/ai/cheer`, { method: 'POST', headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}) }, body: '{}' });

test('鼓励的话：只接受本站页面；没有通义千问密钥时 503', async () => {
  assert.equal((await handleCheer(cheerReq('https://evil.example'), { DB: db, DASHSCOPE_API_KEY: SECRET })).status, 403);
  assert.equal((await handleCheer(cheerReq(), { DB: db, GEMINI_API_KEY: SECRET })).status, 503);
  assert.equal((await handleCheer(new Request(`${ORIGIN}/api/ai/cheer`), { DB: db, DASHSCOPE_API_KEY: SECRET })).status, 405);
});

// The cheer makes two requests: the first paragraph (plain text) and the second (JSON). Answers each.
const isCheerExtra = (body) => body.messages[0].content.includes('JSON');
const cheerReply = (text, extra, sent = []) => async (u, i) => {
  const body = JSON.parse(i.body);
  sent.push({ url: u, body });
  return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: isCheerExtra(body) ? extra : text } }] })}\n\ndata: [DONE]\n\n`);
};
const BOOK_REVIEW = '{"review": "写尽了苦难，也写尽了活下去的力量。", "author": "余华", "book": "活着"}';

test('鼓励的话：两段各发一个请求（通义千问，关闭思考、限制长度），返回第一段和第二段（名句或书评）；提示里不带她的名字', async () => {
  const sent = [];
  const env = { DB: db, DASHSCOPE_API_KEY: SECRET };
  const r = await handleCheer(cheerReq(), env, { fetchImpl: cheerReply('“你认真生活的样子很动人。”', '{"quote": "凡是过去，皆为序章。", "author": "莎士比亚", "book": "暴风雨"}', sent), random: () => 0.01 });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.text, '你认真生活的样子很动人。');
  assert.equal(j.extra, '“凡是过去，皆为序章。”——莎士比亚《暴风雨》');
  assert.equal(sent.length, 2);
  await (await handleCheer(cheerReq(), env, { fetchImpl: cheerReply('你很好。', BOOK_REVIEW, sent), random: () => 0.97 })).json();
  for (const { url, body } of sent) {
    assert.match(url, /dashscope/);
    assert.equal(body.model, 'qwen3.7-plus');
    assert.equal(body.enable_thinking, false);
    assert.ok(body.max_tokens <= 500);
    assert.ok(body.presence_penalty > 0, '减少重复用词');
  }
  assert.ok(!JSON.stringify(sent).includes('高艳茹'), '不把名字发给服务商');
  const [t1, t2] = sent.filter((s) => !isCheerExtra(s.body)), [x1, x2] = sent.filter((s) => isCheerExtra(s.body));
  assert.notEqual(JSON.stringify(t1.body.messages), JSON.stringify(t2.body.messages), '主题随机');
  assert.notEqual(JSON.stringify(x1.body.messages), JSON.stringify(x2.body.messages), '第二段随机');
  assert.equal(r.headers.get('cache-control'), 'no-store');
});


test('鼓励的话：服务商出错或没写出内容时返回 502（页面改用本地的话）', async () => {
  const env = { DB: db, DASHSCOPE_API_KEY: SECRET };
  const fail = async () => new Response('{"error":{"message":"busy"}}', { status: 429 });
  assert.equal((await handleCheer(cheerReq(), env, { fetchImpl: fail })).status, 502);
  const empty = async () => new Response('data: [DONE]\n\n');
  assert.equal((await handleCheer(cheerReq(), env, { fetchImpl: empty })).status, 502);
  const mock = await (await handleCheer(cheerReq(), { DB: db, AI_MOCK: '1' })).json();
  assert.ok(mock.text.length > 4 && mock.extra.length > 4, '本地模拟也有两段');
});

test('鼓励的话：页面带来的最近几段被放进提示词；格式不对或太多太长时截掉', async () => {
  const sent = [];
  const fetchImpl = cheerReply('你很好。', BOOK_REVIEW, sent);
  const recent = [{ text: '旧的一段话。', extra: '书评 · 汪曾祺《人间草木》：好。' }, ...Array.from({ length: 9 }, (_, i) => ({ text: `旧${i}` + '长'.repeat(500), extra: 5 }))];
  const req = new Request(`${ORIGIN}/api/ai/cheer`, { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN }, body: JSON.stringify({ recent }) });
  assert.equal((await handleCheer(req, { DB: db, DASHSCOPE_API_KEY: SECRET }, { fetchImpl, random: () => 0.97 })).status, 200);
  const prompt = sent.map((s) => s.body.messages.at(-1).content).join('\n');
  assert.ok(prompt.includes('旧的一段话。') && prompt.includes('汪曾祺《人间草木》'));
  assert.ok(!prompt.includes('旧6'), '最多 6 段');
  assert.ok(!prompt.includes('长'.repeat(300)), '每段截短');
  const bad = new Request(`${ORIGIN}/api/ai/cheer`, { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN }, body: '{"recent": "x"}' });
  assert.equal((await handleCheer(bad, { DB: db, DASHSCOPE_API_KEY: SECRET }, { fetchImpl, random: () => 0.97 })).status, 200);
});
