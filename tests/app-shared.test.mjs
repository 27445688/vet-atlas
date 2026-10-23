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
