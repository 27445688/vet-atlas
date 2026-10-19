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

// iPhone Safari gives <button> a wide default padding; inside a 40 px round icon button that leaves
// less room than the 18 px icon, and Safari then aligns the overflowing icon to the left edge — the
// icon looks shifted right. Round icon-only buttons must set their own padding to 0.
test('圆形图标按钮自己把 padding 设为 0（iPhone 上图标才会居中）', async () => {
  const css = (await readFile('src/styles.css', 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  for (const sel of ['.tbtn', '.menu-btn', '.hero-search button']) {
    const rule = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => m[1].trim() === sel);
    assert.ok(rule, `${sel} 规则不存在`);
    assert.match(rule[2], /(^|;)\s*padding:\s*0\s*(;|$)/, `${sel} 没有 padding: 0`);
  }
});

// A phone in landscape (740×360): a fixed 420 px minimum made the 3D stage taller than the screen,
// and the canvas takes every touch (touch-action: none), so the page could no longer be scrolled
// past it. The minimum must give way to the viewport height, leaving a strip of page to swipe.
test('横屏手机上 3D 舞台的最小高度不超过屏幕，页面仍可滑动', async () => {
  const css = (await readFile('src/styles.css', 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1].trim() === '.atlas-stage' && /min-height/.test(m[2]));
  assert.ok(rules.length, '.atlas-stage 没有 min-height 规则');
  for (const [, , body] of rules) {
    const mins = [...body.matchAll(/min-height:\s*([^;]+)/g)].map((m) => m[1].trim());
    assert.ok(mins.every((v) => /^min\(\s*420px\s*,\s*calc\(100d?vh - var\(--top\) - \d+px\)\s*\)$/.test(v)), `min-height: ${mins.join(' / ')}`);
    assert.ok(mins.some((v) => v.includes('100dvh')), '要按动态视口高度（dvh）计算');
  }
});
