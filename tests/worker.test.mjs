import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { serveRange } from '../worker/range.js';
import worker from '../worker/index.js';
import { loadContent } from '../kb/load.mjs';
import { buildRows, toSQL } from '../kb/build.mjs';
import { makeD1 } from './helpers/d1.mjs';

const BYTES = new Uint8Array(1000).map((_, i) => i % 256);
// Stand-in for the static-assets binding: serves a 1000-byte video, or the SPA page for anything else.
const assets = {
  async fetch(req) {
    const p = new URL(req.url).pathname;
    if (p === '/video/a.mp4') return new Response(BYTES, { headers: { 'content-type': 'video/mp4' } });
    return new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } });
  },
};
const req = (p, h = {}) => new Request('https://vet.test' + p, { headers: h });

test('bytes=0-1 → 206 与正确的 Content-Range', async () => {
  const r = await serveRange(req('/video/a.mp4', { Range: 'bytes=0-1' }), assets);
  assert.equal(r.status, 206);
  assert.equal(r.headers.get('content-range'), 'bytes 0-1/1000');
  assert.equal((await r.arrayBuffer()).byteLength, 2);
});

test('bytes=-500 → 最后 500 字节', async () => {
  const r = await serveRange(req('/video/a.mp4', { Range: 'bytes=-500' }), assets);
  assert.equal(r.status, 206);
  assert.equal(r.headers.get('content-range'), 'bytes 500-999/1000');
});

test('越界 → 416', async () => {
  const r = await serveRange(req('/video/a.mp4', { Range: 'bytes=99999-' }), assets);
  assert.equal(r.status, 416);
  assert.equal(r.headers.get('content-range'), 'bytes */1000');
});

test('无 Range → 200，声明支持字节范围并带缓存头', async () => {
  const r = await serveRange(req('/video/a.mp4'), assets);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('accept-ranges'), 'bytes');
  assert.equal(r.headers.get('cache-control'), 'public, max-age=604800');
});

const db = makeD1(toSQL(buildRows(await loadContent('tests/fixtures/content-min'), { version: 'v1', builtAt: '2026-10-19T00:00:00Z' }), await readFile('kb/schema.sql', 'utf8')));
const env = { DB: db, ASSETS: assets };

test('Worker：/api/* 走接口，带短缓存头', async () => {
  const r = await worker.fetch(req('/api/meta'), env, {});
  assert.equal(r.status, 200);
  assert.equal((await r.json()).version, 'v1');
  assert.equal(r.headers.get('cache-control'), 'public, max-age=60');
});

test('Worker：边缘缓存命中时仍带本站的 60 秒浏览器缓存，而不是区域默认的 4 小时', async () => {
  const stale = new Response('{"ok":1}', { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=14400' } });
  const prev = globalThis.caches;
  globalThis.caches = { default: { match: async () => stale, put: async () => {} } };
  try {
    const r = await worker.fetch(new Request('https://vet.test/api/meta'), { DB: null }, { waitUntil() {} });
    assert.equal(r.headers.get('cache-control'), 'public, max-age=60');
    assert.equal(await r.text(), '{"ok":1}');
  } finally { globalThis.caches = prev; }
});

test('Worker：接口出错返回 500 JSON', async () => {
  const broken = { prepare() { throw new Error('boom'); } };
  const r = await worker.fetch(req('/api/meta'), { ...env, DB: broken }, {});
  assert.equal(r.status, 500);
  assert.deepEqual(await r.json(), { error: 'server_error' });
});

test('Worker：/video/* 支持字节范围，其余交给静态资源', async () => {
  assert.equal((await worker.fetch(req('/video/a.mp4', { Range: 'bytes=0-1' }), env, {})).status, 206);
  assert.equal(await (await worker.fetch(req('/anatomy'), env, {})).text(), '<!doctype html>');
});

test('Worker：接口和 AI 的响应都带 nosniff 与 Referrer-Policy（_headers 管不到 Worker 的响应）', async () => {
  const broken = { prepare() { throw new Error('boom'); } };
  const orig = console.error; console.error = () => {};
  try {
    for (const [p, e] of [['/api/meta', env], ['/api/meta', { ...env, DB: broken }], ['/api/ai/config', env], ['/video/a.mp4', env]]) {
      const r = await worker.fetch(req(p), e, {});
      assert.equal(r.headers.get('x-content-type-options'), 'nosniff', p);
      assert.equal(r.headers.get('referrer-policy'), 'strict-origin-when-cross-origin', p);
    }
  } finally { console.error = orig; }
});
