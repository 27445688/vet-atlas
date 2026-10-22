// Reads content/ (the knowledge base's single source of truth) into one Content object.
// YAML problems in every file are collected and thrown together, each with file and line,
// so a maintainer editing on GitHub sees all mistakes in one check run.
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { parseDocument } from 'yaml';
import { isRecord } from '../src/kb/guards.js';

export class ContentError extends Error {
  constructor(issues) {
    super(issues.map((i) => `${i.file}:${i.line}: ${i.message}`).join('\n'));
    this.issues = issues;
  }
}

const COLLECTIONS = ['structures', 'diseases', 'topics', 'reference'];
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);

export async function loadContent(dir) {
  const issues = [];
  const rel = (f) => path.relative(process.cwd(), f);
  // _file is non-enumerable so it never leaks into comparisons or the database.
  const tag = (obj, file) => Object.defineProperty(obj, '_file', { value: rel(file) });

  // lists: top-level keys that must hold a list of “字段: 值” items (systems.yaml, sources.yaml).
  async function read(file, lists = []) {
    let text;
    try { text = await readFile(file, 'utf8'); } catch (e) {
      issues.push({ file: rel(file), line: 1, message: '文件不存在或无法读取' });
      return null;
    }
    const doc = parseDocument(text, { uniqueKeys: true, prettyErrors: true });
    if (doc.errors.length) {
      for (const e of doc.errors) issues.push({ file: rel(file), line: e.linePos?.[0]?.line ?? 1, message: e.message.split('\n')[0] });
      return null;
    }
    const value = doc.toJS();
    if (!isRecord(value)) {
      issues.push({ file: rel(file), line: 1, message: '文件为空，或顶层不是“字段: 值”的结构' });
      return null;
    }
    const lineAt = (node) => (node?.range ? text.slice(0, node.range[0]).split('\n').length : 1);
    let ok = true;
    for (const key of lists) {
      const v = value[key], node = doc.get(key, true);
      if (v === undefined || v === null) continue;
      if (!Array.isArray(v)) { issues.push({ file: rel(file), line: lineAt(node), message: `${key} 应为列表（每项以 “- ” 开头）` }); ok = false; continue; }
      v.forEach((item, i) => {
        if (!isRecord(item)) { issues.push({ file: rel(file), line: lineAt(node.items?.[i]), message: `${key} 第 ${i + 1} 项应为“字段: 值”结构` }); ok = false; }
      });
    }
    return ok ? tag(value, file) : null;
  }

  async function list(sub) {
    const d = path.join(dir, sub);
    let names;
    try { names = await readdir(d); } catch { return []; }
    // Only .yaml files are read; an entry saved as .yml would silently vanish from the site.
    for (const n of names.filter((x) => x.endsWith('.yml'))) issues.push({ file: rel(path.join(d, n)), line: 1, message: '扩展名应为 .yaml（.yml 文件不会被读取）' });
    names = names.filter((n) => n.endsWith('.yaml')).sort();
    const docs = await Promise.all(names.map((n) => read(path.join(d, n))));
    return docs.filter(Boolean);
  }

  const sysFile = path.join(dir, 'systems.yaml'), srcFile = path.join(dir, 'sources.yaml');
  const [systemsDoc, sourcesDoc, epiDocs, studies, ...cols] = await Promise.all([read(sysFile, ['systems']), read(srcFile, ['sources']), list('epi'), list('epi/global'), ...COLLECTIONS.map(list)]);
  if (issues.length) throw new ContentError(issues);

  const systems = (systemsDoc.systems ?? []).map((s) => tag(s, sysFile)).sort(byOrder);
  const sources = (sourcesDoc.sources ?? []).map((s) => tag(s, srcFile));
  const [structures, diseases, topics, reference] = cols.map((c) => c.sort(byOrder));
  // epi/: VetCompass datasets, plus two special files: compare.yaml (dog vs cat rows and the note under
  // the chart) and global.yaml (number cards, cross-country rank matrix and notes). epi/global/: one
  // file per study card on the data page.
  const special = (name) => epiDocs.find((d) => path.basename(d._file) === name);
  const tagged = (v, file) => (file && v && typeof v === 'object' ? Object.defineProperty(v, '_file', { value: file }) : v);
  const compareDoc = special('compare.yaml'), globalDoc = special('global.yaml');
  return {
    systems, tiers: sourcesDoc.tiers ?? {}, sources, structures, diseases, topics, reference,
    epi: {
      datasets: epiDocs.filter((d) => d !== compareDoc && d !== globalDoc), compare: tagged(compareDoc?.rows ?? [], compareDoc?._file),
      compareNote: compareDoc?.note ?? null,
      studies: studies.sort(byOrder),
      global: globalDoc ? Object.defineProperty({ notes: globalDoc.notes ?? [], ranks: globalDoc.ranks ?? {}, kpis: globalDoc.kpis ?? [] }, '_file', { value: globalDoc._file }) : { notes: [], ranks: {}, kpis: [] },
    },
  };
}

// One folder of entries on its own (used to preview extra content locally, e.g. sample guides).
export async function loadDir(dir) {
  const issues = [], docs = [];
  for (const n of (await readdir(dir)).filter((x) => x.endsWith('.yaml')).sort()) {
    const file = path.join(dir, n);
    const doc = parseDocument(await readFile(file, 'utf8'), { uniqueKeys: true, prettyErrors: true });
    if (doc.errors.length) { for (const e of doc.errors) issues.push({ file, line: e.linePos?.[0]?.line ?? 1, message: e.message.split('\n')[0] }); continue; }
    docs.push(Object.defineProperty(doc.toJS(), '_file', { value: path.relative(process.cwd(), file) }));
  }
  if (issues.length) throw new ContentError(issues);
  return docs.sort(byOrder);
}
