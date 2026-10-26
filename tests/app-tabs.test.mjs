// The iOS app's navigation: four tabs, each with its own stack of pages, and 病例助手 as an overlay.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TABS, ROOT, tabOf, isAppPath, createTabs } from '../src/app/tabs.js';
import { PAGES } from '../src/pages.js';

test('tabOf：每个页面属于哪个标签', () => {
  assert.deepEqual(TABS, ['today', 'atlas', 'diseases', 'reference']);
  assert.deepEqual(ROOT, { today: '/', atlas: '/anatomy', diseases: '/diseases', reference: '/reference' });
  const cases = { '/': 'today', '/settings': 'today', '/anatomy': 'atlas', '/diseases': 'diseases', '/disease': 'diseases', '/reference': 'reference', '/data': 'reference', '/sources': 'reference', '/guides': 'reference', '/topic': 'reference', '/ask': 'overlay', '/nope': null };
  for (const [path, tab] of Object.entries(cases)) assert.equal(tabOf(path), tab, path);
});

test('从今天打开疾病详情 → 切到疾病标签并压栈，返回后回到疾病列表', () => {
  const t = createTabs();
  assert.equal(t.active, 'today');
  assert.deepEqual(t.open('/disease/gdv'), { tab: 'diseases', action: 'switch' });
  assert.deepEqual(t.stack('diseases'), ['/diseases', '/disease/gdv']);
  assert.equal(t.current(), '/disease/gdv');
  assert.deepEqual(t.back(), { tab: 'diseases', url: '/diseases', action: 'pop' });
  assert.equal(t.current(), '/diseases');
});

test('同一标签里打开下一页是压栈；打开正在看的这页什么也不做', () => {
  const t = createTabs();
  t.select('diseases');
  assert.deepEqual(t.open('/disease/gdv'), { tab: 'diseases', action: 'push' });
  assert.deepEqual(t.open('/disease/gdv'), { tab: 'diseases', action: 'none' });
  assert.deepEqual(t.open('/disease/mmvd'), { tab: 'diseases', action: 'push' });
  assert.equal(t.stack('diseases').length, 3);
});

test('点当前标签回到根', () => {
  const t = createTabs();
  t.open('/disease/gdv'); t.open('/disease/mmvd');
  assert.deepEqual(t.select('diseases'), { tab: 'diseases', action: 'root' });
  assert.deepEqual(t.stack('diseases'), ['/diseases']);
});

test('切标签再切回来，栈保持', () => {
  const t = createTabs();
  t.open('/data'); t.open('/disease/gdv');
  assert.deepEqual(t.select('reference'), { tab: 'reference', action: 'switch' });
  assert.deepEqual(t.stack('reference'), ['/reference', '/data']);
  t.select('diseases');
  assert.equal(t.current(), '/disease/gdv');
});

test('3D 只有一页：带 ?s= 的地址替换它，而不是压栈', () => {
  const t = createTabs();
  assert.deepEqual(t.open('/anatomy?sp=cat&s=heart'), { tab: 'atlas', action: 'switch' });
  assert.deepEqual(t.stack('atlas'), ['/anatomy?sp=cat&s=heart']);
  assert.deepEqual(t.open('/anatomy?s=liver'), { tab: 'atlas', action: 'root' });
  assert.deepEqual(t.stack('atlas'), ['/anatomy?s=liver']);
});

test('打开 /ask 是覆盖层，返回回到原标签原页面；覆盖层里点的链接关掉覆盖层再去', () => {
  const t = createTabs();
  t.open('/disease/gdv');
  assert.deepEqual(t.open('/ask'), { tab: 'diseases', action: 'overlay' });
  assert.equal(t.overlay, '/ask'); assert.equal(t.current(), '/ask');
  assert.deepEqual(t.back(), { tab: 'diseases', url: '/disease/gdv', action: 'close-overlay' });
  assert.equal(t.overlay, null);
  t.open('/ask');
  assert.deepEqual(t.open('/disease/uo'), { tab: 'diseases', action: 'push' });
  assert.equal(t.overlay, null);
});

test('replace 只改当前页，不压栈；在覆盖层上改覆盖层的地址', () => {
  const t = createTabs();
  t.open('/anatomy');
  t.replace('/anatomy?sp=dog&s=heart');
  assert.deepEqual(t.stack('atlas'), ['/anatomy?sp=dog&s=heart']);
  t.open('/ask?q=x'); t.replace('/ask');
  assert.equal(t.overlay, '/ask');
});

test('根页面上 back 返回 null', () => {
  const t = createTabs();
  assert.equal(t.back(), null);
  t.select('reference');
  assert.equal(t.back(), null);
});

test('不认识的地址留在当前标签（显示“页面不存在”）', () => {
  const t = createTabs();
  t.select('reference');
  assert.deepEqual(t.open('/nope'), { tab: 'reference', action: 'push' });
});

test('isAppPath：App 自己的页面（含网页没有的 /settings）都在 App 里打开，其他地址不拦', () => {
  for (const p of ['/', '/settings', '/disease/gdv', '/anatomy', '/ask', '/topic/triage']) assert.equal(isAppPath(p), true, p);
  for (const p of ['/nope', '/api/index', '/img/dx/gdv.webp', '/sitemap.xml']) assert.equal(isAppPath(p), false, p);
});

test('网页的每个页面在 App 里都有所属的标签（新页面不会无处可去）', () => {
  for (const path of Object.keys(PAGES)) assert.notEqual(tabOf(path), null, path);
});

test('病例历史、文件夹、最近删除属于今天；病例助手开着时它们压在病例助手上，返回一层层回来', () => {
  for (const p of ['/cases', '/folder', '/trash']) assert.equal(tabOf(p), 'today', p);
  const t = createTabs();
  t.open('/disease/gdv');
  t.open('/ask');
  assert.deepEqual(t.open('/cases'), { tab: 'overlay', action: 'push' });
  assert.deepEqual(t.open('/folder/f1'), { tab: 'overlay', action: 'push' });
  assert.deepEqual(t.open('/folder/f1'), { tab: 'overlay', action: 'none' });
  assert.deepEqual(t.stack('overlay'), ['/ask', '/cases', '/folder/f1']);
  assert.equal(t.current(), '/folder/f1');
  assert.equal(t.overlay, '/ask');
  assert.deepEqual(t.back(), { tab: 'overlay', url: '/cases', action: 'pop' });
  // a case opens in 病例助手: back to it, the pages over it go
  assert.deepEqual(t.open('/ask?case=c1'), { tab: 'diseases', action: 'overlay' });
  assert.deepEqual(t.stack('overlay'), ['/ask?case=c1']);
  assert.deepEqual(t.back(), { tab: 'diseases', url: '/disease/gdv', action: 'close-overlay' });
  assert.deepEqual(t.stack('overlay'), []);
});

test('病例助手没开时，病例历史在今天标签里压栈；从那里打开病例是覆盖层，关掉回到病例历史', () => {
  const t = createTabs();
  assert.deepEqual(t.open('/cases'), { tab: 'today', action: 'push' });
  assert.deepEqual(t.open('/ask?case=c1'), { tab: 'today', action: 'overlay' });
  t.back();
  assert.equal(t.current(), '/cases');
});
