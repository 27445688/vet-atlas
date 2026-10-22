import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { boot, _reset } from '../src/kb.js';
import { richText, reviewBadge, anatomyHref, sourceList, blockMeta } from '../src/util.js';

before(async () => {
  _reset();
  globalThis.fetch = async () => new Response(JSON.stringify({
    meta: {}, systems: [], links: [],
    entries: [{ id: 'clavicle', type: 'structure', name: '锁骨', only: 'cat' }, { id: 'ovaries', type: 'structure', name: '卵巢', sex: 'female' }, { id: 'mmvd', type: 'disease', name: '二尖瓣病' }],
  }));
  await boot();
});

test('richText 按来源顺序编号，并把站内链接指向正确页面', () => {
  const html = richText('甲[@b]乙[@a]，见[[clavicle]]与[[mmvd|此病]]', [{ id: 'a' }, { id: 'b' }]);
  assert.ok(html.includes('href="#ref-2">2</a>') && html.includes('href="#ref-1">1</a>'));
  assert.ok(html.includes('href="/anatomy?sp=cat&amp;s=clavicle">锁骨</a>'));
  assert.ok(html.includes('href="/disease/mmvd">此病</a>'));
});

test('anatomyHref 自动切换到结构所在的物种与性别', () => {
  assert.equal(anatomyHref('clavicle'), '/anatomy?sp=cat&s=clavicle');
  assert.equal(anatomyHref('ovaries', 'dog'), '/anatomy?sp=dog&s=ovaries&sex=female');
});

test('审核徽标三种状态', () => {
  assert.ok(reviewBadge({ status: 'pending' }).includes('待兽医审核'));
  assert.ok(reviewBadge({ status: 'reviewed', by: '张医生', date: '2026-10-01' }).includes('已审核 · 张医生 · 2026-10-01'));
  assert.ok(reviewBadge({ status: 'reviewed', by: '张医生', date: '2026-10-01' }, { changedAfterReview: true }).includes('审核后有修改'));
});

test('来源列表带锚点编号', () => {
  const html = sourceList([{ id: 'a', title: 'T', who: 'W', year: 2020 }]);
  assert.ok(html.includes('<li id="ref-1">'));
});

test('引用编号链接到同一页的参考文献；同页多个参考文献列表 id 不重名', () => {
  const s = [{ id: 'a', who: 'X', title: 'T', year: 2020 }];
  assert.ok(richText('甲[@a]', s, undefined, 'ref-vitals').includes('href="#ref-vitals-1"'));
  assert.ok(sourceList(s, 'ref-vitals').includes('<li id="ref-vitals-1">'));
  assert.ok(richText('甲[@a]', s).includes('href="#ref-1"') && sourceList(s).includes('<li id="ref-1">'));
});

test('在 3D 页面里跳到另一个结构时，保持当前的物种和性别（除非该结构只属于另一方）', () => {
  globalThis.location = { pathname: '/anatomy', search: '?sp=cat&sex=female&s=heart' };
  try {
    assert.equal(anatomyHref('mmvd-free-structure'), '/anatomy?sp=cat&s=mmvd-free-structure&sex=female');
    assert.equal(anatomyHref('clavicle'), '/anatomy?sp=cat&s=clavicle&sex=female');
    globalThis.location = { pathname: '/anatomy', search: '?sp=dog&s=heart' };
    assert.equal(anatomyHref('clavicle'), '/anatomy?sp=cat&s=clavicle', '只属于猫的结构仍然切到猫');
    globalThis.location = { pathname: '/diseases', search: '' };
    assert.equal(anatomyHref('ovaries'), '/anatomy?sp=dog&s=ovaries&sex=female');
  } finally { delete globalThis.location; }
});

import { redFlagCard } from '../src/util.js';
// DESIGN: an emergency always carries an icon and words, never colour alone (首页 and 临床速查 share this card).
test('红旗征卡片带急症图标和文字，链接到对应疾病（误食毒物指向毒物表）', () => {
  const html = redFlagCard({ id: 'mmvd', title: '呼吸<困难>', text: '张口呼吸' }, 'data-reveal');
  assert.match(html, /^<a class="flag" href="\/disease\/mmvd" data-reveal><b><svg class="ic [^"]*" viewBox="0 0 24 24" aria-hidden="true">/);
  assert.ok(html.includes('呼吸&lt;困难&gt;</b><span>张口呼吸</span></a>'), html);
  assert.ok(redFlagCard({ title: '误食', text: 'x' }).startsWith('<a class="flag" href="/reference?to=toxins"><b><svg'));
});

import { searchResultsHTML } from '../src/util.js';
// The input is a combobox: its aria-activedescendant names the selected option's id, so screen
// readers hear each selection; group headers are not options.
test('搜索结果是一个 listbox：每个选项有 id，只有选中项 aria-selected，分组标题不算选项', () => {
  const hits = [{ type: 'ai', href: '/ask', name: '猫咳嗽', pending: '猫咳嗽' }, { id: 'mmvd', type: 'disease', name: '二尖瓣病' }, { id: 'clavicle', type: 'structure', name: '锁骨' }];
  const html = searchResultsHTML(hits, 1);
  assert.deepEqual([...html.matchAll(/id="(sd-opt-\d+)"/g)].map((m) => m[1]), ['sd-opt-0', 'sd-opt-1', 'sd-opt-2']);
  assert.deepEqual([...html.matchAll(/role="option" aria-selected="(true|false)"/g)].map((m) => m[1]), ['false', 'true', 'false']);
  const groups = [...html.matchAll(/<div class="sd-grp"([^>]*)>/g)];
  assert.equal(groups.length, 2);
  for (const g of groups) assert.match(g[1], /role="presentation"/);
  assert.equal((html.match(/tabindex="-1"/g) || []).length, 3, '选项用方向键选择，不进 Tab 顺序');
  assert.ok(html.includes('href="/disease/mmvd"') && html.includes('问 AI：「猫咳嗽」'));
});

test('引用角标的链接带上当前页面（?to=），在新标签页打开也能定位到来源，而不是 404', () => {
  const s = [{ id: 'a' }];
  const at = (href, f) => { const u = new URL(href, 'https://vet.test'); globalThis.location = { pathname: u.pathname, search: u.search }; try { return f(); } finally { delete globalThis.location; } };
  assert.ok(at('/disease/ivdd', () => richText('甲[@a]', s)).includes('href="/disease/ivdd?to=ref-1"'));
  assert.ok(at('/anatomy?sp=dog&s=heart', () => richText('甲[@a]', s, undefined, 'ref-vitals')).includes('href="/anatomy?sp=dog&amp;s=heart&amp;to=ref-vitals-1"'));
  assert.ok(at('/reference?to=flags', () => richText('甲[@a]', s)).includes('href="/reference?to=ref-1"'), '已有的 to 被替换');
});

test('搜索出错时，在“问 AI”一行下面说明搜索暂时不可用', () => {
  const html = searchResultsHTML([{ type: 'ai', href: '/ask', name: '猫尿少', pending: '猫尿少' }], 0, { note: '搜索暂时不可用' });
  assert.ok(html.includes('role="status"') && html.includes('搜索暂时不可用'), html);
  assert.ok(!searchResultsHTML([{ type: 'ai', href: '/ask', name: 'x' }], 0).includes('role="status"'));
});

test('速查块显示审核状态和最后更新日期', () => {
  const html = blockMeta({ review: { status: 'pending' }, updated: '2026-10-19' });
  assert.ok(html.includes('待兽医审核') && html.includes('最后更新 2026-10-19'), html);
  assert.ok(blockMeta({ review: { status: 'reviewed', by: '王医生', date: '2026-11-01' }, changedAfterReview: true, updated: '2026-11-03' }).includes('审核后有修改'));
});
