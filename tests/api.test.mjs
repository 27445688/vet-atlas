import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadContent } from '../kb/load.mjs';
import { buildRows, toSQL } from '../kb/build.mjs';
import { handleApi } from '../worker/api.js';
import { entryIndex } from '../worker/kb.js';
import { makeD1 } from './helpers/d1.mjs';
import { normalize } from '../src/kb/normalize.js';

const schema = await readFile('kb/schema.sql', 'utf8');
const opts = { dates: new Map(), version: 'abc1234', builtAt: '2026-10-19T00:00:00Z' };
const review = { status: 'pending', by: null, date: null };
const disease = (o) => ({ system: 'cardiovascular', urgency: 'urgent', structures: ['heart'], figure: { structures: ['heart'] }, risk: '—', dx: ['检查'], tx: ['治疗'], prognosis: '—', tips: ['要点'], sources: ['msd'], review, ...o });

const c = await loadContent('tests/fixtures/content-min');
c.diseases.push(
  disease({ id: 'hcm', name: '猫肥厚型心肌病', en: 'Hypertrophic cardiomyopathy', species: ['cat'], order: 20, summary: '左心室向心性肥厚。', signs: ['张口呼吸、呼吸急促', '后肢突然瘫痪', '严重时休克'] }),
  disease({ id: 'gdv', name: '胃扩张-扭转', en: 'Gastric dilatation–volvulus', species: ['dog'], urgency: 'emergency', order: 30, aliases: ['GDV', '胃扭转'], summary: '胃扭转导致休克。', risk: '生命体征不稳时尽快手术。', signs: ['干呕却吐不出东西', '腹部膨胀'] }),
);
const db = makeD1(toSQL(buildRows(c, opts), schema));
const realDb = makeD1(toSQL(buildRows(await loadContent('content'), opts), schema));
const raw = (p, d = db) => handleApi(new URL('https://vet.test' + p), d);
const get = async (p, d) => (await raw(p, d)).json();
const hit = (j, id) => j.groups.some((g) => g.items.some((i) => i.id === id));

test('meta 返回版本与计数', async () => {
  const j = await get('/api/meta');
  assert.equal(j.version, 'abc1234');
  assert.equal(j.counts.disease, 3);
  assert.deepEqual(j.review, { reviewed: 0, pending: 7, changedAfterReview: 0 });
});

test('index 只含轻量字段，含系统与链接', async () => {
  const j = await get('/api/index');
  assert.ok(!('summary' in j.entries[0]) && !('body' in j.entries[0]));
  assert.deepEqual(j.entries.find((e) => e.id === 'heart').species, ['dog', 'cat']);
  assert.equal(j.systems.length, 2);
  assert.ok(j.links.some(([a, b, k]) => a === 'heart' && b === 'mmvd' && k === 'sd'));
});

test('list/disease 返回卡片字段并按 order 排序', async () => {
  const j = await get('/api/list/disease');
  assert.deepEqual(j.items.map((d) => d.id), ['mmvd', 'hcm', 'gdv']);
  assert.deepEqual(j.items[0].figure, { structures: ['heart'], species: 'dog', sex: 'male' });
  // Aliases and signs reach the list as the search text (normalized), not as their own fields.
  assert.ok(j.items[2].search.includes('gdv') && j.items[2].search.includes('胃扭转'));
  assert.ok(j.items[1].search.includes('张口呼吸'));
  assert.equal((await raw('/api/list/banana')).status, 404);
});

test('entry 返回正文、按引用顺序的来源与关联条目；不存在为 404', async () => {
  const j = await get('/api/entry/mmvd');
  assert.equal(j.entry.summary, '二尖瓣退行性变，犬最常见的获得性心脏病。[@acvim_mmvd]');
  assert.deepEqual(j.sources.map((s) => s.id), ['acvim_mmvd', 'msd']);
  assert.deepEqual(j.entry.review, review);
  assert.ok(j.related.some((r) => r.id === 'heart' && r.type === 'structure'));
  const nf = await raw('/api/entry/nope');
  assert.equal(nf.status, 404);
  assert.deepEqual(await nf.json(), { error: 'not_found' });
});

test('1 个字、2 个字、多词、全角缩写与症状都能搜到', async () => {
  assert.ok(hit(await get('/api/search?q=猫'), 'hcm'));
  assert.ok(hit(await get('/api/search?q=心脏'), 'heart'));
  assert.ok(hit(await get('/api/search?q=猫 呼吸'), 'hcm'));
  assert.ok(!hit(await get('/api/search?q=猫 呼吸'), 'gdv'));
  assert.ok(hit(await get('/api/search?q=ＧＤＶ'), 'gdv'));
  assert.ok(hit(await get('/api/search?q=gdv'), 'gdv'));
  assert.ok(hit(await get('/api/search?q=干呕'), 'gdv'));
});

test('名称命中排在正文命中之前，并给出片段', async () => {
  const j = await get('/api/search?q=心肌病');
  const items = j.groups.find((g) => g.type === 'disease').items;
  assert.equal(items[0].id, 'hcm');
  const s = (await get('/api/search?q=干呕')).groups[0].items[0];
  assert.ok(s.snippet.includes('干呕'));
});

test('特殊字符不报错，也不被当作通配符', async () => {
  for (const q of ['%', '_', "'", '"', '\\', 'x'.repeat(500), '   ', '%心%', '[@msd]']) {
    assert.equal((await raw('/api/search?q=' + encodeURIComponent(q))).status, 200, q);
  }
  assert.deepEqual((await get('/api/search?q=%')).groups, []);
  assert.deepEqual((await get('/api/search?q=')).groups, []);
});

test('sources 含被引用次数与分级', async () => {
  const j = await get('/api/sources');
  assert.equal(j.tiers.A.name, 'A 级 · 指南共识');
  assert.equal(j.sources.find((s) => s.id === 'msd').citedBy, 8); // 7 条条目 + 数据页
});

test('reference 返回速查块与解析后的来源', async () => {
  const j = await get('/api/reference');
  assert.equal(j.blocks[0].id, 'vitals');
  assert.equal(j.blocks[0].sources[0].id, 'msd');
  assert.equal(j.blocks[0].data.vitals[0].key, 'hr');
});

test('epi 形状与旧模块一致', async () => {
  const j = await get('/api/epi', realDb);
  assert.deepEqual(j.dog.precise[0], ['牙周病', 'Periodontal disease', 12.52, 12.09, 12.97, 'periodontal']);
  assert.deepEqual(j.cat.grouped[0], ['牙科疾病', 'Dental disorder', 21.2]);
  assert.deepEqual(j.dog.meta, { n: 22333, clinics: 784, year: 2016, withDisorder: 14704, source: 'vc_dog', sampleNote: null });
  assert.equal(j.cat.meta.clinics, null);
  assert.ok(j.cat.meta.sampleNote.includes('[@vc_catdm19]'), '猫样本卡片的说明来自内容文件，带出处');
  assert.ok(j.kpis.some((k) => k.value === 350.6), '数据页的数字卡片来自 global.yaml');
  assert.ok(j.compareNote.includes('[@vc_dog]'), '犬猫对比图下的结论来自 compare.yaml，带出处');
  assert.deepEqual(j.compare[0], ['牙科疾病', 14.1, 21.2]);
});

test('未知接口 404', async () => {
  assert.equal((await raw('/api/nothing')).status, 404);
});

test('路径里的错误编码返回 404 而不是崩溃', async () => {
  assert.equal((await raw('/api/entry/%E0%A4%A')).status, 404);
});

test('摘要命中排在只在症状等后文命中的前面', async () => {
  const items = (await get('/api/search?q=休克')).groups.find((g) => g.type === 'disease').items;
  assert.deepEqual(items.map((i) => i.id), ['gdv', 'hcm']); // gdv 摘要里有“休克”，hcm 只在症状里有
});

test('分组按最佳匹配排序：名称命中的速查块排在正文命中的疾病之前', async () => {
  const j = await get('/api/search?q=生命体征');
  assert.deepEqual(j.groups.map((g) => g.type), ['reference', 'disease']);
});

test('epi 附带全球研究卡片、位次对照和口径说明', async () => {
  const j = await get('/api/epi');
  assert.deepEqual(j.studies.map((s) => s.id), ['sample-jp', 'sample-us']);
  assert.equal(j.studies[1].series[0].rows[1][3], 'new');
  assert.equal(j.ranks.dog.cols[0].label, '英国 VetCompass 2016');
  assert.ok(j.notes[0].includes('[@msd]'));
});

test('一句病例描述（所有词同时命中太少时）按相关度补足结果', async () => {
  const j = await get(`/api/search?q=${encodeURIComponent('3岁公猫一天多次蹲猫砂盆，尿很少')}`, realDb);
  const ids = (j.groups.find((g) => g.type === 'disease')?.items ?? []).map((i) => i.id);
  assert.ok(ids.includes('fic') || ids.includes('uo'), ids.join());
  const g = await get('/api/search?q=gdv', realDb);
  assert.equal(g.groups.find((x) => x.type === 'disease').items[0].id, 'gdv');
});

// Cloudflare D1 refuses LIKE patterns over 50 bytes ("LIKE or GLOB pattern too complex"); a Chinese
// sentence is one long term at 3 bytes per character. Local SQLite has no such limit, so imitate it.
const d1Strict = (inner) => ({
  prepare(q) {
    const st = inner.prepare(q);
    return { bind(...args) {
      if (/LIKE/.test(q) && args.some((a) => typeof a === 'string' && new TextEncoder().encode(a).length > 50)) throw new Error('D1_ERROR: LIKE or GLOB pattern too complex: SQLITE_ERROR');
      return st.bind(...args);
    } };
  },
});

test('一句很长的中文病例描述不触发 D1 的 LIKE 长度限制，仍按相关度返回结果', async () => {
  const strict = d1Strict(realDb);
  const r = await raw(`/api/search?q=${encodeURIComponent('大型犬晚饭后干呕吐不出来，肚子越来越胀')}`, strict);
  assert.equal(r.status, 200);
  const ids = (await r.json()).groups.flatMap((g) => g.items.map((i) => i.id));
  assert.ok(ids.slice(0, 3).includes('gdv'), ids.join());
  assert.equal((await (await raw('/api/search?q=gdv', strict)).json()).groups[0].items[0].id, 'gdv');
});

test('列表类型只认已知的几种（__proto__ 之类返回 404）；控制字符不会匹配所有条目', async () => {
  for (const t of ['__proto__', 'constructor', 'toString']) assert.equal((await raw(`/api/list/${t}`)).status, 404, t);
  const j = await get('/api/search?q=%01');
  assert.deepEqual(j.groups, []);
});

test('搜索：完整病名或器官名排在最前并标记 exact；摘要里不出现条目 id', async () => {
  const s = await get(`/api/search?q=${encodeURIComponent('心脏')}`, realDb);
  assert.equal(s.groups[0].type, 'structure'); assert.equal(s.groups[0].items[0].id, 'heart'); assert.equal(s.groups[0].items[0].exact, true);
  const a = await get(`/api/search?q=${encodeURIComponent('猫哮喘')}`, realDb);
  assert.equal(a.groups[0].items[0].id, 'felineAsthma'); assert.equal(a.groups[0].items[0].exact, true);
  const t = await get(`/api/search?q=${encodeURIComponent('三毛滴虫')}`, realDb);
  const snips = t.groups.flatMap((g) => g.items.map((i) => i.snippet ?? '')).join('\n');
  assert.ok(!/tritrichomonas/.test(snips), snips);
});

test('搜索：犬/狗/猫按物种筛选而不是当作字面文字；同一档内按相关度排序，主要疾病排在前面', async () => {
  const species = new Map((await get('/api/list/disease', realDb)).items.map((d) => [d.id, d.species]));
  const diseases = async (q) => (await get(`/api/search?q=${encodeURIComponent(q)}`, realDb)).groups.find((g) => g.type === 'disease')?.items.map((i) => i.id) ?? [];
  for (const q of ['犬 呕吐', '狗 呕吐', '猫 腹泻', '猫腹泻']) {
    const ids = await diseases(q);
    assert.ok(ids.slice(0, 3).includes('acuteGE'), `${q}: ${ids.join()}`);
  }
  for (const q of ['犬 呕吐', '狗 呕吐', '狗呕吐']) {
    const ids = await diseases(q);
    const catOnly = ids.filter((id) => !species.get(id).includes('dog'));
    assert.deepEqual(catOnly, [], `${q}: ${catOnly.join()}`);
  }
  const cats = await diseases('猫 腹泻');
  assert.deepEqual(cats.filter((id) => !species.get(id).includes('cat')), []);
  // A species word that starts a short name is part of the name; the whole query still decides "exact".
  const fpv = (await get(`/api/search?q=${encodeURIComponent('猫瘟')}`, realDb)).groups[0].items[0];
  assert.equal(fpv.id, 'panleukopenia'); assert.equal(fpv.exact, true);
  const asthma = (await get(`/api/search?q=${encodeURIComponent('猫哮喘')}`, realDb)).groups[0].items[0];
  assert.equal(asthma.id, 'felineAsthma'); assert.equal(asthma.exact, true);
  // Reference blocks have no species and stay in the results.
  assert.ok(hit(await get(`/api/search?q=${encodeURIComponent('犬 心率')}`, realDb), 'vitals'));
});

test('搜索：症状词不是别名，不标记 exact（回车不会直接打开某个急症）；英文只按整词命中名称', async () => {
  for (const q of ['过敏', '黄疸', '高热', '晕厥', '流产', '抽搐', '瘫痪', '多饮多尿']) {
    const j = await get(`/api/search?q=${encodeURIComponent(q)}`, realDb);
    const exact = j.groups.flatMap((g) => g.items).filter((i) => i.exact).map((i) => i.id);
    assert.deepEqual(exact, [], q);
    assert.ok(j.groups.length, `${q} 仍能通过正文搜到`);
  }
  assert.ok(!hit(await get('/api/search?q=specific', realDb), 'fic'));
  const fic = (await get('/api/search?q=FIC', realDb)).groups[0].items[0];
  assert.equal(fic.id, 'fic'); assert.equal(fic.exact, true);
  // Symptom words moved from aliases to keywords still find the entry they used to name.
  for (const [q, id] of [['抽搐', 'epilepsy'], ['寄生虫', 'roundworms'], ['凝血障碍', 'vwd'], ['猫咳嗽', 'felineAsthma'], ['打呼噜', 'boas']]) {
    assert.ok(hit(await get(`/api/search?q=${encodeURIComponent(q)}`, realDb), id), q);
  }
});

test('疾病列表卡片带上全站搜索用的规范化文本（含 keywords），疾病库筛选框按同样的规则找条目', async () => {
  const j = await get('/api/list/disease', realDb);
  const ep = j.items.find((i) => i.id === 'epilepsy');
  const { entry } = await get('/api/entry/epilepsy', realDb);
  assert.ok(entry.keywords?.length, '这一条有 keywords');
  for (const k of entry.keywords) assert.ok(ep.search.includes(normalize(k)), k);
  assert.ok(!('signs' in ep) && !('keywords' in ep), '卡片不再重复携带症状和搜索词');
});

// Records every SQL statement a handler prepares.
const logged = (inner) => { const sql = []; return { sql, prepare(q) { sql.push(q); return inner.prepare(q); } }; };

test('搜索在内存里按词匹配：不再每次搜索都把匹配的整行（含正文）从 D1 读出来', async () => {
  const d = logged(makeD1(toSQL(buildRows(c, opts), schema)));
  await get('/api/search?q=心', d); // builds the in-memory index once
  d.sql.length = 0;
  const j = await get('/api/search?q=心脏', d);
  assert.ok(hit(j, 'heart'));
  assert.ok(!d.sql.some((q) => /LIKE/.test(q)), d.sql.join('\n'));
  assert.ok(d.sql.length <= 1, `每次搜索最多只读一次版本号：\n${d.sql.join('\n')}`);
});

test('索引缓存：并发的冷启动只建一次；同一版本号重新发布（builtAt 不同）时重建', async () => {
  const d = logged(makeD1(toSQL(buildRows(c, opts), schema)));
  const builds = () => d.sql.filter((q) => /search_text FROM entries/.test(q)).length;
  const [a, b] = await Promise.all([entryIndex(d), entryIndex(d)]);
  assert.equal(a, b); assert.equal(builds(), 1);
  const d2 = makeD1(toSQL(buildRows(c, { ...opts, version: 'abc1234-dirty' }), schema));
  const first = await entryIndex(d2);
  assert.equal(await entryIndex(d2), first);
  // Same version, newer build: what redeploying an uncommitted (-dirty) tree looks like.
  d2.exec("UPDATE meta SET value = '2026-10-20T00:00:00Z' WHERE key = 'builtAt'");
  assert.notEqual(await entryIndex(d2), first);
});
