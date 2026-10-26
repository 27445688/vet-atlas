// The app's motion: the edge swipe back, dragging 病例助手 and sheets down, the Dock's lens, and
// the frame's markup (the paw button, the lens).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGE, coveredX, finishes, velocity, remainingMs, slotAt, lensX, edgeSwipe } from '../src/app/motion.js';

test('边缘右滑时下面那页跟着从 -30% 移回 0；超出范围时夹住', () => {
  assert.equal(PAGE.cover, 0.3);
  assert.equal(coveredX(0, 400), -120);
  assert.equal(coveredX(200, 400), -60);
  assert.equal(coveredX(400, 400), 0);
  assert.equal(coveredX(-30, 400), -120);
  assert.equal(coveredX(600, 400), 0);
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
  assert.ok(!/backdrop-filter/.test(controls), '页面里的按钮不各自模糊：背景是纯色，看不出区别，页面一动每个都要每帧重算');
  assert.match(css, /\.stage-top :is\(\.round, \.lseg\) \{ -webkit-backdrop-filter: var\(--g-blur\); backdrop-filter: var\(--g-blur\); \}/, '3D 舞台上的按钮压在会动的模型上，保留模糊');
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

test('左边缘右滑：有上一页时返回；病例助手开着时关掉它（页面跟手往右滑走）；不是从 Dock 等控件上开始', () => {
  const at = { x: 10, edge: 28, depth: 2, overlay: false, onControl: false };
  assert.equal(edgeSwipe(at), 'back');
  assert.equal(edgeSwipe({ ...at, x: 40 }), null);
  assert.equal(edgeSwipe({ ...at, depth: 1 }), null, '根页没有上一页');
  assert.equal(edgeSwipe({ ...at, overlay: true }), 'close', '病例助手：左边缘右滑关掉');
  assert.equal(edgeSwipe({ ...at, overlay: true, depth: 1 }), 'close', '下面是根页也能关');
  assert.equal(edgeSwipe({ ...at, overlay: true, x: 40 }), null);
  assert.equal(edgeSwipe({ ...at, onControl: true }), null, '按住 Dock 左端往右拖是切标签，不是返回');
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
  assert.match(glass, /\.st-tabs\.seg \{ box-shadow: var\(--g-inset\), inset 0 0 0 1px /, '横滑的研究标签：环画在盒子上，不随内容滚走');
});

test('病例助手、弹出面板正在滑走时不挡手：盖在最上面的那一层本身不接触摸，只有没在离开的那页接；关着的面板背板也不接', async () => {
  const { readFile } = await import('node:fs/promises');
  const shell = await readFile('src/app/styles/shell.css', 'utf8'), content = await readFile('src/app/styles/content.css', 'utf8');
  assert.match(content, /\.sheet-back:not\(\.open\) \{ pointer-events: none; \}/);
  assert.match(shell, /\.overlay-layer \{[^}]*pointer-events: none;/);
  assert.match(shell, /\.overlay-layer \.page:not\(\.leaving\) \{ pointer-events: auto; \}/);
});

test('键盘：输入栏跟键盘一起升起（升键盘高度减去底部安全区）；对话只在会被挡住时上移，最多和输入栏一样多', async () => {
  const { keyboardLift, conversationShift } = await import('../src/app/keyboard.js');
  assert.equal(keyboardLift(336, 34), 302);
  assert.equal(keyboardLift(0, 34), 0);
  assert.equal(keyboardLift(20, 34), 0);
  assert.equal(conversationShift({ lift: 302, end: 700, barTop: 760 }), 242, '最后一条消息停在输入栏上面');
  assert.equal(conversationShift({ lift: 302, end: 300, barTop: 760 }), 0, '内容很短：不动');
  assert.equal(conversationShift({ lift: 302, end: 760, barTop: 760 }), 302, '内容贴着输入栏：一起上移');
  assert.equal(conversationShift({ lift: -40, end: 760, barTop: 760 }), 0, '键盘变矮不在这里上移');
});

test('键盘动画：输入栏和对话用 transform 跟键盘同样的时长和曲线；其他页面键盘弹起时底部留出键盘的高度，内容能滚到键盘上面', async () => {
  const { readFile } = await import('node:fs/promises');
  const base = await readFile('src/app/styles/base.css', 'utf8'), shell = await readFile('src/app/styles/shell.css', 'utf8');
  // measured on iOS 27: the keyboard runs this curve over ~330 ms; the page hears of it ~45 ms late
  assert.match(base, /--ease-kb: cubic-bezier\(0\.38, 0\.7, 0\.125, 1\); --t-kb: 290ms;/);
  assert.match(shell, /\.page\.kb-anim \.page-body, \.page\.kb-anim \.composer \{ transition: transform var\(--t-kb\) var\(--ease-kb\); \}/);
  assert.match(shell, /\.page-body::after \{ content: ""; display: block; height: var\(--kb, 0px\); \}/);
  const ask = await readFile('src/app/styles/ask.css', 'utf8');
  assert.match(ask, /\.ask-thread \{[^}]*padding-bottom: calc\(16px \+ var\(--kb-room, 0px\)\)/);
  assert.match(ask, /\.composer::after \{[^}]*top: 100%; height: 100vh; background: var\(--bg\)/, '输入栏的底往下延伸到键盘后面：键盘先动的那一两帧不露出中间的内容');
  assert.match(shell, /\.overlay-layer \.ov-root \.page-body \{ padding-bottom: 0; overflow: clip; \}/, '延伸部分被裁掉，不会多出能滚动的空白');
});

test('键盘收起：离开输入框去点按钮（发送、深度思考、返回）时输入栏立刻一起下去，不等插件的事件；换到另一个输入框不动', async () => {
  const { watchKeyboard } = await import('../src/app/keyboard.js');
  const on = {}, docOn = {}, props = {};
  const bar = { isConnected: false };
  const doc = {
    documentElement: { style: { setProperty: (k, v) => { props[k] = v; } } },
    createElement: () => ({ style: {}, remove() {} }), body: { append() {} },
    querySelector: () => bar, addEventListener: (k, f) => { docOn[k] = f; },
  };
  globalThis.getComputedStyle = () => ({ paddingBottom: '34px' });
  try {
    watchKeyboard({ win: { addEventListener: (k, f) => { on[k] = f; } }, doc });
    on.keyboardWillShow({ keyboardHeight: 336 });
    assert.equal(props['--kb'], '302px');
    const inBox = { closest: (s) => (s === '.composer' ? {} : null) };
    docOn.focusout({ target: inBox, relatedTarget: { matches: () => true } });
    assert.equal(props['--kb'], '302px', '去了另一个输入框：键盘还在');
    docOn.focusout({ target: inBox, relatedTarget: null });
    await new Promise((r) => setTimeout(r, 0)); // once the tap is over (nothing took the focus back)
    assert.equal(props['--kb'], '0px', '点了按钮：马上收');
  } finally { delete globalThis.getComputedStyle; }
});

test('键盘开着点示例问题：输入框失焦又马上拿回焦点、键盘没收，输入栏留在键盘上面，不掉到键盘后面', async () => {
  const { watchKeyboard } = await import('../src/app/keyboard.js');
  const on = {}, docOn = {}, props = {};
  const box = { closest: (s) => (s === '.composer' ? {} : null), matches: () => true };
  const doc = {
    activeElement: null,
    documentElement: { style: { setProperty: (k, v) => { props[k] = v; } } },
    createElement: () => ({ style: {}, remove() {} }), body: { append() {} },
    querySelector: () => ({ isConnected: false }), addEventListener: (k, f) => { docOn[k] = f; },
  };
  globalThis.getComputedStyle = () => ({ paddingBottom: '34px' });
  try {
    watchKeyboard({ win: { addEventListener: (k, f) => { on[k] = f; } }, doc });
    on.keyboardWillShow({ keyboardHeight: 336 });
    // the tap on an example: focus leaves the box, then the example's click puts it back
    docOn.focusout({ target: box, relatedTarget: null });
    doc.activeElement = box;
    docOn.focusin?.({ target: box });
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(props['--kb'], '302px');
    // dropped already (a slower refocus) while the keyboard is still up: back above it
    doc.activeElement = null;
    docOn.focusout({ target: box, relatedTarget: null });
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(props['--kb'], '0px');
    docOn.focusin({ target: box });
    assert.equal(props['--kb'], '302px');
    // the keyboard really went: focusing again waits for the plugin's keyboardWillShow
    on.keyboardWillHide();
    docOn.focusin({ target: box });
    assert.equal(props['--kb'], '0px');
  } finally { delete globalThis.getComputedStyle; }
});

test('照片菜单关上时 iOS 把键盘收下又马上弹回（输入框一直有焦点）：输入栏不跟着掉下去再上来；键盘真的收了才下去', async () => {
  const { watchKeyboard } = await import('../src/app/keyboard.js');
  const on = {}, docOn = {}, props = {};
  const box = { closest: (s) => (s === '.composer' ? {} : null), matches: () => true };
  const doc = {
    activeElement: box,
    documentElement: { style: { setProperty: (k, v) => { props[k] = v; } } },
    createElement: () => ({ style: {}, remove() {} }), body: { append() {} },
    querySelector: () => ({ isConnected: false }), addEventListener: (k, f) => { docOn[k] = f; },
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  globalThis.getComputedStyle = () => ({ paddingBottom: '34px' });
  try {
    watchKeyboard({ win: { addEventListener: (k, f) => { on[k] = f; } }, doc });
    on.keyboardWillShow({ keyboardHeight: 336 });
    on.keyboardWillHide();
    assert.equal(props['--kb'], '302px', '先不动');
    await wait(40);
    on.keyboardWillShow({ keyboardHeight: 336 });
    await wait(250);
    assert.equal(props['--kb'], '302px', '键盘回来了：一直没动');
    on.keyboardWillHide(); // gone for good (the photo library opened), the focus still in the box
    await wait(250);
    assert.equal(props['--kb'], '0px');
    on.keyboardWillShow({ keyboardHeight: 336 });
    doc.activeElement = null; // the focus elsewhere: down at once
    on.keyboardWillHide();
    assert.equal(props['--kb'], '0px');
  } finally { delete globalThis.getComputedStyle; }
});

test('照片按钮就是文件选择框本身（透明地盖在按钮上）：iOS 的“拍照 / 照片图库 / 选取文件”菜单对着按钮弹出，不盖住输入框', async () => {
  const { askHTML } = await import('../src/app/views/ask.js');
  const html = askHTML({ enabled: true, noKey: false, models: [{ id: 'g', label: 'G', provider: 'gemini', vision: true }] });
  assert.match(html, /<label class="comp-btn photo-btn"[^>]*aria-label="添加照片（拍照或相册）">.*<input type="file" accept="image\/\*" multiple><\/label>/s);
  assert.ok(!/type="file"[^>]*hidden/.test(html), '不再藏起来再用代码点开');
  const { readFile } = await import('node:fs/promises');
  const css = await readFile('src/app/styles/ask.css', 'utf8');
  assert.match(css, /\.photo-btn input \{[^}]*position: absolute;[^}]*inset: 0;[^}]*opacity: 0;/);
  // with the keyboard up, the tap mustn't take the focus from the box: the keyboard and the box stay
  // where they are, and the menu opens from the button there
  const js = await readFile('src/app/views/ask.js', 'utf8');
  assert.match(js, /querySelector\('\.photo-btn'\)\?\.addEventListener\('mousedown', \(e\) => e\.preventDefault\(\)\)/);
});

test('键盘升到一半又变高（候选栏出来）：新的一段从输入栏此刻的位置接着走，不先跳到上一段的终点', async () => {
  const { moveBox, matrixY } = await import('../src/app/keyboard.js');
  assert.equal(matrixY('none'), 0);
  assert.equal(matrixY('matrix(1, 0, 0, 1, 0, -150)'), -150);
  assert.equal(matrixY('matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -40, 0, 1)'), -40);
  const seen = [];
  const style = (name) => ({ set transform(v) { seen.push(`${name} ${v}`); }, setProperty() {} });
  const page = { scrollTop: 0, offsetHeight: 0, classList: { add() {}, remove() {} } };
  const body = { now: 'none', style: style('body') };
  const host = { children: [], style: { setProperty() {} } };
  const bar = { now: 'matrix(1, 0, 0, 1, 0, -150)', isConnected: true, parentElement: host, style: style('bar'), getBoundingClientRect: () => ({ top: 500 }), closest: (s) => (s === '.page' ? page : body) };
  host.children = [bar];
  globalThis.getComputedStyle = (el) => ({ transform: el.now });
  try { moveBox(bar, 295, 329); } finally { delete globalThis.getComputedStyle; }
  assert.equal(seen[1], 'bar translate3d(0,-150px,0)', '从此刻的 -150 开始，不是从上一段的终点 -295');
  assert.equal(seen.at(-1), 'bar translate3d(0,-329px,0)');
});

test('病例照片的预览：输入框上方一排可横滑的缩略图，每张右上角一个小圆叉（点按范围仍够大），叉号露在图外面不被裁', async () => {
  const { readFile } = await import('node:fs/promises');
  const ask = await readFile('src/app/styles/ask.css', 'utf8'), view = await readFile('src/app/views/ask.js', 'utf8');
  assert.match(view, /<div class="ask-photo-row">/);
  assert.match(ask, /\.ask-photo-row \{[^}]*overflow-x: auto/);
  assert.match(ask, /\.ask-photo \{[^}]*overflow: visible/);
  assert.match(ask, /\.ask-photo button \{[^}]*width: 30px; height: 30px/);
  assert.match(ask, /\.ask-photo button::before \{[^}]*width: 20px; height: 20px; border-radius: 50%/);
});

test('删照片：连点两下叉号只删一张（第一张删掉后下一张滑到同一个位置，400 ms 内的第二下不算）', async () => {
  const { tapGuard } = await import('../src/app/lens.js');
  const ok = tapGuard(400);
  assert.equal(ok(1000), true);
  assert.equal(ok(1200), false, '0.2 s 后的第二下');
  assert.equal(ok(1450), true, '隔了 0.45 s：是新的一下');
});

test('页面里的玻璃按钮的受光边用内阴影画（上下亮），不用遮罩：遮罩让 WebKit 给每个按钮多画一层，打开新页面时多掉 30–70 ms；悬浮的 Dock、面板、镜片仍用遮罩画的渐变环', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile('src/app/styles/glass.css', 'utf8');
  const masked = css.match(/:is\(([^)]*)\)::before \{[^}]*mask/)?.[1] ?? '';
  for (const sel of ['.lg', '.sheet', '.sd', '.drawer', '.lseg-lens', '.dock-lens']) assert.ok(masked.includes(sel), `${sel} 仍是渐变环`);
  for (const sel of ['.round', '.btn', '.chip', '.pill', '.lseg', '.comp-btn', '.page-bar .back']) assert.ok(!masked.split(',').map((s) => s.trim()).includes(sel), `${sel} 不再用遮罩`);
  const controls = css.match(/--controls-start[\s\S]*?--controls-end/)?.[0] ?? '';
  assert.match(controls, /box-shadow: var\(--g-inset\), var\(--g-rim-shadow\), var\(--g-shadow\)/);
  assert.match(css, /:root \{[^}]*--g-rim-shadow: inset 0 1px 0 rgba\(255, 255, 255, 0\.4\), inset 0 -1px 0 rgba\(255, 255, 255, 0\.3\), inset 0 0 0 1px rgba\(255, 255, 255, 0\.06\)/);
});

test('翻页时下面那页的变暗用一层单独的黑色遮罩（像 iOS 那样），不再降整页的透明度：整页半透明时 iPhone 每帧都要把整页多画一遍', async () => {
  const { dimAt } = await import('../src/app/motion.js');
  assert.equal(dimAt(0, 400, 0.45), 0.45, '刚开始拖：和盖住时一样暗');
  assert.equal(dimAt(200, 400, 0.45), 0.225);
  assert.equal(dimAt(400, 400, 0.45), 0);
  assert.equal(dimAt(-20, 400, 0.45), 0.45);
  const { readFile } = await import('node:fs/promises');
  const shell = await readFile('src/app/styles/shell.css', 'utf8');
  const covered = shell.match(/\.page\.covered \{([^}]*)\}/)?.[1] ?? '';
  assert.ok(!/opacity/.test(covered), '被盖住的页面本身不改透明度');
  assert.match(shell, /\.page-dim \{[^}]*position: absolute; inset: 0;[^}]*background: #000;[^}]*opacity: 0;[^}]*pointer-events: none;[^}]*transition: opacity var\(--t-page\) var\(--ease-page\)/);
  assert.match(shell, /\.page-dim\.on \{ opacity: calc\(1 - var\(--covered\)\); \}/);
  const router = await readFile('src/app/router.js', 'utf8');
  assert.ok(!/below\.el\.style\.opacity/.test(router), '边缘右滑时也只改遮罩，不改整页');
});

test('今天：回到这一页时，内容没变就不重画；变了也等页面滑完再画，不在滑动开始的那一刻重建整页', async () => {
  globalThis.document ??= { getElementById: () => null }; // render() fetches the search code, which looks up its root
  const { show, render, todayHTML } = await import('../src/app/views/today.js');
  const { _useCases } = await import('../src/app/my-cases.js');
  const { createCaseStore } = await import('../src/app/case-store.js');
  const { CHAT_KEY } = await import('../src/ai/session.js');
  const { memoryFiles, memoryPrefs } = await import('./helpers/files.mjs');
  const cases = createCaseStore({ files: memoryFiles(), prefs: memoryPrefs(), delay: 0 });
  _useCases(cases);
  await cases.ready;
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  let writes = 0, html = '';
  const el = { isConnected: true, set innerHTML(v) { writes++; html = v; }, get innerHTML() { return html; } };
  render(el, {}, { flags: [] });
  assert.equal(writes, 1);
  show();
  await new Promise((r) => setTimeout(r, 520));
  assert.equal(writes, 1, '没变：不重画');
  // a case was asked in 病例助手: 今天 shows its first question
  const a = await cases.open(null);
  a.putState(CHAT_KEY, { turns: [{ q: '犬腹胀干呕', refs: [], answer: '', status: 'done', model: 'm' }], model: 'm', think: false, photos: [] });
  await cases.flush();
  show();
  assert.equal(writes, 1, '页面还在滑入：先不画');
  await new Promise((r) => setTimeout(r, 520));
  assert.equal(writes, 2);
  assert.ok(html.includes('犬腹胀干呕'));
  assert.equal(typeof todayHTML, 'function');
  _useCases(null);
});

test('第一次打开数据页和疾病页不再先停一下：启动后空闲时（手指没碰屏幕）先在屏幕外把它们各建一次再丢掉，不算“看过”', async () => {
  const { readFile } = await import('node:fs/promises');
  const router = await readFile('src/app/router.js', 'utf8'), main = await readFile('src/app/main.js', 'utf8');
  assert.match(router, /export function startRouter\(\{ shell, routes, onShow = \(\) => \{\}, warm = \(\) => \[\] \}\)/);
  assert.match(router, /if \(!page\.warm\) onShow\(page\.url, page\.view, data\);/, '预热的页面不记进“最近看过”');
  assert.match(router, /quiet\(lastTouch, performance\.now\(\), 800\)/);
  assert.match(main, /const warm = \(\) => \['\/data', /);
  assert.match(main, /onShow: \(url\) => visited\(url\), warm \}\);/);
  const shell = await readFile('src/app/styles/shell.css', 'utf8');
  assert.match(shell, /\.warm-host \{[^}]*position: fixed;[^}]*visibility: hidden;[^}]*pointer-events: none;/);
});

test('新页面先开始滑，下一帧再画内容（滑动由 GPU 跑，画内容不再推迟滑动的开始）；没有帧时（App 在后台）100 ms 后照样画，只画一次', async () => {
  const { afterFrame } = await import('../src/app/motion.js');
  const frames = [], timers = [];
  const env = { raf: (f) => frames.push(f), later: (f, ms) => { timers.push({ f, ms }); return timers.length; }, cancel: (id) => { timers[id - 1].cancelled = true; } };
  let runs = 0;
  afterFrame(() => runs++, env);
  assert.equal(runs, 0, '同一帧里不画');
  frames.shift()();
  const after = timers.find((t) => t.ms === 0 && !t.cancelled);
  assert.ok(after, '那一帧提交后再画');
  after.f();
  assert.equal(runs, 1);
  timers.filter((t) => t.ms === 100 && !t.cancelled).forEach((t) => t.f());
  assert.equal(runs, 1, '只画一次');
  let bg = 0;
  const env2 = { raf: () => {}, later: (f, ms) => { if (ms === 100) setTimeout(f, 0); return 1; }, cancel: () => {} };
  afterFrame(() => bg++, env2);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(bg, 1, '没有帧时也会画');
  const { readFile } = await import('node:fs/promises');
  const router = await readFile('src/app/router.js', 'utf8');
  const push = router.match(/function push\(t, url\) \{[\s\S]*?\n  \}/)?.[0] ?? '';
  assert.ok(push.indexOf('slideIn(p.el)') < push.indexOf('afterFrame(() => load(p))') && push.includes('afterFrame(() => load(p))'), '压栈：先滑，再画');
});

test('病例行的手势：先动 8 pt 再判断；明显横向才算左滑，偏竖直就是滚动；从左边缘开始的总是返回手势', async () => {
  const { rowGesture, swipeOpens, rubber, EDGE_ZONE } = await import('../src/app/swipe-row.js');
  assert.equal(rowGesture(5, 3, 100), null);
  assert.equal(rowGesture(-20, 6, 100), 'h');
  assert.equal(rowGesture(-12, 11, 100), 'v');
  assert.equal(rowGesture(-30, 0, 20), null); // started at the left edge: the page's back swipe
  assert.equal(EDGE_ZONE, 28);
  // let go: open past half the buttons' width, or flicked left; a flick right closes
  assert.equal(swipeOpens({ dist: 70, width: 160, v: 0 }), false);
  assert.equal(swipeOpens({ dist: 90, width: 160, v: 0 }), true);
  assert.equal(swipeOpens({ dist: 40, width: 160, v: -0.5 }), true);
  assert.equal(swipeOpens({ dist: 120, width: 160, v: 0.5 }), false);
  // past the buttons the row gives way slowly; to the right it hardly moves
  assert.equal(rubber(-100, 160), -100);
  assert.equal(rubber(-200, 160), -170);
  assert.equal(rubber(40, 160), 0);
});
