import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { _reset, boot, ApiError } from '../src/kb.js';
import * as disease from '../src/views/disease.js';
import * as topic from '../src/views/topic.js';

// The index loaded when the tab opened: one structure, one disease. Later deploys may add entries.
const INDEX = {
  meta: { version: 'v1' }, systems: [{ id: 'cardiovascular', name: '心血管', color: '#c0392b', order: 10 }], links: [],
  entries: [
    { id: 'heart', type: 'structure', name: '心脏', system: 'cardiovascular', species: ['dog', 'cat'] },
    { id: 'mmvd', type: 'disease', name: '二尖瓣病', system: 'cardiovascular', species: ['dog'] },
  ],
};
const review = { status: 'pending' };
const DISEASE = (id) => ({ id, type: 'disease', name: id === 'mmvd' ? '二尖瓣病' : '新增的病', en: 'x', system: 'cardiovascular', species: ['dog'], urgency: 'routine', structures: ['heart'], figure: { structures: ['heart'] }, summary: '概述', risk: '—', signs: ['症状'], dx: ['诊断'], tx: ['治疗'], prognosis: '—', tips: ['要点'], epi: [{ sp: 'dog', rank: 3, pct: 2.13 }], review, updated: '2026-10-19' });
const EPI = { dog: { meta: { year: 2016, n: 22333 } }, cat: { meta: { year: 2019, n: 18249 } } };
// Like main.js: the index is loaded before any page's load().
async function serve(routes) {
  globalThis.fetch = async (url) => {
    const r = routes[url];
    if (r === undefined) return new Response('{"error":"not_found"}', { status: 404 });
    if (typeof r === 'number') return new Response('{"error":"x"}', { status: r });
    return new Response(JSON.stringify(r), { status: 200 });
  };
  await boot();
}
beforeEach(() => _reset());

test('打开很久的标签页：索引里还没有的新疾病照常打开（问服务器），而不是 404', async () => {
  await serve({ '/api/index': INDEX, '/api/entry/newOne': { entry: DISEASE('newOne'), sources: [], related: [] }, '/api/epi': EPI });
  const data = await disease.load({ arg: 'newOne' });
  assert.equal(data.d.name, '新增的病');
  await assert.rejects(disease.load({ arg: 'heart' }), (e) => e instanceof ApiError && e.status === 404, '结构不是疾病');
  await assert.rejects(disease.load({ arg: 'nope' }), (e) => e instanceof ApiError && e.status === 404);
});

test('流行病学数据读不到时，疾病页照常显示（只少了患病率卡片）', async () => {
  await serve({ '/api/index': INDEX, '/api/entry/mmvd': { entry: DISEASE('mmvd'), sources: [], related: [] }, '/api/epi': 500 });
  const data = await disease.load({ arg: 'mmvd' });
  const el = { innerHTML: '' };
  disease.render(el, { arg: 'mmvd' }, data);
  assert.ok(el.innerHTML.includes('二尖瓣病') && !el.innerHTML.includes('n=22,333'));
});

test('指引：索引里还没有的新指引照常打开；不是指引的条目仍是 404', async () => {
  const t = { id: 'newGuide', type: 'topic', name: '新指引', kind: 'workflow', species: ['dog'], summary: '概述', sections: [{ heading: '一', text: '内容' }], review, updated: '2026-10-19' };
  await serve({ '/api/index': INDEX, '/api/entry/newGuide': { entry: t, sources: [], related: [] }, '/api/entry/mmvd': { entry: DISEASE('mmvd'), sources: [], related: [] } });
  assert.equal((await topic.load({ arg: 'newGuide' })).t.name, '新指引');
  await assert.rejects(topic.load({ arg: 'mmvd' }), (e) => e instanceof ApiError && e.status === 404);
});

test('首页：流行病学或速查数据读不到时照常打开', async () => {
  globalThis.window ??= globalThis;
  globalThis.matchMedia ??= () => ({ matches: true });
  const home = await import('../src/views/home.js');
  await serve({ '/api/index': INDEX, '/api/epi': 500, '/api/reference': { blocks: [] } });
  const data = await home.load();
  assert.equal(data.epi, null);
  assert.ok(data.ref);
});
