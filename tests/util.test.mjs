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
