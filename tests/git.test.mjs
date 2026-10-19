import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { gitDates, contentVersion, reviewChanged } from '../kb/git.mjs';

const today = new Date().toISOString().slice(0, 10);
async function repo() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'kbgit-'));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: dir, env: { ...process.env, GIT_COMMITTER_DATE: '2026-01-02T03:04:05Z', GIT_AUTHOR_DATE: '2026-01-02T03:04:05Z' } });
  git('init', '-q');
  await mkdir(path.join(dir, 'content'));
  await writeFile(path.join(dir, 'content/a.yaml'), 'id: a\n');
  await writeFile(path.join(dir, 'content/b.yaml'), 'id: b\n');
  git('add', '.'); git('commit', '-q', '-m', 'init');
  return { dir, git };
}

test('gitDates：已提交文件取提交日期，改过或未跟踪的取今天', async () => {
  const { dir } = await repo();
  await writeFile(path.join(dir, 'content/b.yaml'), 'id: b\nname: x\n');
  await writeFile(path.join(dir, 'content/c.yaml'), 'id: c\n');
  const d = gitDates(dir, ['content/a.yaml', 'content/b.yaml', 'content/c.yaml']);
  assert.equal(d.get('content/a.yaml'), '2026-01-02');
  assert.equal(d.get('content/b.yaml'), today);
  assert.equal(d.get('content/c.yaml'), today);
});

test('contentVersion：提交号，content 有改动时加 -dirty，非仓库为 local', async () => {
  const { dir } = await repo();
  assert.match(contentVersion(dir), /^[0-9a-f]{7,}$/);
  await writeFile(path.join(dir, 'content/a.yaml'), 'id: a\nname: y\n');
  assert.match(contentVersion(dir), /^[0-9a-f]{7,}-dirty$/);
  assert.equal(contentVersion(await mkdtemp(path.join(os.tmpdir(), 'nogit-'))), 'local');
});

test('reviewChanged：只有审核那次提交之后又改过内容，才算“审核后有修改”', async () => {
  const { dir, git } = await repo();
  const rv = (date) => `review: { status: reviewed, by: x, date: ${date} }\n`;
  // a：审核日期早于提交日期（审核后隔天才提交），之后没有再改 → 不算
  await writeFile(path.join(dir, 'content/a.yaml'), 'id: a\n' + rv('2025-12-01'));
  // b：审核提交后，同一天又改了内容 → 算
  await writeFile(path.join(dir, 'content/b.yaml'), 'id: b\n' + rv('2026-01-02'));
  git('add', '.'); git('commit', '-q', '-m', 'review');
  await writeFile(path.join(dir, 'content/b.yaml'), 'id: b\nname: 改\n' + rv('2026-01-02'));
  git('commit', '-qam', 'edit');
  assert.deepEqual([...reviewChanged(dir, ['content/a.yaml', 'content/b.yaml'])], ['content/b.yaml']);
  // 未提交的内容修改也算；未提交、但同时改了审核行（重新审核）不算
  await writeFile(path.join(dir, 'content/a.yaml'), 'id: a\nname: 改\n' + rv('2025-12-01'));
  await writeFile(path.join(dir, 'content/b.yaml'), 'id: b\nname: 再改\n' + rv('2026-01-03'));
  assert.deepEqual([...reviewChanged(dir, ['content/a.yaml', 'content/b.yaml'])], ['content/a.yaml']);
});

test('reviewChanged：多行写法的 review（status/by/date 各占一行）同样适用', async () => {
  const { dir, git } = await repo();
  const f = 'content/a.yaml', file = path.join(dir, f);
  const block = (status, by, date) => `review:\n  status: ${status}\n  by: ${by}\n  date: ${date}\n`;
  await writeFile(file, 'id: a\nname: 原文\n' + block('pending', 'null', 'null'));
  git('commit', '-qam', 'pending');
  // 只改审核信息（review: 这一行本身没变）→ 不算
  await writeFile(file, 'id: a\nname: 原文\n' + block('reviewed', 'X', '2026-11-02'));
  git('commit', '-qam', 'review');
  assert.deepEqual([...reviewChanged(dir, [f])], []);
  // 审核后改了内容 → 算（未提交时也算）
  await writeFile(file, 'id: a\nname: 改过\n' + block('reviewed', 'X', '2026-11-02'));
  assert.deepEqual([...reviewChanged(dir, [f])], [f]);
  git('commit', '-qam', 'edit');
  assert.deepEqual([...reviewChanged(dir, [f])], [f]);
  // 重新审核（改日期）→ 未提交和提交后都不再算
  await writeFile(file, 'id: a\nname: 改过\n' + block('reviewed', 'X', '2026-11-09'));
  assert.deepEqual([...reviewChanged(dir, [f])], []);
  git('commit', '-qam', 're-review');
  assert.deepEqual([...reviewChanged(dir, [f])], []);
});

test('reviewChanged：git 进程数不随审核文件数增长（几百个已审核文件时不拖慢部署）', async () => {
  const { dir, git } = await repo();
  const rv = 'review: { status: reviewed, by: x, date: 2026-01-01 }\n';
  const files = [];
  for (let i = 0; i < 8; i++) { const f = `content/r${i}.yaml`; files.push(f); await writeFile(path.join(dir, f), `id: r${i}\n${rv}`); }
  git('add', '.'); git('commit', '-q', '-m', 'review');
  await writeFile(path.join(dir, 'content/r3.yaml'), `id: r3\nname: 改\n${rv}`);
  git('commit', '-qam', 'edit');
  await writeFile(path.join(dir, 'content/r5.yaml'), `id: r5\nname: 未提交\n${rv}`);
  const count = (fs) => { let n = 0; const out = reviewChanged(dir, fs, { onGit: () => n++ }); return { n, out: [...out].sort() }; };
  const one = count(files.slice(0, 1)), all = count(files);
  assert.deepEqual(all.out, ['content/r3.yaml', 'content/r5.yaml']);
  assert.ok(one.n > 0, '统计到了 git 调用');
  assert.equal(all.n, one.n, `1 个文件 ${one.n} 次，8 个文件 ${all.n} 次`);
});
