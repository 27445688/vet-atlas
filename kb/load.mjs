// Reads content/ (the knowledge base's single source of truth) into one Content object.
// YAML problems in every file are collected and thrown together, each with file and line,
// so a maintainer editing on GitHub sees all mistakes in one check run.
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { parseDocument } from 'yaml';

export class ContentError extends Error {
  constructor(issues) {
    super(issues.map((i) => `${i.file}:${i.line}: ${i.message}`).join('\n'));
    this.issues = issues;
  }
}

const COLLECTIONS = ['structures', 'diseases', 'topics', 'reference'];
const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);

export async function loadContent(dir) {
  const issues = [];
  const rel = (f) => path.relative(process.cwd(), f);
  // _file is non-enumerable so it never leaks into comparisons or the database.
  const tag = (obj, file) => Object.defineProperty(obj, '_file', { value: rel(file) });

  async function read(file) {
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
    return tag(value, file);
  }

  async function list(sub) {
    const d = path.join(dir, sub);
    let names;
    try { names = (await readdir(d)).filter((n) => n.endsWith('.yaml')).sort(); } catch { return []; }
    const docs = await Promise.all(names.map((n) => read(path.join(d, n))));
    return docs.filter(Boolean);
  }

  const sysFile = path.join(dir, 'systems.yaml'), srcFile = path.join(dir, 'sources.yaml');
  const [systemsDoc, sourcesDoc, epiDocs, ...cols] = await Promise.all([read(sysFile), read(srcFile), list('epi'), ...COLLECTIONS.map(list)]);
  if (issues.length) throw new ContentError(issues);

  const systems = (systemsDoc.systems ?? []).map((s) => tag(s, sysFile)).sort(byOrder);
  const sources = (sourcesDoc.sources ?? []).map((s) => tag(s, srcFile));
  const [structures, diseases, topics, reference] = cols.map((c) => c.sort(byOrder));
  const compareDoc = epiDocs.find((d) => path.basename(d._file) === 'compare.yaml');
  return {
    systems, tiers: sourcesDoc.tiers ?? {}, sources, structures, diseases, topics, reference,
    epi: { datasets: epiDocs.filter((d) => d !== compareDoc), compare: compareDoc?.rows ?? [] },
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
