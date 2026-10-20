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

import { loadRules, decl } from './helpers/css.mjs';
const narrow = (r) => /@media[^&]*\(max-width:/.test(r.media ?? '');

// A bare `1fr` column can't shrink below its content's min-content width, so a wide table (临床速查)
// widened the whole page on phones. Narrow-screen grid overrides use minmax(0, …) instead.
test('窄屏网格列都用 minmax(0, …)：表格只在自己的框里横向滚动，不把页面撑宽', async () => {
  const rules = await loadRules();
  const bad = rules.filter(narrow).map((r) => [r, decl(r.body, 'grid-template-columns')]).filter(([, v]) => v && /\dfr/.test(v.replace(/minmax\([^()]*\)/g, '')));
  assert.deepEqual(bad.map(([r, v]) => `${r.media} ${r.sel}: ${v}`), []);
  const ref = rules.find((r) => r.media === '@media (max-width: 900px)' && r.sels.includes('.ref-layout'));
  assert.equal(decl(ref.body, 'grid-template-columns'), 'minmax(0, 1fr)');
});

// Moving the aside first put the disease's name and its 急症 callout below the first phone screen.
test('手机上疾病页侧栏不再排到标题前面', async () => {
  const rules = await loadRules();
  const aside = rules.filter((r) => narrow(r) && r.sels.includes('.aside'));
  assert.ok(aside.length, '.aside 的窄屏规则不存在');
  for (const r of aside) assert.equal(decl(r.body, 'order'), undefined, `${r.media} .aside 仍然改了顺序`);
});

// 901–1180 px: the full nav pill (with 临床指引) is wider than the space; .liquid-glass clips it.
test('901–1180 px 导航胶囊放得下：搜索按钮不换行，副标题和快捷键提示收起', async () => {
  const rules = await loadRules();
  const base = rules.find((r) => r.media === null && r.sel === '.btn-search');
  assert.equal(decl(base.body, 'white-space'), 'nowrap');
  const mid = rules.filter((r) => /min-width:\s*901px/.test(r.media ?? '') && /max-width:\s*1180px/.test(r.media ?? ''));
  const hidden = mid.filter((r) => decl(r.body, 'display') === 'none').flatMap((r) => r.sels);
  for (const sel of ['.brand .wm i', '.btn-search kbd']) assert.ok(hidden.includes(sel), `${sel} 在 901–1180 px 没有收起`);
});

// .philo .blocks slides in from 40 px to the right; without clipping the home page scrolls sideways.
test('首页“理念”区块的滑入动画不会让页面横向滚动', async () => {
  const rules = await loadRules();
  const philo = rules.filter((r) => r.media === null && r.sels.includes('.philo'));
  assert.ok(philo.some((r) => decl(r.body, 'overflow-x') === 'clip'), '.philo 没有 overflow-x: clip');
});

// White 30 % at 11.5 px is too faint for the AI safety notes; table headers, the table of contents and
// search snippets move up to --muted. The tokens themselves stay as they are.
test('AI 安全提示至少 12 px、--ink-2；表头、目录和搜索片段用 --muted（不改色值 token）', async () => {
  const rules = await loadRules();
  const last = (sel, prop) => rules.filter((r) => r.media === null && r.sels.includes(sel)).map((r) => decl(r.body, prop)).filter(Boolean).at(-1);
  for (const sel of ['.ask-note', '.ai-extra-tag']) {
    assert.ok(['var(--ink-2)', 'var(--ink)', '#fff'].includes(last(sel, 'color')), `${sel} 的颜色是 ${last(sel, 'color')}`);
    assert.ok(parseFloat(last(sel, 'font-size')) >= 12, `${sel} 的字号是 ${last(sel, 'font-size')}`);
  }
  for (const sel of ['.tbl th', '.toc a', '.sd-main .snip']) assert.equal(last(sel, 'color'), 'var(--muted)', sel);
  const root = rules.find((r) => r.media === null && r.sel === ':root');
  assert.equal(decl(root.body, '--muted'), 'rgba(255, 255, 255, 0.45)');
  assert.equal(decl(root.body, '--faint'), 'rgba(255, 255, 255, 0.3)');
});

test('分享卡片的描述不写会过时的疾病数量', async () => {
  const html = await readFile('index.html', 'utf8');
  const og = html.match(/<meta property="og:description" content="([^"]*)"/)?.[1];
  assert.ok(og, 'og:description 不存在');
  assert.doesNotMatch(og, /\d+\s*种/);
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

test('病例助手输入框获得焦点时有可见的焦点框', async () => {
  const rules = await loadRules();
  const ring = rules.find((r) => !r.media && r.sels.some((s) => s === '.ask-box:focus-within'));
  assert.ok(ring && (decl(ring.body, 'box-shadow') || decl(ring.body, 'outline')), '缺少 .ask-box:focus-within');
});

test('横屏手机上首页大标题不被导航胶囊挡住（矮屏不再上移）', async () => {
  const rules = await loadRules();
  const r = rules.find((x) => x.media?.includes('max-height') && x.sels.includes('.hero-v .content'));
  assert.ok(r, '缺少矮屏规则');
  assert.equal(decl(r.body, 'transform'), 'none');
});

test('搜索弹层在触屏和窄屏上有关闭按钮', async () => {
  const rules = await loadRules();
  assert.ok(rules.some((r) => r.sels.includes('.sd-close')), '缺少 .sd-close 样式');
  const shown = rules.find((r) => r.media && /hover: none|max-width/.test(r.media) && r.sels.includes('.sd-close'));
  assert.ok(shown && decl(shown.body, 'display') !== 'none');
});

test('3D 页判断“窄屏”（列表排在模型下方）用的宽度，与样式表里切换布局的断点一致', async () => {
  const js = await readFile('src/views/anatomy.js', 'utf8');
  assert.doesNotMatch(js, /innerWidth\s*<\s*\d+/, '不再用 innerWidth 写死宽度');
  const m = js.match(/matchMedia\('\(max-width: (\d+)px\)'\)/);
  assert.ok(m, 'anatomy.js 用 matchMedia 判断窄屏');
  const rules = await loadRules();
  assert.ok(rules.some((r) => r.media === `@media (max-width: ${m[1]}px)` && r.sels.some((x) => x.startsWith('.atlas'))), `样式表在 ${m[1]}px 切换 3D 页布局`);
});

test('照片托盘：缩略图换行排列，窄屏上不撑宽页面；删除按钮至少 32 px 可点', async () => {
  const rules = await loadRules();
  const tray = rules.find((r) => !r.media && r.sels.includes('.ask-photos'));
  assert.ok(tray, '缺少 .ask-photos');
  assert.ok(decl(tray.body, 'flex-wrap') === 'wrap' || /minmax\(0/.test(decl(tray.body, 'grid-template-columns') ?? ''), tray.body);
  const del = rules.find((r) => !r.media && r.sels.includes('.ask-photo button'));
  assert.ok(del, '缺少 .ask-photo button');
  for (const p of ['width', 'height']) assert.ok(parseFloat(decl(del.body, p)) >= 32, `${p}: ${decl(del.body, p)}`);
});

test('剂量标记与用药提示有样式', async () => {
  const rules = await loadRules();
  for (const sel of ['.ai-dose-mark', '.ask-dosenote']) assert.ok(rules.some((r) => r.sels.includes(sel)), sel);
});

test('搜索里的信件卡片：按段落排版，段间距和行高固定，手机上自动换行', async () => {
  const rules = await loadRules();
  const card = rules.find((r) => !r.media && r.sels.includes('.sd-letter'));
  const p = rules.find((r) => !r.media && r.sels.includes('.sd-letter p'));
  assert.ok(card && decl(card.body, 'padding'), '缺少 .sd-letter');
  assert.ok(p && decl(p.body, 'line-height') && decl(p.body, 'margin'), '缺少 .sd-letter p');
  assert.equal(decl(p.body, 'overflow-wrap'), 'anywhere');
});

test('信件标题有自己的样式（比正文醒目，和正文隔开）', async () => {
  const rules = await loadRules();
  const t = rules.find((r) => !r.media && r.sels.includes('.sd-letter-title'));
  assert.ok(t && decl(t.body, 'font-weight') && decl(t.body, 'margin'), '缺少 .sd-letter-title');
});
