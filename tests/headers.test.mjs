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
