// content/ → build/kb.sql (full rebuild of the D1 database). Usage:
//   node tools/build-data.mjs [--content content] [--out build/kb.sql] [--extra dir-of-topic-yaml]   (--extra: local preview only)
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { loadContent, loadDir } from '../kb/load.mjs';
import { buildRows, toSQL } from '../kb/build.mjs';
import { gitDates, contentVersion, reviewChanged } from '../kb/git.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const { values } = parseArgs({ options: { content: { type: 'string', default: 'content' }, out: { type: 'string', default: 'build/kb.sql' }, extra: { type: 'string' } } });

const c = await loadContent(values.content);
if (values.extra) c.topics.push(...(await loadDir(values.extra)));
const files = [...c.structures, ...c.diseases, ...c.topics, ...c.reference, ...c.epi.datasets].map((e) => e._file);
const reviewed = [...c.structures, ...c.diseases, ...c.topics, ...c.reference].filter((e) => e.review?.status === 'reviewed').map((e) => e._file);
const rows = buildRows(c, { dates: gitDates(root, files), reviewChanged: reviewChanged(root, reviewed), version: contentVersion(root), builtAt: new Date().toISOString() });
await mkdir(path.dirname(values.out), { recursive: true });
await writeFile(values.out, toSQL(rows, await readFile('kb/schema.sql', 'utf8')));
console.log(`${values.out}: ` + Object.entries(rows).map(([t, r]) => `${t} ${r.length}`).join(' · '));
