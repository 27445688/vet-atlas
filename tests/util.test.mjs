import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { boot, _reset } from '../src/kb.js';
import { richText, reviewBadge, anatomyHref, sourceList } from '../src/util.js';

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
  assert.ok(html.includes('href="#/anatomy?sp=cat&amp;s=clavicle">锁骨</a>'));
  assert.ok(html.includes('href="#/disease/mmvd">此病</a>'));
});

test('anatomyHref 自动切换到结构所在的物种与性别', () => {
  assert.equal(anatomyHref('clavicle'), '#/anatomy?sp=cat&s=clavicle');
  assert.equal(anatomyHref('ovaries', 'dog'), '#/anatomy?sp=dog&s=ovaries&sex=female');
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
  globalThis.location = { hash: '#/anatomy?sp=cat&sex=female&s=heart' };
  try {
    assert.equal(anatomyHref('mmvd-free-structure'), '#/anatomy?sp=cat&s=mmvd-free-structure&sex=female');
    assert.equal(anatomyHref('clavicle'), '#/anatomy?sp=cat&s=clavicle&sex=female');
    globalThis.location = { hash: '#/anatomy?sp=dog&s=heart' };
    assert.equal(anatomyHref('clavicle'), '#/anatomy?sp=cat&s=clavicle', '只属于猫的结构仍然切到猫');
    globalThis.location = { hash: '#/diseases' };
    assert.equal(anatomyHref('ovaries'), '#/anatomy?sp=dog&s=ovaries&sex=female');
  } finally { delete globalThis.location; }
});
