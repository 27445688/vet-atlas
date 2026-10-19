import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadContent } from '../kb/load.mjs';
import { buildRows, toSQL } from '../kb/build.mjs';
import { makeD1 } from './helpers/d1.mjs';

const schema = await readFile('kb/schema.sql', 'utf8');
const opts = { dates: new Map(), version: 'abc1234', builtAt: '2026-10-19T00:00:00Z' };
const dbOf = async (c, o = opts) => makeD1(toSQL(buildRows(c, o), schema));
const min = () => loadContent('tests/fixtures/content-min');

test('content-min 生成的 SQL 可导入并查询', async () => {
  const db = await dbOf(await min());
  assert.equal((await db.prepare("SELECT count(*) n FROM entries WHERE type='structure'").first()).n, 2);
  assert.equal((await db.prepare("SELECT value FROM meta WHERE key='version'").first()).value, 'abc1234');
  assert.deepEqual(JSON.parse((await db.prepare("SELECT value FROM meta WHERE key='counts'").first()).value), { structure: 2, disease: 1, topic: 1, reference: 1, source: 2 });
});

test('结构–疾病链接双向合并去重', async () => {
  const db = await dbOf(await min()); // heart 写了 mmvd，mmvd 也写了 heart
  const { results } = await db.prepare("SELECT a, b, kind FROM links WHERE kind='sd'").all();
  assert.deepEqual(results, [{ a: 'heart', b: 'mmvd', kind: 'sd' }]);
});

test('引用编号：句内按出现顺序，条目级补在后', async () => {
  const c = await min();
  c.sources.push({ id: 'c3', tier: 'C', title: 't', who: 'w', year: 2020 });
  const lungs = c.structures.find((s) => s.id === 'lungs');
  lungs.summary = '甲[@acvim_mmvd]乙[@msd]'; lungs.sources = ['msd', 'c3'];
  const db = await dbOf(c);
  const { results } = await db.prepare("SELECT source_id, pos, inline FROM citations WHERE entry_id='lungs' ORDER BY pos").all();
  assert.deepEqual(results, [{ source_id: 'acvim_mmvd', pos: 1, inline: 1 }, { source_id: 'msd', pos: 2, inline: 1 }, { source_id: 'c3', pos: 3, inline: 0 }]);
});

test('含单引号与换行的文字原样往返', async () => {
  const c = await min(); c.structures[1].summary = "O'Neill 说\n第二行 'x'";
  const db = await dbOf(c);
  assert.equal((await db.prepare("SELECT summary FROM entries WHERE id='lungs'").first()).summary, "O'Neill 说\n第二行 'x'");
});

test('search_text 已规范化，含别名与症状', async () => {
  const db = await dbOf(await min());
  const t = (await db.prepare("SELECT search_text FROM entries WHERE id='mmvd'").first()).search_text;
  assert.ok(t.includes('mmvd') && t.includes('二尖瓣病') && t.includes('左侧收缩期杂音'));
  assert.ok(!t.includes('[@') && !t.includes(' '));
});

test('搜索词（keywords）进入 search_text，但不算别名', async () => {
  const c = await min(); c.diseases[0].keywords = ['心脏杂音', '老年犬咳嗽'];
  const db = await dbOf(c);
  const r = await db.prepare("SELECT search_text, aliases FROM entries WHERE id='mmvd'").first();
  assert.ok(r.search_text.includes('老年犬咳嗽'));
  assert.deepEqual(JSON.parse(r.aliases), ['MMVD', '二尖瓣病']);
});

test('示意图配置在生成时补全物种与性别', async () => {
  const db = await dbOf(await min());
  const body = JSON.parse((await db.prepare("SELECT body FROM entries WHERE id='mmvd'").first()).body);
  assert.deepEqual(body.figure, { structures: ['heart'], species: 'dog', sex: 'male' });
});

test('审核后修改标记与最后更新日期', async () => {
  const c = await min();
  Object.assign(c.diseases[0].review, { status: 'reviewed', by: '张医生', date: '2026-10-01' });
  const db = await dbOf(c, { ...opts, dates: new Map([[c.diseases[0]._file, '2026-10-19']]), reviewChanged: new Set([c.diseases[0]._file]) });
  const r = await db.prepare("SELECT updated_at, changed_after_review, reviewed_by FROM entries WHERE id='mmvd'").first();
  assert.deepEqual(r, { updated_at: '2026-10-19', changed_after_review: 1, reviewed_by: '张医生' });  // 审核后隔几天才提交（最后更新晚于审核日期）但之后没有再改：不算
  const db2 = await dbOf(c, { ...opts, dates: new Map([[c.diseases[0]._file, '2026-10-19']]) });
  assert.equal((await db2.prepare("SELECT changed_after_review AS x FROM entries WHERE id='mmvd'").first()).x, 0);
});

test('真实 content/ 全量生成：每个内容文件都成为一行', async () => {
  const c = await loadContent('content');
  const db = await dbOf(c);
  const n = async (q) => (await db.prepare(q).first()).n;
  assert.equal(await n("SELECT count(*) n FROM entries WHERE type='structure'"), 104); // fixed by the 3D models
  assert.equal(await n("SELECT count(*) n FROM entries WHERE type='disease'"), c.diseases.length);
  assert.equal(await n("SELECT count(*) n FROM entries WHERE type='reference'"), c.reference.length);
  assert.equal(await n("SELECT count(*) n FROM sources"), c.sources.length);
  assert.equal(await n("SELECT count(*) n FROM epi_compare"), 10);
});

test('只在疾病侧声明的结构关联，也出现在结构的相关疾病里（反之亦然）', async () => {
  const c = await min();
  c.diseases.push({ ...c.diseases[0], id: 'lungx', name: '肺病', order: 20, structures: ['lungs'], figure: { structures: ['lungs'] } });
  c.structures.find((s) => s.id === 'heart').diseases.push('lungx'); // declared only on the structure side
  const db = await dbOf(c);
  const body = async (id) => JSON.parse((await db.prepare('SELECT body FROM entries WHERE id = ?').bind(id).first()).body);
  assert.deepEqual((await body('lungs')).diseases, ['lungx']);
  assert.deepEqual((await body('lungx')).structures, ['lungs', 'heart']);
});

test('全球研究卡片和位次对照写入数据库', async () => {
  const db = await dbOf(await min());
  const { results } = await db.prepare('SELECT id, ord, body FROM epi_studies ORDER BY ord').all();
  assert.deepEqual(results.map((r) => r.id), ['sample-jp', 'sample-us']);
  assert.deepEqual(JSON.parse(results[0].body).series[0].rows[0], ['循环系统', '循環器疾患', 4.6, 'mmvd']);
  const g = await db.prepare("SELECT body FROM epi_global WHERE key='ranks'").first();
  assert.equal(JSON.parse(g.body).dog.rows[0].name, '心脏');
  const s = await db.prepare("SELECT cited_by FROM sources WHERE id='msd'").first();
  assert.ok(s.cited_by >= 1);
});
