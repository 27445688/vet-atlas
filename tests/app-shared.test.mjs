// Shared modules a second front end (the iOS app) configures: the API's address, the visitor's AI
// key headers and where 病例助手 keeps its conversation. The website keeps the defaults.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { configureApi, apiURL, aiHeaders, boot, _reset } from '../src/kb.js';
import { ask } from '../src/ai/client.js';
import { configureChatStorage, chatStorage, handOver, hasSavedChat, takePending, CHAT_KEY } from '../src/ai/session.js';

const memoryStorage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
const INDEX = { meta: {}, systems: [], links: [], entries: [] };

beforeEach(() => { configureApi(); _reset(); });

test('默认配置下请求地址与现在相同（网页不变）', () => {
  assert.equal(apiURL('/api/index'), '/api/index');
});

test('配置 base 后所有接口都带上它', async () => {
  const seen = [];
  globalThis.fetch = async (url) => { seen.push(String(url)); return new Response(JSON.stringify(INDEX)); };
  configureApi({ base: 'https://vet.test' });
  await boot();
  assert.deepEqual(seen, ['https://vet.test/api/index']);
  assert.equal(apiURL('/api/ai/chat'), 'https://vet.test/api/ai/chat');
});

test('aiHeaders：有 key 才带 x-ai-key', async () => {
  configureApi({ aiKey: async (p) => (p === 'gemini' ? 'k' : null) });
  assert.deepEqual(await aiHeaders('gemini'), { 'x-ai-key': 'k' });
  assert.deepEqual(await aiHeaders('dashscope'), {});
  configureApi();
  assert.deepEqual(await aiHeaders('gemini'), {}, '网页没有 key');
});

test('ask 把所选模型那一家的 key 放进请求头，发往配置的地址', async () => {
  const seen = [];
  globalThis.fetch = async (url, init) => { seen.push({ url: String(url), headers: init.headers }); return new Response('event: done\ndata: {}\n\n'); };
  configureApi({ base: 'https://vet.test', aiKey: async (p) => (p === 'gemini' ? 'k' : null) });
  await ask({ messages: [{ role: 'user', content: 'q' }], model: 'gemini/x', provider: 'gemini' }, () => {});
  assert.equal(seen[0].url, 'https://vet.test/api/ai/chat');
  assert.equal(seen[0].headers['x-ai-key'], 'k');
  assert.equal(seen[0].headers['content-type'], 'application/json');
});

test('会话存储可换成 localStorage', () => {
  const fake = memoryStorage();
  configureChatStorage(() => fake);
  try {
    assert.equal(chatStorage(), fake);
    assert.equal(handOver('q'), true);
    assert.equal(takePending(), 'q');
    assert.equal(takePending(), null, '只交一次');
    assert.equal(hasSavedChat(), false);
    fake.setItem(CHAT_KEY, JSON.stringify({ turns: [{ q: 'a', answer: '' }] }));
    assert.equal(hasSavedChat(), true);
  } finally { configureChatStorage(() => globalThis.sessionStorage); }
});

// ───────── Task 4: the data page by part; shared renderers in the app's light mode ─────────
import { readFile } from 'node:fs/promises';
import { loadContent } from '../kb/load.mjs';
import { buildRows, toSQL } from '../kb/build.mjs';
import { makeD1 } from './helpers/d1.mjs';
import { handleApi } from '../worker/api.js';

globalThis.window ??= globalThis;
globalThis.matchMedia ??= () => ({ matches: true, addEventListener() {}, removeEventListener() {} });

test('DATA_PARTS 的顺序就是网页 § I–V 的顺序', async () => {
  const { DATA_PARTS } = await import('../src/views/data.js');
  assert.deepEqual(DATA_PARTS, ['uk', 'world', 'ranks', 'notes', 'vitals']);
});

test('App 用到的共享渲染器不输出写死的白色', async () => {
  const db = makeD1(toSQL(buildRows(await loadContent('content'), { dates: new Map(), version: 'v', builtAt: '2026-10-23T00:00:00Z' }), await readFile('kb/schema.sql', 'utf8')));
  const get = async (p) => (await handleApi(new URL(`https://vet.test${p}`), db)).json();
  globalThis.fetch = async (url) => new Response(JSON.stringify(await get(new URL(String(url), 'https://vet.test').pathname)));
  configureApi(); _reset(); await boot();
  const util = await import('../src/util.js');
  const { renderAnswer } = await import('../src/ai/render.js');
  const { chipsHTML, footHTML } = await import('../src/ai/turn.js');
  const { noteHTML, matchNote } = await import('../src/extras/search-notes.js');
  const { SECTIONS } = await import('../src/views/reference.js');
  const { entry, sources } = await get('/api/entry/gdv');
  const ref = await get('/api/reference');
  const turn = { q: '猫尿少', answer: '### 先排除的急症\n- [[uo]] 梗阻\n【模型补充】美洛昔康 0.05 mg/kg', refs: [{ id: 'uo', type: 'disease', name: '公猫尿道梗阻' }], status: 'done', model: 'qwen', meta: true };
  const outputs = [
    util.richText(entry.summary + '[@msd][[heart]]', sources), util.sourceList(sources), util.reviewBadge(entry.review), util.reviewBadge({ status: 'reviewed', by: 'a', date: 'b' }, { changedAfterReview: true }),
    util.urgencyBadge('emergency'), util.spBadge('dog'), util.spBadge('cat'), util.redFlagCard({ id: 'gdv', title: 't', text: 'x' }), util.sysChip('digestive'),
    util.searchResultsHTML([{ type: 'ai', href: '/ask', name: 'q', pending: 'q' }, { id: 'gdv', type: 'disease', name: 'GDV', snippet: 's' }], 1, { note: 'n' }),
    renderAnswer(turn.answer, new Map([['uo', { href: '/disease/uo', name: '公猫尿道梗阻' }]])), chipsHTML(turn), footHTML(turn, true), footHTML({ ...turn, status: 'error', error: 'e' }, true),
    noteHTML(matchNote('我喜欢你')), noteHTML(matchNote('高艳茹')),
    ...ref.blocks.map((b) => SECTIONS[b.id](b.data)),
  ];
  for (const html of outputs) assert.doesNotMatch(html, /#fff\b|#ffffff|rgba\(255,\s*255,\s*255/i, html.slice(0, 120));
});

test('代码里用到的图标都有图形（含图层开关的 eyeOff），不会画出空白按钮', async () => {
  const { icon } = await import('../src/util.js');
  const { readdir } = await import('node:fs/promises');
  const files = (await readdir('src', { recursive: true })).filter((f) => f.endsWith('.js'));
  const names = new Set(['eye', 'eyeOff', 'layers', 'home', 'shield']);
  for (const f of files) for (const m of (await readFile(`src/${f}`, 'utf8')).matchAll(/icon\('([a-zA-Z]+)'/g)) names.add(m[1]);
  const empty = [...names].filter((n) => !icon(n).replace(/<svg[^>]*>|<\/svg>/g, ''));
  assert.deepEqual(empty, []);
});
