import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { gitDates, contentVersion } from '../kb/git.mjs';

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
