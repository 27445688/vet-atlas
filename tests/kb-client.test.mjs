import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { boot, kb, api, ApiError, _reset } from '../src/kb.js';

const INDEX = {
  meta: { version: 'v1', builtAt: '2026-10-19T00:00:00Z', counts: {}, review: { reviewed: 0, pending: 3 } },
  systems: [{ id: 'cardiovascular', name: '心血管', color: '#c0392b', order: 10 }],
  entries: [
    { id: 'heart', type: 'structure', name: '心脏', system: 'cardiovascular', species: ['dog', 'cat'], only: null, sex: null, order: 10 },
    { id: 'clavicle', type: 'structure', name: '锁骨', system: 'skeletal', species: ['cat'], only: 'cat', sex: null, order: 20 },
    { id: 'mmvd', type: 'disease', name: '二尖瓣病', system: 'cardiovascular', species: ['dog'], order: 10 },
  ],
  links: [['heart', 'mmvd', 'sd']],
};
let calls;
function serve(routes) {
  calls = [];
  globalThis.fetch = async (url) => {
    calls.push(url);
    const r = routes[url];
    if (r instanceof Error) throw r;
    if (typeof r === 'number') return new Response('{"error":"x"}', { status: r });
    return new Response(JSON.stringify(r), { status: 200 });
  };
}
beforeEach(() => _reset());

test('boot 读取索引后可同步查询', async () => {
  serve({ '/api/index': INDEX });
  await boot();
  assert.equal(kb.get('heart').name, '心脏');
  assert.deepEqual(kb.all('structure').map((e) => e.id), ['heart', 'clavicle']);
  assert.equal(kb.system('cardiovascular').name, '心血管');
  assert.deepEqual(kb.linked('heart'), ['mmvd']);
  assert.deepEqual(kb.linked('mmvd'), ['heart']);
  assert.equal(kb.meta.version, 'v1');
});

test('详情请求被缓存，同一条只请求一次', async () => {
  serve({ '/api/entry/heart': { entry: { id: 'heart' } } });
  await api.entry('heart'); await api.entry('heart');
  assert.equal(calls.length, 1);
});

test('请求失败不留缓存，重试会重新请求', async () => {
  serve({ '/api/epi': 500 });
  await assert.rejects(api.epi(), (e) => e instanceof ApiError && e.status === 500);
  serve({ '/api/epi': { dog: {} } });
  assert.deepEqual(await api.epi(), { dog: {} });
});

test('404 与断网分别给出状态码 404 与 0', async () => {
  serve({ '/api/entry/nope': 404, '/api/entry/x': new TypeError('offline') });
  await assert.rejects(api.entry('nope'), (e) => e.status === 404);
  await assert.rejects(api.entry('x'), (e) => e.status === 0);
});

test('boot 失败后可以再次 boot', async () => {
  serve({ '/api/index': 503 });
  await assert.rejects(boot());
  serve({ '/api/index': INDEX });
  await boot();
  assert.equal(kb.get('mmvd').name, '二尖瓣病');
});

test('接口长时间无响应时按断网处理（status 0，可重试），不会一直转圈', { timeout: 2000 }, async () => {
  _reset({ timeout: 30 });
  globalThis.fetch = (url, opts = {}) => new Promise((_, reject) => opts.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
  await assert.rejects(boot(), (e) => e instanceof ApiError && e.status === 0);
});
