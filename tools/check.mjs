// Knowledge-base check (run locally and on every GitHub push): YAML syntax, content rules,
// and 1:1 coverage between knowledge entries and the procedural 3D models. Run: npm run check
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadContent, ContentError } from '../kb/load.mjs';
import { validate } from '../kb/validate.mjs';
import { reviewChanged } from '../kb/git.mjs';
import { buildAnimal } from '../src/three/animal.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);

let c;
try { c = await loadContent('content'); } catch (e) {
  if (!(e instanceof ContentError)) throw e;
  console.log(`✗ ${e.issues.length} 处 YAML 格式问题：`);
  for (const i of e.issues) console.log(`  ${i.file}:${i.line}  ${i.message}`);
  process.exit(1);
}

// Every 3D part id with its system; geometry must be finite.
const modelIds = new Map(), geomErrors = [];
for (const sp of ['dog', 'cat']) for (const sex of ['male', 'female']) {
  for (const p of buildAnimal(sp, sex)) {
    modelIds.set(p.id, p.sys);
    const pos = p.geo.attributes.position.array;
    if (pos.some((v) => !Number.isFinite(v))) geomErrors.push(`src/three: ${sp}/${sex} ${p.id} 含非数值顶点`);
  }
}

const reviewed = [...c.structures, ...c.diseases, ...c.topics, ...c.reference].filter((e) => e.review?.status === 'reviewed').map((e) => e._file);
const { errors, warnings } = validate(c, { modelIds, allBlocks: true, reviewChanged: reviewChanged(root, reviewed) });
errors.push(...geomErrors);

console.log(`结构 ${c.structures.length} · 疾病 ${c.diseases.length} · 指引 ${c.topics.length} · 速查块 ${c.reference.length} · 来源 ${c.sources.length}`);
if (warnings.length) { console.log(`\n⚠ ${warnings.length} 条警告：`); for (const w of warnings) console.log('  ' + w); }
if (errors.length) { console.log(`\n✗ ${errors.length} 个错误：`); for (const e of errors) console.log('  ' + e); process.exit(1); }
console.log('\n✓ 校验通过');
