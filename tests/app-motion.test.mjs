// The app's motion: the edge swipe back, dragging 病例助手 and sheets down, the Dock's lens, and
// the frame's markup (the paw button, the lens).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGE, coveredX, coveredOpacity, finishes, velocity, remainingMs, slotAt, lensX, canSwipeBack } from '../src/app/motion.js';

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
  assert.ok(html.includes('<button type="button" data-tab="today" data-v="today">'), 'Dock 用同一套镜片选择');
});

test('液态玻璃照网页的做法：几乎透明、4px 模糊、上下亮中间透的 1.4px 受光边、顶部内高光；悬浮的用网页导航吸顶时的 16px 模糊', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile('src/app/styles/glass.css', 'utf8'), shell = await readFile('src/app/styles/shell.css', 'utf8');
  assert.ok(css.includes('rgba(255, 255, 255, 0.45) 0%, rgba(255, 255, 255, 0.15) 20%, rgba(255, 255, 255, 0) 40%, rgba(255, 255, 255, 0) 60%, rgba(255, 255, 255, 0.15) 80%, rgba(255, 255, 255, 0.45) 100%'));
  assert.ok(css.includes('padding: 1.4px'));
  assert.ok(css.includes('--g-blur: blur(4px)'));
  assert.ok(css.includes('--g-inset: inset 0 1px 1px rgba(255, 255, 255, 0.1)'));
  const controls = css.match(/--controls-start[\s\S]*?--controls-end/)?.[0] ?? '';
  for (const sel of ['.round', '.btn', '.chip', '.pill', '.seg', '.lseg', '.comp-btn', '.send', '.page-bar .back', '.page-bar .bar-act', '.sheet-head [data-close]', '.sd-close']) assert.ok(controls.includes(sel), `${sel} 没有玻璃`);
  assert.ok(!/140deg|::after \{[^}]*sheen/.test(css + shell), '不再用斜向受光边和上半截高光');
  assert.match(css, /\.ic-layers \{ transform: translateY\(6\.25%\); \}/);
  assert.match(css, /\.ic-back \{ transform: translateX\(2\.08%\); \}/);
  const stage = css.match(/\.stage-top \{([^}]*)\}/)?.[1] ?? '';
  assert.match(stage, /--g-fill: rgba\(14, 14, 14, 0\.45\)/, '3D 舞台两种模式下都是深色玻璃');
});

test('Dock 底栏、爪子按钮的底、底部面板（弹出面板、搜索、3D 抽屉）本身都是液态玻璃：看得见后面的内容，模糊、带受光边', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile('src/app/styles/glass.css', 'utf8');
  const alpha = (theme, name) => Number(css.match(new RegExp(`${theme}[^}]*${name}: rgba\\([^)]*, ([0-9.]+)\\)`))?.[1]);
  assert.ok(alpha(':root \\{', '--g-bar-fill') <= 0.35, '深色 Dock 透得出后面');
  assert.ok(alpha(':root\\[data-theme="light"\\] \\{', '--g-bar-fill') <= 0.6, '浅色 Dock 透得出后面（压在 3D 的深色内容上时仍是能看清字的中灰）');
  assert.ok(alpha(':root \\{', '--g-panel-fill') < 0.7 && alpha(':root\\[data-theme="light"\\] \\{', '--g-panel-fill') < 0.85, '面板也透');
  assert.match(css, /\.lg \{[^}]*background: var\(--g-bar-fill\);[^}]*backdrop-filter: var\(--g-bar-blur\)/);
  assert.match(css, /\.drawer \{[^}]*background: var\(--g-panel-fill\);[^}]*backdrop-filter: var\(--g-panel-blur\)/);
  assert.match(css, /\.sheet, \.sd \{[^}]*background: var\(--g-panel-fill\)/);
  assert.match(css, /:is\(\.lg, \.sheet, \.sd, \.drawer,/, '抽屉也有受光边');
  assert.ok(!css.includes('--g-float-'), '不再有近乎不透明的悬浮底');
});

test('液态分段控件：一排等宽选项，选中项下面一块玻璃镜片；角色与选中状态齐全', async () => {
  const { lensSegHTML } = await import('../src/app/lens.js');
  const html = lensSegHTML({ label: '物种', options: [['dog', '犬'], ['cat', '猫']], value: 'cat' });
  assert.ok(html.startsWith('<div class="lseg" role="radiogroup" aria-label="物种" style="--n:2;--lens-x:100%">'));
  assert.ok(html.includes('<span class="lseg-lens" aria-hidden="true"></span>'));
  assert.ok(html.includes('<button type="button" role="radio" aria-checked="false" data-v="dog">犬</button>'));
  assert.ok(html.includes('<button type="button" role="radio" aria-checked="true" class="on" data-v="cat">猫</button>'));
  assert.ok(lensSegHTML({ label: 'x', options: [['a', 'A']], value: 'a', cls: 'dark' }).startsWith('<div class="lseg dark"'));
});

test('松手选哪一项：拖到别处就选那项；拖回原处什么也不做；点当前项只在 Dock 上有意义（回到根页）', async () => {
  const { releasePick } = await import('../src/app/lens.js');
  assert.equal(releasePick(true, 2, 0), 2);
  assert.equal(releasePick(true, 0, 0), null);
  assert.equal(releasePick(false, 1, 0), 1);
  assert.equal(releasePick(false, 0, 0), null);
  assert.equal(releasePick(false, 0, 0, true), 0);
  assert.equal(releasePick(true, 0, 0, true), null, '拖回原处在 Dock 上也不算点');
});

test('左边缘右滑返回：只在有上一页、没有病例助手、而且不是从 Dock 等控件上开始时生效', () => {
  const at = { x: 10, edge: 28, depth: 2, overlay: false, onControl: false };
  assert.equal(canSwipeBack(at), true);
  assert.equal(canSwipeBack({ ...at, x: 40 }), false);
  assert.equal(canSwipeBack({ ...at, depth: 1 }), false);
  assert.equal(canSwipeBack({ ...at, overlay: true }), false);
  assert.equal(canSwipeBack({ ...at, onControl: true }), false, '按住 Dock 左端往右拖是切标签，不是返回');
});

test('横向滚动的一排玻璃按钮：上下留出阴影的位置（再用负外边距抵掉，排版不变）；会滚动的分段条不用会跟着滚走的受光边', async () => {
  const { readFile } = await import('node:fs/promises');
  const rule = (css, sel) => css.match(new RegExp(`(?:^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`))?.[1] ?? '';
  const ask = await readFile('src/app/styles/ask.css', 'utf8'), content = await readFile('src/app/styles/content.css', 'utf8');
  const glass = await readFile('src/app/styles/glass.css', 'utf8');
  for (const [css, sel] of [[content, '.chips'], [ask, '.ask-chips .chip-row'], [ask, '.composer-opts']]) {
    const r = rule(css, sel);
    assert.match(r, /overflow-x: auto/, `${sel} 还是横向滚动`);
    assert.match(r, /padding: 4px [^;]* 12px/, `${sel} 上下没给阴影留位置`);
    assert.match(r, /margin: -4px [^;]* -1[02]px/, `${sel} 留的位置没有抵掉`);
  }
  assert.match(glass, /\.st-tabs\.seg::before \{ display: none; \}/);
});

test('病例助手、弹出面板正在滑走时不挡手：盖在最上面的那一层本身不接触摸，只有没在离开的那页接；关着的面板背板也不接', async () => {
  const { readFile } = await import('node:fs/promises');
  const shell = await readFile('src/app/styles/shell.css', 'utf8'), content = await readFile('src/app/styles/content.css', 'utf8');
  assert.match(content, /\.sheet-back:not\(\.open\) \{ pointer-events: none; \}/);
  assert.match(shell, /\.overlay-layer \{[^}]*pointer-events: none;/);
  assert.match(shell, /\.overlay-layer \.page:not\(\.leaving\) \{ pointer-events: auto; \}/);
});
