import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadContent } from '../kb/load.mjs';

const FIX = 'tests/fixtures/content-min';
async function copyFixtureWith(overrides) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'kb-'));
  await cp(FIX, dir, { recursive: true });
  for (const [f, text] of Object.entries(overrides)) await writeFile(path.join(dir, f), text);
  return dir;
}

test('读取最小内容集', async () => {
  const c = await loadContent(FIX);
  assert.equal(c.structures.length, 2);
  assert.equal(c.structures[0].id, 'heart');
  assert.equal(c.diseases[0].figure.structures[0], 'heart');
  assert.equal(c.structures[0]._file, 'tests/fixtures/content-min/structures/heart.yaml');
  assert.ok(!Object.keys(c.structures[0]).includes('_file'));
  assert.equal(c.systems.length, 2);
  assert.equal(c.tiers.A.name, 'A 级 · 指南共识');
  assert.equal(c.sources[1].id, 'acvim_mmvd');
  assert.equal(c.reference[0].data.vitals[0].key, 'hr');
  assert.equal(c.epi.datasets[0].n, 22333);
  assert.deepEqual(c.epi.compare, [['心脏病', 2.83, 6.0]]);
});

test('YAML 错误带文件名和行号，且一次报全', async () => {
  const dir = await copyFixtureWith({ 'structures/heart.yaml': 'id: heart\nname: 心脏\nname: 重复\n', 'diseases/mmvd.yaml': 'id: mmvd\n\tname: x\n' });
  await assert.rejects(loadContent(dir), (e) => {
    assert.equal(e.issues.length, 2);
    for (const i of e.issues) { assert.ok(i.file.endsWith('.yaml')); assert.ok(i.line > 0); }
    return true;
  });
});

test('空文件和非键值结构被报出', async () => {
  const dir = await copyFixtureWith({ 'structures/lungs.yaml': '', 'topics/triage.yaml': '- a\n- b\n' });
  await assert.rejects(loadContent(dir), (e) => e.issues.length === 2);
});

test('loadDir 读取单独一个目录里的条目（本地预览用）', async () => {
  const { loadDir } = await import('../kb/load.mjs');
  const list = await loadDir('tests/fixtures/topics');
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'triage-sample');
  assert.equal(list[0]._file, 'tests/fixtures/topics/triage-sample.yaml');
});

test('sources.yaml 里的条目写成纯文字时报出文件和位置', async () => {
  const dir = await copyFixtureWith({ 'sources.yaml': 'tiers: {}\nsources:\n  - msd\n' });
  await assert.rejects(loadContent(dir), (e) => e.issues.some((i) => i.file.endsWith('sources.yaml') && i.message.includes('第 1 项')));
});

test('读取全球流行病学：研究卡片、位次对照和口径说明', async () => {
  const c = await loadContent(FIX);
  assert.deepEqual(c.epi.studies.map((s) => s.id), ['sample-jp', 'sample-us']);
  assert.equal(c.epi.studies[0]._file, 'tests/fixtures/content-min/epi/global/sample-jp.yaml');
  assert.equal(c.epi.datasets.length, 1, 'global.yaml 不是数据集');
  assert.equal(c.epi.global.ranks.dog.cols.length, 2);
  assert.equal(c.epi.global.notes.length, 1);
});

test('扩展名写成 .yml 的条目被报出，而不是悄悄从网站上消失', async () => {
  const dir = await copyFixtureWith({ 'diseases/extra.yml': 'id: extra\n' });
  await assert.rejects(loadContent(dir), (e) => e.issues.some((i) => i.file.endsWith('extra.yml') && i.message.includes('.yaml')));
});
