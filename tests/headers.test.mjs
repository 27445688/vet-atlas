import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Another site must not be able to frame the site (a framed #/ask would spend the AI budget from
// inside the site's own origin).
test('页面禁止被其他网站嵌入（frame-ancestors / X-Frame-Options）', async () => {
  const h = await readFile('public/_headers', 'utf8').catch(() => '');
  const block = h.split(/\n(?=\S)/).find((b) => b.startsWith('/*')) ?? '';
  assert.match(block, /Content-Security-Policy:.*frame-ancestors 'self'/);
  assert.match(block, /X-Frame-Options: SAMEORIGIN/);
});

test('静态页面带 nosniff 与 Referrer-Policy', async () => {
  const h = await readFile('public/_headers', 'utf8');
  const block = h.split(/\n(?=\S)/).find((b) => b.startsWith('/*')) ?? '';
  assert.match(block, /X-Content-Type-Options: nosniff/);
  assert.match(block, /Referrer-Policy: strict-origin-when-cross-origin/);
});

test('只在自己的域名上提供服务：不开 *.workers.dev（那里没有边缘缓存，也绕开了自定义域名）', async () => {
  const toml = await readFile('wrangler.toml', 'utf8');
  assert.match(toml, /^workers_dev = false$/m);
});
