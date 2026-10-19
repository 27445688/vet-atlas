// content/ → build/kb.sql (full rebuild of the D1 database). Usage:
//   node tools/build-data.mjs [--content content] [--out build/kb.sql]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { loadContent } from '../kb/load.mjs';
import { buildRows, toSQL } from '../kb/build.mjs';
import { gitDates, contentVersion } from '../kb/git.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const { values } = parseArgs({ options: { content: { type: 'string', default: 'content' }, out: { type: 'string', default: 'build/kb.sql' } } });

const c = await loadContent(values.content);
const files = [...c.structures, ...c.diseases, ...c.topics, ...c.reference, ...c.epi.datasets].map((e) => e._file);
const rows = buildRows(c, { dates: gitDates(root, files), version: contentVersion(root), builtAt: new Date().toISOString() });
await mkdir(path.dirname(values.out), { recursive: true });
await writeFile(values.out, toSQL(rows, await readFile('kb/schema.sql', 'utf8')));
console.log(`${values.out}: ` + Object.entries(rows).map(([t, r]) => `${t} ${r.length}`).join(' · '));
