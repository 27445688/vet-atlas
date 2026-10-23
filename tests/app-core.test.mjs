// The iOS app's foundation: both colour themes readable, Dynamic Type, the offline cache and the list
// of recently viewed entries.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { TOKENS, contrast, over } from '../src/app/tokens.js';
import { resolveTheme, fontScale } from '../src/app/theme.js';
import { createCache } from '../src/app/cache.js';
import { recordVisit, loadRecent, saveRecent } from '../src/app/recent.js';
import { relTime } from '../src/app/time.js';
import { configureApi, boot, api, kb, ApiError, _reset, onOfflineChange } from '../src/kb.js';

const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, m }; };
const tick = () => new Promise((r) => setTimeout(r, 0));
beforeEach(() => { configureApi(); _reset(); });

test('两套主题的所有文字颜色对背景和卡片的对比度都 ≥ 4.5', () => {
  for (const [name, t] of Object.entries(TOKENS)) {
    const surface = over(t.surface, t.bg);
    for (const role of ['ink', 'ink-2', 'muted', 'faint', 'signal', 'critical', 'warning', 'dog', 'cat']) {
      for (const [bgName, bg] of [['bg', t.bg], ['surface', surface]]) {
        const ratio = contrast(over(t[role], bg), bg);
        assert.ok(ratio >= 4.5, `${name} ${role} on ${bgName}: ${ratio.toFixed(2)}`);
      }
    }
    // Badges put coloured text on a light tint of the same colour.
    for (const role of ['critical', 'warning']) {
      const tint = over(t[`${role}-soft`], t.bg);
      assert.ok(contrast(over(t[role], tint), tint) >= 4.5, `${name} ${role} badge`);
    }
  }
  assert.equal(TOKENS.dark.bg, '#000000', '深色沿用网页的纯黑');
  assert.equal(TOKENS.dark.stage, TOKENS.light.stage, '3D 舞台两种模式都是深色');
});

test('contrast：黑白 21:1，相同颜色 1:1', () => {
  assert.equal(Math.round(contrast('#ffffff', '#000000')), 21);
  assert.equal(contrast('#777777', '#777777'), 1);
  assert.equal(over('rgba(255,255,255,0.5)', '#000000'), '#808080');
});

test('resolveTheme：跟随系统、手动浅色、手动深色；fontScale 以 17 为 1、上限 1.3、下限 0.85', () => {
  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('system', false), 'light');
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');
  assert.equal(resolveTheme('bogus', true), 'dark', '不认识的设置当作跟随系统');
  assert.equal(fontScale(17), 1);
  assert.equal(fontScale(30), 1.3);
  assert.equal(fontScale(10), 0.85);
  assert.equal(fontScale(NaN), 1);
});

test('缓存：先给缓存再后台刷新', async () => {
  const cache = createCache(memory());
  cache.put('/api/index', { meta: { version: 'old' }, systems: [], links: [], entries: [] });
  let release;
  globalThis.fetch = () => new Promise((r) => { release = () => r(new Response(JSON.stringify({ meta: { version: 'new' }, systems: [], links: [], entries: [] }))); });
  configureApi({ cache });
  await boot();
  assert.equal(kb.meta.version, 'old', '打开时用缓存');
  release(); await tick(); await tick();
  assert.equal(cache.get('/api/index').meta.version, 'new', '后台刷新写回缓存');
  assert.equal(kb.offline, false);
});

test('读缓存只读一次（大的条目上万字，不先 has 再 get 读两遍）', async () => {
  let reads = 0;
  const store = memory(), spy = { ...store, getItem: (k) => { if (k === 'va-cache:/api/sources') reads++; return store.getItem(k); }, setItem: (k, v) => store.setItem(k, v), removeItem: (k) => store.removeItem(k) };
  const cache = createCache(spy);
  cache.put('/api/sources', { tiers: {}, sources: [] });
  globalThis.fetch = () => new Promise(() => {});
  configureApi({ cache });
  await api.sources();
  assert.equal(reads, 1);
});

test('有缓存时后台刷新失败（网不稳、超时）：照样给缓存，不算离线', async () => {
  const cache = createCache(memory());
  cache.put('/api/sources', { tiers: {}, sources: [{ id: 'msd' }] });
  globalThis.fetch = async () => { throw new TypeError('offline'); };
  configureApi({ cache });
  assert.equal((await api.sources()).sources[0].id, 'msd');
  await tick(); await tick();
  assert.equal(kb.offline, false, '一次后台刷新失败不能让整个 App 说自己离线');
});

test('离线且没有缓存时，getJSON 抛出 ApiError(0) 并标记 offline', async () => {
  globalThis.fetch = async () => { throw new TypeError('offline'); };
  configureApi({ cache: createCache(memory()) });
  await assert.rejects(api.epi(), (e) => e instanceof ApiError && e.status === 0);
  assert.equal(kb.offline, true);
});

test('缓存最多 50 条，超出时淘汰最久没用的；搜索不缓存', async () => {
  const store = memory(), cache = createCache(store);
  for (let i = 0; i < 51; i++) cache.put(`/api/entry/e${i}`, { i });
  assert.equal(cache.has('/api/entry/e0'), false);
  assert.equal(cache.has('/api/entry/e50'), true);
  cache.get('/api/entry/e1'); // used again: no longer the oldest
  cache.put('/api/entry/e51', { i: 51 });
  assert.equal(cache.has('/api/entry/e1'), true);
  assert.equal(cache.has('/api/entry/e2'), false);
  globalThis.fetch = async () => new Response('{"q":"x","groups":[]}');
  configureApi({ cache });
  await api.search('x');
  assert.ok(![...store.m.keys()].some((k) => k.includes('search')));
});

test('缓存写满时先淘汰旧的再写；仍写不下就放弃，不报错', () => {
  const store = memory(), cache = createCache(store);
  cache.put('/api/a', { a: 1 });
  const setItem = store.setItem;
  let fail = 1;
  store.setItem = (k, v) => { if (k.endsWith('/api/b') && fail-- > 0) throw new Error('QuotaExceededError'); setItem(k, v); };
  cache.put('/api/b', { b: 1 });
  assert.equal(cache.has('/api/b'), true);
  assert.equal(cache.has('/api/a'), false, '为了写下新的，淘汰了旧的');
  store.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.doesNotThrow(() => cache.put('/api/c', { c: 1 }));
});

test('最近看过：同一条只留最新；最多 20 条；存取', () => {
  let list = [];
  for (let i = 0; i < 25; i++) list = recordVisit(list, { id: `d${i}`, type: 'disease', name: `病${i}` }, 1000 + i);
  assert.equal(list.length, 20);
  assert.equal(list[0].id, 'd24');
  list = recordVisit(list, { id: 'd10', type: 'disease', name: '病10' }, 9999);
  assert.equal(list[0].id, 'd10'); assert.equal(list[0].at, 9999);
  assert.equal(list.filter((x) => x.id === 'd10').length, 1);
  const s = memory();
  saveRecent(s, list);
  assert.deepEqual(loadRecent(s), list);
  s.setItem('va-recent', '不是 JSON');
  assert.deepEqual(loadRecent(s), []);
});

test('relTime：刚刚 / N 分钟前 / N 小时前 / 昨天 / N 天前 / M月D日', () => {
  const now = new Date(2026, 9, 23, 15, 0).getTime();
  assert.equal(relTime(now - 20e3, now), '刚刚');
  assert.equal(relTime(now - 5 * 60e3, now), '5 分钟前');
  assert.equal(relTime(now - 3 * 3600e3, now), '3 小时前');
  assert.equal(relTime(new Date(2026, 9, 22, 9, 0).getTime(), now), '昨天');
  assert.equal(relTime(new Date(2026, 9, 19, 9, 0).getTime(), now), '4 天前');
  assert.equal(relTime(new Date(2026, 8, 1, 9, 0).getTime(), now), '9月1日');
});

test('换主题后通知图表重画（va-theme 事件）；图表提示框用主题的底色', async () => {
  const { applyTheme } = await import('../src/app/theme.js');
  const { TOKENS } = await import('../src/app/tokens.js');
  const fired = [], props = {};
  const doc = { documentElement: { style: { setProperty: (k, v) => { props[k] = v; } }, dataset: {} }, querySelector: () => null, defaultView: { dispatchEvent: (e) => fired.push(e.type) } };
  applyTheme('light', { doc, systemDark: true });
  assert.deepEqual(fired, ['va-theme']);
  assert.equal(props['--tip'], TOKENS.light.tip);
  const { tooltipBase } = await import('../src/charts.js');
  assert.equal(tooltipBase({ tip: '#ffffff', line: 'x', ink: '#000' }).backgroundColor, '#ffffff');
  assert.equal(tooltipBase({ tip: '', line: 'x', ink: '#fff' }).backgroundColor, 'rgba(18,18,18,0.94)', '网页没有 --tip：照旧');
});

test('只有拿不到内容的请求失败才通知；后台刷新失败不通知；恢复后再通知一次', async () => {
  const cache = createCache(memory());
  cache.put('/api/sources', { tiers: {}, sources: [] });
  const seen = [];
  onOfflineChange((v) => seen.push(v));
  try {
    globalThis.fetch = async () => { throw new TypeError('offline'); };
    configureApi({ cache });
    await api.sources(); await tick(); await tick();
    assert.deepEqual(seen, [], '有缓存的页面后台刷新失败：不通知');
    await assert.rejects(api.epi());
    assert.deepEqual(seen, [true], '没缓存、真的拿不到：通知');
    globalThis.fetch = async () => new Response('{"tiers":{}}');
    await api.reference(); // the next request (api.* are memoized: a different one)
    assert.deepEqual(seen, [true, false]);
  } finally { onOfflineChange(() => {}); }
});

test('“离线”提示只看手机本身有没有网（iOS 报告的 onLine），网络恢复、回到前台时重新判断', async () => {
  const { isOffline, watchNetwork } = await import('../src/app/network.js');
  assert.equal(isOffline({ onLine: false }), true);
  assert.equal(isOffline({ onLine: true }), false);
  assert.equal(isOffline(undefined), false, '不知道就不说离线');
  const handlers = {}, nav = { onLine: true }, seen = [];
  const win = { navigator: nav, addEventListener: (k, f) => { handlers[k] = f; }, document: { addEventListener: (k, f) => { handlers[k] = f; } } };
  watchNetwork((off) => seen.push(off), win);
  nav.onLine = false; handlers.offline();
  nav.onLine = true; handlers.online();
  nav.onLine = false; handlers.visibilitychange();
  assert.deepEqual(seen, [false, true, false, true]);
});
