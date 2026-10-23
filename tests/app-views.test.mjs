// The iOS app's screens, as HTML from their data (no DOM needed), and the logic behind 设置.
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

// ───────── 设置 ─────────
test('cleanKey 去掉首尾空白和换行；key 状态只显示末四位', async () => {
  const { cleanKey, maskKey } = await import('../src/app/settings-model.js');
  assert.equal(cleanKey('  sk-abc123 \n'), 'sk-abc123');
  assert.equal(cleanKey('\n\t'), '');
  assert.equal(maskKey('sk-abc123'), '····c123');
  assert.equal(maskKey(null), null);
});

test('只列出已填 key 那几家的模型；默认模型不在可用列表里时取第一个', async () => {
  const { modelsForKeys, defaultModel, PROVIDERS_UI } = await import('../src/app/settings-model.js');
  const catalog = [{ id: 'q', provider: 'dashscope' }, { id: 'g', provider: 'gemini' }, { id: 'd', provider: 'deepseek' }];
  assert.deepEqual(modelsForKeys(catalog, new Set(['gemini', 'deepseek'])).map((m) => m.id), ['g', 'd']);
  assert.deepEqual(modelsForKeys(catalog, new Set()), []);
  const models = modelsForKeys(catalog, new Set(['gemini', 'deepseek']));
  assert.equal(defaultModel('d', models), 'd');
  assert.equal(defaultModel('q', models), 'g');
  assert.equal(defaultModel(null, []), null);
  assert.deepEqual(PROVIDERS_UI.map((p) => p.id), ['dashscope', 'gemini', 'deepseek']);
});

test('keys：在浏览器里（没有原生钥匙串）只存在内存，状态只给末四位', async () => {
  const keys = await import('../src/app/keys.js');
  await keys.set('gemini', '  AIzaSy-test-1234 ');
  assert.equal(await keys.get('gemini'), 'AIzaSy-test-1234');
  assert.deepEqual(await keys.status(), { dashscope: null, gemini: '····1234', deepseek: null });
  assert.deepEqual([...(await keys.filled())], ['gemini']);
  await keys.remove('gemini');
  assert.equal(await keys.get('gemini'), null);
  assert.equal(keys.isNative(), false);
});

test('key 测试结果的文字', async () => {
  const { checkText } = await import('../src/app/settings-model.js');
  assert.equal(checkText({ ok: true }), '可用');
  assert.equal(checkText({ ok: false, code: 'auth' }), 'key 无效或已过期');
  assert.equal(checkText({ ok: false, code: 'quota' }), '额度或余额不足');
  assert.equal(checkText({ ok: false, code: 'network' }), '网络连接失败');
  assert.equal(checkText({ ok: false, code: 'upstream' }), '服务商暂时不可用');
  assert.equal(checkText({ ok: false, code: 'busy' }), '服务商繁忙，稍后再试');
});
