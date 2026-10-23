// The iOS app's screens, as HTML from their data (no DOM needed).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadContent } from '../kb/load.mjs';
import { buildRows, toSQL } from '../kb/build.mjs';
import { makeD1 } from './helpers/d1.mjs';
import { handleApi } from '../worker/api.js';
import { configureApi, boot, _reset } from '../src/kb.js';

globalThis.window ??= globalThis;
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });

const db = makeD1(toSQL(buildRows(await loadContent('content'), { dates: new Map(), version: 'v9', builtAt: '2026-10-23T00:00:00Z' }), await readFile('kb/schema.sql', 'utf8')));
const get = async (p) => (await handleApi(new URL(`https://vet.test${p}`), db)).json();
before(async () => {
  globalThis.fetch = async (url) => { const u = new URL(String(url), 'https://vet.test'); return new Response(JSON.stringify(await get(u.pathname + u.search))); };
  configureApi(); _reset(); await boot();
});
const flags = async () => (await get('/api/reference')).blocks.find((b) => b.id === 'flags').data.flags;

// ───────── 今天 ─────────
test('今天：有保存的对话 → “继续上次的病例”显示第一问前 40 字；没有 → “描述病例，问病例助手”', async () => {
  const { todayHTML } = await import('../src/app/views/today.js');
  const q = '3 岁公猫，一天多次蹲猫砂盆，每次尿很少，一直舔生殖器，精神也不太好，昨天开始不吃东西了，主人很着急';
  const withChat = todayHTML({ chat: q, recent: [], flags: await flags(), meta: {} });
  assert.ok(withChat.includes('继续上次的病例') && withChat.includes(`${[...q].slice(0, 40).join('')}…`));
  const none = todayHTML({ chat: null, recent: [], flags: await flags(), meta: {} });
  assert.ok(none.includes('描述病例，问病例助手') && none.includes('href="/ask"'));
});

test('今天：最近看过显示 5 条并带相对时间；为空时显示红旗征前 3 条所链接的疾病', async () => {
  const { todayHTML } = await import('../src/app/views/today.js');
  const now = Date.now();
  const recent = ['gdv', 'uo', 'ckd', 'mmvd', 'hcm', 'ivdd'].map((id, i) => ({ id, type: 'disease', name: id, at: now - i * 3600e3 - 60e3 }));
  const html = todayHTML({ chat: null, recent, flags: await flags(), meta: {}, now });
  assert.equal((html.match(/class="row recent-row"/g) || []).length, 5);
  assert.ok(html.includes('刚刚') || html.includes('1 分钟前'));
  assert.ok(html.includes('data-act="clear"'));
  const empty = todayHTML({ chat: null, recent: [], flags: await flags(), meta: {}, now });
  const ids = [...empty.matchAll(/class="row recent-row" href="\/disease\/([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, (await flags()).filter((f) => f.id).slice(0, 3).map((f) => f.id));
  assert.ok(!empty.includes('data-act="clear"'), '没有可清空的');
});

test('今天：红旗征卡片带急症图标和文字；误食毒物指向 /reference?to=toxins；数据版本在底部', async () => {
  const { todayHTML } = await import('../src/app/views/today.js');
  const html = todayHTML({ chat: null, recent: [], flags: await flags(), meta: { version: 'v9', builtAt: '2026-10-23T00:00:00Z' } });
  assert.match(html, /class="flag"[^>]*><b><svg class="ic/);
  assert.ok(html.includes('href="/reference?to=toxins"'));
  assert.ok(html.includes('href="/reference?to=flags"'));
  assert.ok(html.includes('数据版本 v9') && html.includes('2026-10-23'));
  assert.ok(html.includes('data-act="search"') && html.includes('href="/settings"'));
});
