// The app's motion: the edge swipe back, dragging 病例助手 and sheets down, the Dock's lens, and
// the frame's markup (the paw button, the lens).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGE, coveredX, coveredOpacity, finishes, velocity, remainingMs, slotAt, lensX } from '../src/app/motion.js';

test('边缘右滑时下面那页跟着从 -30% 移回 0，变亮；超出范围时夹住', () => {
  assert.equal(PAGE.cover, 0.3);
  assert.equal(coveredX(0, 400), -120);
  assert.equal(coveredX(200, 400), -60);
  assert.equal(coveredX(400, 400), 0);
  assert.equal(coveredX(-30, 400), -120);
  assert.equal(coveredX(600, 400), 0);
  assert.equal(coveredOpacity(0, 400, 0.6), 0.6);
  assert.equal(coveredOpacity(200, 400, 0.6), 0.8);
  assert.equal(coveredOpacity(400, 400, 0.6), 1);
});

test('松手时：拖过四成或者快速一甩就完成，否则退回；太短的甩不算', () => {
  assert.equal(finishes(170, 400, 0.1), true);
  assert.equal(finishes(150, 400, 0.1), false);
  assert.equal(finishes(40, 400, 0.6), true);
  assert.equal(finishes(10, 400, 2), false);
  assert.equal(finishes(300, 400, -0.8), false, '往回甩就取消');
});

test('速度取最近 100 ms 的位移；剩下的路程越短、甩得越快，收尾越快，但不短于 160 ms', () => {
  assert.equal(velocity([]), 0);
  assert.equal(velocity([{ x: 5, t: 0 }]), 0);
  assert.equal(velocity([{ x: 0, t: 0 }, { x: 0, t: 400 }, { x: 30, t: 430 }, { x: 60, t: 460 }]), 1);
  assert.equal(remainingMs(400, 400, 0), PAGE.ms);
  assert.ok(remainingMs(100, 400, 0) < PAGE.ms);
  assert.ok(remainingMs(300, 400, 2) < remainingMs(300, 400, 0));
  assert.ok(remainingMs(1, 400, 9) >= 160);
});

test('Dock 拖动：手指下的是哪一格；镜片中心跟着手指，但不出 Dock 的四格范围', () => {
  // four slots of 80 px after 6 px of padding
  assert.equal(slotAt(10, 6, 80, 4), 0);
  assert.equal(slotAt(130, 6, 80, 4), 1);
  assert.equal(slotAt(-50, 6, 80, 4), 0);
  assert.equal(slotAt(9999, 6, 80, 4), 3);
  assert.equal(lensX(130, 6, 80, 4), 84);
  assert.equal(lensX(0, 6, 80, 4), 0);
  assert.equal(lensX(9999, 6, 80, 4), 240);
});

test('右边的按钮是 App 图标那只爪子（颜色跟文字走：浅色黑爪、深色白爪），Dock 里有选中镜片', async () => {
  const { shellHTML } = await import('../src/app/shell.js');
  const { PAW } = await import('../src/util.js');
  const html = shellHTML();
  assert.ok(!html.includes('✦'));
  assert.ok(html.includes(`<button class="orb lg" aria-label="病例助手">${PAW}</button>`));
  assert.match(html, /<nav class="dock lg"[^>]*><span class="dock-lens" aria-hidden="true"><\/span>/);
});

test('所有按钮类控件都是液态玻璃（底色、受光边、高光、按下回弹）；图形本身偏了的两个图标在 App 里校正居中', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile('src/app/styles/glass.css', 'utf8');
  const controls = css.match(/--controls-start[\s\S]*?--controls-end/)?.[0] ?? '';
  for (const sel of ['.round', '.btn', '.chip', '.pill', '.seg', '.comp-btn', '.send', '.page-bar .back', '.page-bar .bar-act', '.sheet-head [data-close]', '.sd-close']) {
    assert.ok(controls.includes(sel), `${sel} 没有玻璃`);
  }
  assert.match(css, /\.ic-layers \{ transform: translateY\(6\.25%\); \}/, 'layers 图形高 1.5/24');
  assert.match(css, /\.ic-back \{ transform: translateX\(2\.08%\); \}/, 'back 图形偏左 0.5/24');
  const router = await readFile('src/app/router.js', 'utf8'), atlas = await readFile('src/app/views/atlas.js', 'utf8');
  assert.ok(router.includes(`<button class="back" aria-label="返回">\${icon('back', 'ic-back')}</button>`), '返回是只有箭头的圆形玻璃按钮');
  assert.ok(atlas.includes(`\${icon('layers', 'ic-layers')}`));
});

test('3D 舞台上的按钮在浅色模式下也是深色玻璃（舞台两种模式都是深色）', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile('src/app/styles/glass.css', 'utf8');
  const stage = css.match(/\.stage-top \{([^}]*)\}/)?.[1] ?? '';
  assert.match(stage, /--lgb-bg: rgba\(28, 28, 30, 0\.5\)/);
  assert.match(stage, /--seg-track: rgba\(28, 28, 30, 0\.5\)/);
});
