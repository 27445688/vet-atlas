import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// The search dialog is a full-screen layer in the root stacking context; anything with a higher
// z-index (hero content, the nav pill, sticky filters) would paint over it and take its clicks.
test('搜索弹层盖住页面上所有其他层，点击不会穿透到下面的页面', async () => {
  const css = (await readFile('src/styles.css', 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));
  const zOf = (body) => body.match(/z-index:\s*(-?\d+|auto)/)?.[1];
  const back = rules.find((r) => r.sel === '.sd-back');
  const z = Number(zOf(back.body));
  assert.ok(Number.isInteger(z), `.sd-back z-index 应为整数，现在是 ${zOf(back.body) ?? '未设置'}`);
  const others = rules.filter((r) => r !== back && !r.sel.includes('.skip') && zOf(r.body) && zOf(r.body) !== 'auto');
  const higher = others.filter((r) => Number(zOf(r.body)) >= z).map((r) => `${r.sel} (${zOf(r.body)})`);
  assert.deepEqual(higher, [], '这些层会盖住搜索弹层');
});
