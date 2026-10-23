// The iOS app's screens, as HTML from their data (no DOM needed), and the logic behind 设置.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadContent } from '../kb/load.mjs';
import { buildRows, toSQL } from '../kb/build.mjs';
import { makeD1 } from './helpers/d1.mjs';
import { handleApi } from '../worker/api.js';
import { configureApi, boot, _reset, kb } from '../src/kb.js';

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
  assert.deepEqual(PROVIDERS_UI.map((p) => p.id), ['dashscope', 'gemini', 'deepseek', 'anthropic']);
});

test('keys：在浏览器里（没有原生钥匙串）只存在内存，状态只给末四位', async () => {
  const keys = await import('../src/app/keys.js');
  await keys.set('gemini', '  AIzaSy-test-1234 ');
  assert.equal(await keys.get('gemini'), 'AIzaSy-test-1234');
  assert.deepEqual(await keys.status(), { dashscope: null, gemini: '····1234', deepseek: null, anthropic: null });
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

// ───────── 疾病 ─────────
const R = (path, arg) => ({ path, arg, params: new URLSearchParams() });
const diseaseData = async (id) => { const e = await get(`/api/entry/${id}`); return { d: e.entry, sources: e.sources, epi: await get('/api/epi') }; };
const rowIds = (html) => [...html.matchAll(/class="row d-row" href="\/disease\/([^"]+)"/g)].map((m) => m[1]);
const ALL = { q: '', sp: 'all', sys: 'all', u: 'all' };

test('疾病列表：筛选“猫 呕吐”与网页结果相同（同一个 filterDiseases）；一批 30 条；没有结果时可清除筛选', async () => {
  const { listHTML, BATCH } = await import('../src/app/views/diseases.js');
  const { filterDiseases } = await import('../src/kb/disease-filter.js');
  const { items } = await get('/api/list/disease');
  assert.equal(BATCH, 30);
  const st = { ...ALL, q: '猫 呕吐' };
  const want = filterDiseases(items, st).map((d) => d.id);
  assert.ok(want.length > 0);
  assert.deepEqual(rowIds(listHTML(items, st, BATCH)), want.slice(0, BATCH));
  assert.equal(rowIds(listHTML(items, ALL, BATCH)).length, 30);
  const catEmergency = { ...ALL, sp: 'cat', u: 'emergency' };
  const html = listHTML(items, catEmergency, 999);
  assert.deepEqual(rowIds(html), filterDiseases(items, catEmergency).map((d) => d.id));
  assert.match(html, /<span class="badge [a-z]+"><svg class="ic[^>]*>.*?<\/svg>急症<\/span>/, '急症带图标和文字');
  const none = listHTML(items, { ...ALL, q: '没有这种病zzz' }, BATCH);
  assert.ok(none.includes('没有符合条件的疾病') && none.includes('data-act="reset"'));
});

test('疾病详情：可折叠各节的标题与网页相同，默认展开临床症状和实习要点', async () => {
  const web = await import('../src/views/disease.js');
  const { diseaseHTML } = await import('../src/app/views/disease.js');
  const clean = (s) => s.replace(/<span class="n">\d+<\/span>|<svg[\s\S]*?<\/svg>|<[^>]+>/g, '').trim();
  for (const id of ['uo', 'ckd']) {
    const data = await diseaseData(id), el = {};
    web.render(el, R('/disease', id), data);
    const webTitles = [...el.innerHTML.matchAll(/<h2>([\s\S]*?)<\/h2>/g)].map((m) => clean(m[1])).filter((t) => t !== '资料来源');
    const html = diseaseHTML(data);
    const folds = [...html.matchAll(/<details class="fold"( open)?><summary>([\s\S]*?)<\/summary>/g)];
    assert.deepEqual(folds.map((m) => clean(m[2])), webTitles, id);
    assert.deepEqual(folds.filter((m) => m[1]).map((m) => clean(m[2])), ['临床症状', '实习要点'], id);
  }
});

test('疾病详情：缺少 epi、figure、keywords、aliases、diff 时照常渲染；急症顶部有红色提示条；有数据时显示 VetCompass 与示意图', async () => {
  const { diseaseHTML } = await import('../src/app/views/disease.js');
  const { d, sources } = await diseaseData('uo');
  const { epi, figure, keywords, aliases, diff, ...bare } = d;
  const html = diseaseHTML({ d: bare, sources, epi: null });
  assert.ok(html.includes(d.name) && html.includes('临床症状'));
  assert.ok(!html.includes('VetCompass') && !html.includes('class="fig-frame"'));
  assert.ok(html.indexOf('class="emergency-bar"') < html.indexOf('<h1'), '提示条在最上面');
  const ckd = diseaseHTML(await diseaseData('ckd'));
  assert.ok(ckd.includes('VetCompass') && ckd.includes('class="fig-frame"') && ckd.includes('犬猫差异'));
  assert.ok(!ckd.includes('class="emergency-bar"'));
  assert.ok(ckd.includes('href="/anatomy?') && ckd.includes('上一种') && ckd.includes('下一种'));
});

test('疾病详情：索引里没有的新疾病照常打开；不是疾病的 id 是 404', async () => {
  const { load } = await import('../src/app/views/disease.js');
  await assert.rejects(load(R('/disease', 'heart')), (e) => e.status === 404);
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = new URL(String(url), 'https://vet.test'), j = await get(u.pathname + u.search);
    if (u.pathname === '/api/index') j.entries = j.entries.filter((e) => e.id !== 'uo');
    return new Response(JSON.stringify(j));
  };
  try {
    _reset(); await boot();
    assert.equal((await load(R('/disease', 'uo'))).d.id, 'uo');
  } finally { globalThis.fetch = real; _reset(); await boot(); }
});

// ───────── 速查 ─────────
test('速查目录：10 块两列卡片，顺序同接口（按 order）；“更多”里有数据和来源，指引 0 篇时没有指引入口', async () => {
  const { directoryHTML } = await import('../src/app/views/reference.js');
  const { blocks } = await get('/api/reference');
  const html = directoryHTML(blocks, { topics: 0 });
  const ids = [...html.matchAll(/class="ref-card" href="\/reference\?to=([^"]+)"/g)].map((m) => m[1]);
  assert.equal(ids.length, 10);
  assert.deepEqual(ids, blocks.map((b) => b.id));
  assert.ok(html.includes('href="/data"') && html.includes('href="/sources"'));
  assert.ok(!html.includes('href="/guides"'));
  assert.ok(directoryHTML(blocks, { topics: 3 }).includes('href="/guides"'));
});

test('/reference?to=flags 只渲染红旗征一块；不认识的 to 显示目录', async () => {
  const view = await import('../src/app/views/reference.js');
  const data = await get('/api/reference');
  const one = view.pageHTML({ path: '/reference', params: new URLSearchParams('to=flags') }, data, { topics: 0 });
  assert.equal((one.match(/class="ref-sec"/g) || []).length, 1);
  assert.ok(one.includes('id="flags"') && one.includes('class="flag"') && !one.includes('class="ref-card"'));
  assert.equal(view.title({ params: new URLSearchParams('to=flags') }, data), '急诊红旗征');
  const unknown = view.pageHTML({ path: '/reference', params: new URLSearchParams('to=nope') }, data, { topics: 0 });
  assert.ok(unknown.includes('class="ref-card"') && !unknown.includes('class="ref-sec"'));
  assert.equal(view.title({ params: new URLSearchParams('to=nope') }, data), '速查');
});

test('数据页：分段按钮五部分（英国 · 各国 · 位次对照 · 口径说明 · 生命体征），一次只渲染一个部分', async () => {
  const { segHTML, PART_LABELS } = await import('../src/app/views/data.js');
  const { renderData, DATA_PARTS } = await import('../src/views/data.js');
  assert.deepEqual(DATA_PARTS.map((p) => PART_LABELS[p]), ['英国', '各国', '位次对照', '口径说明', '生命体征']);
  const seg = segHTML('notes');
  assert.ok(seg.startsWith('<div class="lseg data-seg"'), '液态分段控件，可拖动切换');
  assert.deepEqual([...seg.matchAll(/data-v="([a-z]+)"/g)].map((m) => m[1]), DATA_PARTS);
  assert.match(seg, /aria-checked="true" class="on" data-v="notes"/);
  const [epi, ref, src] = await Promise.all([get('/api/epi'), get('/api/reference'), get('/api/sources')]);
  const el = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] };
  renderData(el, { epi, ref, src }, { only: 'notes' });
  assert.ok(el.innerHTML.includes('§ IV') && !/§ (I|II|III|V)</.test(el.innerHTML));
  assert.ok(el.innerHTML.includes('class="kpis"') && el.innerHTML.includes('数据来源'));
});

// ───────── 3D ─────────
test('抽屉三档：收起露出 96 pt、半高露出屏高 45%（都在 Dock 之上），全高盖住整屏和 Dock；上拖超过 60 pt 升一档、下拖降一档', async () => {
  const { drawerHeight, nextDrawerState } = await import('../src/app/views/atlas.js');
  const dock = 60 + 8 + 34; // the Dock, its gap and the home indicator
  assert.equal(drawerHeight('collapsed', 852, 34), 96 + dock);
  assert.equal(drawerHeight('half', 852, 34), Math.round(852 * 0.45) + dock);
  assert.equal(drawerHeight('full', 852, 34), 852);
  assert.equal(drawerHeight('collapsed', 667, 0), 96 + 68);
  const steps = [['collapsed', -61, 'half'], ['collapsed', -59, 'collapsed'], ['half', -61, 'full'], ['full', -200, 'full'],
    ['full', 61, 'half'], ['half', 61, 'collapsed'], ['collapsed', 200, 'collapsed'], ['half', 30, 'half'], ['half', -400, 'full']];
  for (const [from, dy, to] of steps) assert.equal(nextDrawerState(from, dy), to, `${from} ${dy}`);
});

test('抽屉动时画布不变尺寸：镜头画面往上挪被盖住部分的一半，让模型落在露出来那块的中间；全高时按半高算；跟手拖到哪挪到哪', async () => {
  const { drawerHeight, viewShift } = await import('../src/app/views/atlas.js');
  const H = 852, sb = 34, top = (s) => H - drawerHeight(s, H, sb);
  assert.equal(viewShift(top('collapsed'), H, sb), (drawerHeight('collapsed', H, sb) - 22) / 2);
  assert.equal(viewShift(top('half'), H, sb), (drawerHeight('half', H, sb) - 22) / 2);
  assert.equal(viewShift(0, H, sb), viewShift(top('half'), H, sb), '全高盖住整个舞台，模型停在半高时的位置');
  const mid = (top('collapsed') + top('half')) / 2;
  assert.equal(viewShift(mid, H, sb), (viewShift(top('collapsed'), H, sb) + viewShift(top('half'), H, sb)) / 2, '拖到一半，挪一半');
  assert.equal(viewShift(H, H, sb), 0, '抽屉完全不在屏幕上就不挪');
});

test('挪镜头画面用相机的视图偏移（画布真实宽高），不改画布尺寸；画布还没尺寸时什么也不做', async () => {
  const { aimView } = await import('../src/app/views/atlas.js');
  const calls = []; let drawn = 0;
  const viewer = { renderer: { domElement: { clientWidth: 393, clientHeight: 793 } }, camera: { setViewOffset: (...a) => calls.push(a) }, invalidate: () => drawn++ };
  aimView(viewer, 99);
  assert.deepEqual(calls, [[393, 793, 0, 99, 393, 793]]);
  assert.equal(drawn, 1);
  aimView({ ...viewer, renderer: { domElement: { clientWidth: 0, clientHeight: 0 } } }, 99);
  aimView(null, 99);
  assert.equal(calls.length, 1);
});

test('3D 舞台铺到底（抽屉是玻璃，透出后面的模型），方位球跟着被盖住的高度往上走', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile('src/app/styles/atlas.css', 'utf8');
  assert.match(css, /\.stage \{[^}]*bottom: 0;/);
  assert.ok(!css.includes('--stage-bottom'), '不再按抽屉改舞台尺寸');
  assert.match(css, /\.v-compass \{[^}]*translate: 0 calc\(-1 \* var\(--stage-cover, 0px\)\)/);
});

test('3D 地址：?s=uterus 直接用母犬模型；只有猫有的结构切到猫；s 不是结构、sys 不认识时不算', async () => {
  const { atlasState } = await import('../src/kb/atlas.js');
  const at = (q) => atlasState(new URLSearchParams(q), kb);
  assert.deepEqual(at('s=uterus'), { sp: 'dog', sex: 'female', sel: 'uterus', sys: null });
  assert.deepEqual(at('sp=dog&s=clavicle'), { sp: 'cat', sex: 'male', sel: 'clavicle', sys: null });
  assert.deepEqual(at('sp=cat&sex=female&s=gdv&sys=nope'), { sp: 'cat', sex: 'female', sel: null, sys: null });
  assert.deepEqual(at('sys=cardiovascular&sp=bird'), { sp: 'dog', sex: 'male', sel: null, sys: 'cardiovascular' });
});

test('结构查找不分全半角、大小写和空白；中文、英文、拉丁名都能找到', async () => {
  const { structureMatches } = await import('../src/kb/atlas.js');
  const heart = kb.get('heart');
  for (const q of ['心脏', 'heart', 'ＨＥＡＲＴ', 'Cor', ' c o r ', '']) assert.ok(structureMatches(heart, q), JSON.stringify(q));
  assert.ok(!structureMatches(heart, '肝'));
});

// ───────── 病例助手 ─────────
const CATALOG = [{ id: 'q', label: '通义千问', provider: 'dashscope', vision: true }, { id: 'g', label: 'Gemini', provider: 'gemini', vision: true }, { id: 'd', label: 'DeepSeek', provider: 'deepseek', vision: false }];

test('病例助手：没有任何 key 时不显示输入框，显示“先在设置里填写大模型的 key”和去设置；有 key 只用那几家的模型', async () => {
  const { askHTML, appConfig } = await import('../src/app/views/ask.js');
  const none = appConfig({ catalog: CATALOG }, new Set(), null);
  assert.equal(none.enabled, false); assert.equal(none.noKey, true);
  const html = askHTML(none);
  assert.ok(!html.includes('<textarea') && html.includes('先在设置里填写大模型的 key') && html.includes('href="/settings"'));
  const some = appConfig({ catalog: CATALOG }, new Set(['deepseek']), 'q');
  assert.deepEqual(some.models.map((m) => m.id), ['d']);
  assert.equal(some.default, 'd'); assert.equal(some.enabled, true);
  assert.ok(askHTML(some).includes('<textarea'));
  const off = appConfig({ enabled: false, error: true, models: [], default: null }, new Set(['gemini']), null);
  assert.equal(off.noKey, false); assert.equal(off.error, true); assert.equal(off.enabled, false);
  assert.ok(askHTML(off).includes('<textarea') && askHTML(off).includes('data-act="retry-config"'), '读不到配置：照样能问（先列本站知识），并能重试');
});

test('模型面板只列已填 key 的模型；带照片时不能看图的置灰并说明', async () => {
  const { appConfig, modelSheetHTML } = await import('../src/app/views/ask.js');
  const cfg = appConfig({ catalog: CATALOG }, new Set(['gemini', 'deepseek']), 'g');
  const plain = modelSheetHTML(cfg.models, 'g', { needVision: false });
  assert.deepEqual([...plain.matchAll(/data-model="([^"]+)"/g)].map((m) => m[1]), ['g', 'd']);
  assert.ok(!plain.includes('disabled'));
  assert.match(plain, /data-model="g"[^>]*aria-checked="true"/);
  const photos = modelSheetHTML(cfg.models, 'g', { needVision: true });
  assert.match(photos, /data-model="d"[^>]*disabled/);
  assert.ok(photos.includes('不能看图片'));
});

test('key 无效（auth）或没带 key（401）时，回答下方有“去设置检查”；别的错误没有', async () => {
  const { footFor } = await import('../src/app/views/ask.js');
  const t = (errorCode, error) => ({ q: 'x', answer: '', refs: [], status: 'error', error, errorCode });
  const auth = footFor(t('auth', 'AI 服务拒绝了访问'), true);
  assert.ok(auth.includes('key 无效或已过期') && auth.includes('href="/settings"') && auth.includes('去设置检查') && auth.includes('data-retry'));
  const missing = footFor(t('http_401', '请先在设置里填写大模型的 key。'), false);
  assert.ok(missing.includes('请先在设置里填写大模型的 key。') && missing.includes('去设置检查') && !missing.includes('data-retry'));
  assert.ok(!footFor(t('quota', '额度不足'), true).includes('去设置检查'));
  assert.ok(footFor({ q: 'x', answer: 'ok', refs: [], status: 'done', model: 'g' }, true, () => 'Gemini').includes('Gemini'));
});

test('从搜索选“问 AI”会自动提问一次（handOver → takePending）；?q= 只填进输入框', async () => {
  const { takeQuestion } = await import('../src/app/views/ask.js');
  const { configureChatStorage, handOver } = await import('../src/ai/session.js');
  const m = new Map();
  configureChatStorage(() => ({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }));
  handOver('3 岁公猫尿不出');
  assert.deepEqual(takeQuestion(new URLSearchParams()), { ask: '3 岁公猫尿不出' });
  assert.equal(takeQuestion(new URLSearchParams()), null, '只问一次');
  assert.deepEqual(takeQuestion(new URLSearchParams('q=猫呕吐')), { fill: '猫呕吐' });
});

test('保存失败时说出原因和错误码（钥匙串的 -34018 是签名不带钥匙串权限）', async () => {
  const { saveErrorText } = await import('../src/app/settings-model.js');
  assert.equal(saveErrorText({ code: '-34018' }), '没能保存：这个安装包的签名没有钥匙串权限（错误 -34018）。');
  assert.equal(saveErrorText({ code: '-25308' }), '没能保存：设备锁屏时不能写入，解锁后再试（错误 -25308）。');
  assert.equal(saveErrorText({ code: '-50' }), '没能保存，再试一次（错误 -50）。');
  assert.equal(saveErrorText(new Error('x')), '没能保存，再试一次。');
});

test('签名没有钥匙串权限时，key 存在 App 自己的受保护文件里；keys 记得每把 key 存在哪', async () => {
  const keys = await import('../src/app/keys.js');
  const box = new Map();
  keys._setNative({
    get: async ({ key }) => ({ value: box.get(key) ?? null, storage: box.has(key) ? 'file' : null }),
    set: async ({ key, value }) => { box.set(key, value); return { storage: 'file' }; },
    remove: async ({ key }) => { box.delete(key); },
  });
  try {
    assert.equal(keys.isNative(), true);
    assert.equal(await keys.set('deepseek', ' sk-1234 \n'), 'file');
    assert.equal(box.get('ai-key:deepseek'), 'sk-1234');
    assert.equal(await keys.get('deepseek'), 'sk-1234');
    assert.deepEqual([...(await keys.storages())], ['file']);
    await keys.remove('deepseek');
    assert.deepEqual([...(await keys.storages())], []);
  } finally { keys._setNative(null); }
  assert.equal(keys.isNative(), false);
});

test('设置里的 key 说明按实际存放位置写', async () => {
  const { keyNote } = await import('../src/app/settings-model.js');
  assert.match(keyNote(new Set(['keychain'])), /^key 只存在本机钥匙串；/);
  assert.match(keyNote(new Set()), /^key 只存在本机钥匙串；/);
  const file = keyNote(new Set(['file']));
  assert.match(file, /^key 只存在这台手机上：/);
  assert.ok(file.includes('App 自己的受保护存储') && file.includes('不进备份') && file.includes('费用记在你自己的账户上'));
});
