// Content rules (design §4.3). Errors block publishing; warnings are a to-do list for the maintainer.
// Every message starts with the file it is about, so it can be fixed straight from the GitHub check log.
import path from 'node:path';
import { parseMarkers, findMarkupErrors } from '../src/kb/text.js';

const SPECIES = ['dog', 'cat'];
const URGENCY = ['emergency', 'urgent', 'routine'];
const KINDS = ['workflow', 'exam', 'lab', 'imaging', 'procedure', 'anesthesia', 'inpatient', 'emergency', 'drug', 'nutrition', 'behavior', 'prevention', 'biosecurity', 'communication', 'regulation'];
const TIERS = ['A', 'B', 'C', 'D'];

// Field kinds; a trailing '?' marks an optional field.
const SCHEMA = {
  structure: { id: 'id', name: 'str', latin: 'str', en: 'str', system: 'system', only: 'species?', sex: 'sex?', order: 'int', aliases: 'strList?', summary: 'text', dog: 'text', cat: 'text', clinical: 'textList', diseases: 'idList', sources: 'idList', review: 'review' },
  disease: { id: 'id', name: 'str', en: 'str', system: 'system', species: 'speciesList', urgency: 'urgency', order: 'int', aliases: 'strList?', structures: 'idList', figure: 'figure', epi: 'epiList?', summary: 'text', risk: 'text', signs: 'textList', dx: 'textList', tx: 'textList', prognosis: 'text', tips: 'textList', diff: 'text?', sources: 'idList', review: 'review' },
  topic: { id: 'id', kind: 'kind', name: 'str', en: 'str?', species: 'speciesList', scenario: 'strList', order: 'int', aliases: 'strList?', summary: 'text', sections: 'sections', related: 'idList', sources: 'idList', review: 'review' },
  reference: { id: 'id', name: 'str', short: 'str?', latin: 'str', order: 'int', note: 'text?', footnote: 'text?', sources: 'idList', review: 'review', data: 'obj' },
  system: { id: 'id', name: 'str', en: 'str', latin: 'str', color: 'str', desc: 'str', order: 'int' },
  source: { id: 'id', tier: 'tier', title: 'str', who: 'str', year: 'int', journal: 'str?', doi: 'str?', url: 'str?', note: 'str?', verified: 'bool?' },
  epi: { id: 'id', source: 'id', species: 'species', year: 'int', n: 'int', clinics: 'int?', withDisorder: 'int', precise: 'rows', grouped: 'rows' },
};
const TYPE_NAME = { structure: '结构', disease: '疾病', topic: '临床指引', reference: '速查块' };

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim() !== '';
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const enumMsg = (k, v, opts) => `字段 ${k} 的值 ${v} 不合法（应为 ${opts.join(' / ')}）`;

function checkKind(kind, k, v, ctx) {
  switch (kind) {
    case 'id': return /^[A-Za-z0-9_-]+$/.test(v ?? '') ? null : `字段 ${k} 应为只含字母、数字、-、_ 的 id`;
    case 'str': case 'text': return isStr(v) ? null : `字段 ${k} 应为非空文字`;
    case 'int': return Number.isInteger(v) ? null : `字段 ${k} 应为整数`;
    case 'bool': return typeof v === 'boolean' ? null : `字段 ${k} 应为 true 或 false`;
    case 'obj': return isRecord(v) ? null : `字段 ${k} 应为“字段: 值”结构`;
    case 'strList': case 'textList': return Array.isArray(v) && v.every(isStr) ? null : `字段 ${k} 应为文字列表`;
    case 'idList': return Array.isArray(v) && v.every((x) => /^[A-Za-z0-9_-]+$/.test(x ?? '')) ? null : `字段 ${k} 应为 id 列表`;
    case 'system': return ctx.systems.has(v) ? null : `字段 ${k} 的值 ${v} 不是已知系统`;
    case 'species': return SPECIES.includes(v) ? null : enumMsg(k, v, SPECIES);
    case 'speciesList': {
      if (!Array.isArray(v) || !v.length) return `字段 ${k} 应为非空列表`;
      const bad = v.find((x) => !SPECIES.includes(x));
      return bad === undefined ? null : enumMsg(k, bad, SPECIES);
    }
    case 'sex': return ['male', 'female'].includes(v) ? null : enumMsg(k, v, ['male', 'female']);
    case 'urgency': return URGENCY.includes(v) ? null : enumMsg(k, v, URGENCY);
    case 'kind': return KINDS.includes(v) ? null : enumMsg(k, v, KINDS);
    case 'tier': return TIERS.includes(v) ? null : enumMsg(k, v, TIERS);
    case 'rows': return Array.isArray(v) && v.every(Array.isArray) ? null : `字段 ${k} 应为表格行列表`;
    case 'review': {
      if (!isRecord(v) || !['pending', 'reviewed'].includes(v.status)) return `字段 ${k} 应为 { status: pending|reviewed, by, date }`;
      if (v.status === 'reviewed' && !(isStr(v.by) && isDate(v.date))) return '已审核但缺少审核人或日期（date 格式 YYYY-MM-DD）';
      return null;
    }
    case 'figure': return isRecord(v) && Array.isArray(v.structures) && v.structures.length && (v.species === undefined || SPECIES.includes(v.species))
      ? null : `字段 ${k} 应为 { structures: [结构 id…], species?: dog|cat }`;
    case 'epiList': return Array.isArray(v) && v.every((e) => isRecord(e) && SPECIES.includes(e.sp) && Number.isInteger(e.rank) && typeof e.pct === 'number')
      ? null : `字段 ${k} 应为 [{ sp, rank, pct, label? }] 列表`;
    case 'sections': return Array.isArray(v) && v.length && v.every((s) => isRecord(s) && isStr(s.heading) && (isStr(s.text) || (Array.isArray(s.items) && s.items.length && s.items.every(isStr))))
      ? null : `字段 ${k} 应为 [{ heading, text 或 items }] 列表`;
    default: throw new Error(`unknown kind ${kind}`);
  }
}

// Returns false when the object is too broken for relational checks.
function checkShape(type, obj, ctx, err) {
  const schema = SCHEMA[type];
  for (const k of Object.keys(obj)) if (!(k in schema)) err(obj, `未知字段 ${k}`);
  let ok = true;
  for (const [k, spec] of Object.entries(schema)) {
    const optional = spec.endsWith('?'), kind = spec.replace('?', '');
    if (obj[k] === undefined || obj[k] === null) { if (!optional) { err(obj, `缺少字段 ${k}`); ok = false; } continue; }
    const msg = checkKind(kind, k, obj[k], ctx);
    if (msg) { err(obj, msg); ok = false; }
  }
  return ok;
}

// Every piece of prose in an entry, with a label for “missing citation” messages.
function texts(type, e) {
  const out = [];
  const add = (label, v) => { if (isStr(v)) out.push({ label, text: v }); };
  const addList = (label, list) => (Array.isArray(list) ? list : []).forEach((v, i) => add(`${label}第 ${i + 1} 项`, v));
  if (type === 'structure') { add('摘要', e.summary); add('犬', e.dog); add('猫', e.cat); addList('临床要点', e.clinical); }
  if (type === 'disease') {
    for (const k of ['summary', 'risk', 'prognosis', 'diff']) add(k, e[k]);
    for (const k of ['signs', 'dx', 'tx', 'tips']) addList(k, e[k]);
  }
  if (type === 'topic') {
    add('摘要', e.summary);
    (e.sections ?? []).forEach((s, i) => { add(`第 ${i + 1} 节正文`, s.text); addList(`第 ${i + 1} 节`, s.items); });
  }
  if (type === 'reference') {
    add('说明', e.note); add('脚注', e.footnote);
    const walk = (v) => (typeof v === 'string' ? add('数据', v) : Array.isArray(v) ? v.forEach(walk) : isRecord(v) ? Object.values(v).forEach(walk) : null);
    walk(e.data);
  }
  return out;
}

export function validate(c, opts = {}) {
  const errors = [], warnings = [];
  const fileOf = (o) => o?._file ?? '(未知文件)';
  const err = (o, msg) => errors.push(`${fileOf(o)}: ${msg}`);
  const warn = (o, msg) => warnings.push(o ? `${fileOf(o)}: ${msg}` : msg);

  const ctx = { systems: new Set(c.systems.map((s) => s.id)) };
  c.systems.forEach((s) => checkShape('system', s, ctx, err));
  c.sources.forEach((s) => checkShape('source', s, ctx, err));
  c.epi.datasets.forEach((d) => checkShape('epi', d, ctx, err));

  const sourceIds = new Set(c.sources.map((s) => s.id));
  const cited = new Map(c.sources.map((s) => [s.id, 0]));
  const cite = (id) => cited.has(id) && cited.set(id, cited.get(id) + 1);
  const entries = [
    ...c.structures.map((e) => ['structure', e]), ...c.diseases.map((e) => ['disease', e]),
    ...c.topics.map((e) => ['topic', e]), ...c.reference.map((e) => ['reference', e]),
  ];

  // Ids are one namespace across all entry types (they share one table and one URL space).
  const seen = new Map();
  for (const [, e] of entries) {
    if (e.id && seen.has(e.id)) err(e, `id ${e.id} 重复（另见 ${seen.get(e.id)}）`);
    else if (e.id) seen.set(e.id, fileOf(e));
    if (e._file && e.id && path.basename(e._file) !== `${e.id}.yaml`) err(e, `文件名应为 ${e.id}.yaml`);
  }
  const structureIds = new Set(c.structures.map((s) => s.id)), diseaseIds = new Set(c.diseases.map((d) => d.id));
  const exists = (ids, kind, list, o) => (list ?? []).forEach((x) => { if (!ids.has(x)) err(o, `引用了不存在的${kind} ${x}`); });

  const noInline = [];
  for (const [type, e] of entries) {
    if (!checkShape(type, e, ctx, err) && !e.id) continue;
    for (const s of e.sources ?? []) { if (!sourceIds.has(s)) err(e, `引用了不存在的来源 ${s}`); cite(s); }
    let inline = 0;
    for (const { label, text } of texts(type, e)) {
      for (const m of findMarkupErrors(text)) err(e, `${label}：${m}`);
      const { cites, links } = parseMarkers(text);
      for (const ci of cites) { if (!sourceIds.has(ci.id)) err(e, `${label}：句内引用了未知来源 ${ci.id}`); cite(ci.id); }
      for (const l of links) if (!seen.has(l.id)) err(e, `${label}：链接到不存在的条目 ${l.id}`);
      if (type === 'topic' && !cites.length) err(e, `${label}缺少引用`);
      inline += cites.length;
    }
    if (!inline) noInline.push(e.id);
    if (!inline && !(e.sources ?? []).length) {
      if (type === 'reference') warn(e, `速查块 ${e.id} 没有直接来源（依赖所链接条目的来源）`);
      else err(e, '没有任何来源（既无 sources，也无句内引用）');
    }
    const rv = e.review, changed = opts.dates?.get(fileOf(e));
    if (rv?.status === 'reviewed' && isDate(rv.date) && changed && changed > rv.date) warn(e, `审核后有修改（审核 ${rv.date}，最后修改 ${changed}）`);

    if (type === 'structure') exists(diseaseIds, '疾病', e.diseases, e);
    if (type === 'disease') {
      exists(structureIds, '结构', e.structures, e);
      exists(structureIds, '结构', e.figure?.structures, e);
      const only = (e.figure?.structures ?? []).map((id) => c.structures.find((s) => s.id === id)?.only).find(Boolean);
      if (only && e.figure.species && e.figure.species !== only) err(e, `figure.species 为 ${e.figure.species}，但示意结构只存在于 ${only}`);
    }
    if (type === 'topic') (e.related ?? []).forEach((x) => { if (!seen.has(x)) err(e, `关联了不存在的条目 ${x}`); });
    if (type === 'reference' && e.id === 'flags') (e.data?.flags ?? []).forEach((f) => { if (f.id && !diseaseIds.has(f.id)) err(e, `红旗征关联了不存在的疾病 ${f.id}`); });
    if (type === 'reference' && e.id === 'access') {
      exists(structureIds, '结构', (e.data?.venipuncture ?? []).map((v) => v.id), e);
      exists(structureIds, '结构', (e.data?.injection ?? []).map((r) => r[2]), e);
    }
  }

  for (const d of c.epi.datasets) {
    if (d.source && !sourceIds.has(d.source)) err(d, `引用了不存在的来源 ${d.source}`); else cite(d.source);
    for (const r of d.precise ?? []) if (r[5] && !diseaseIds.has(r[5])) err(d, `流行病学数据关联到不存在的疾病 ${r[5]}`);
  }

  if (opts.modelIds) {
    for (const s of c.structures) {
      const sys = opts.modelIds.get(s.id);
      if (!sys) err(s, `3D 模型中没有 ${s.id}`);
      else if (sys !== s.system) err(s, `${s.id} 的系统 ${s.system} 与 3D 模型中的 ${sys} 不一致`);
    }
    for (const id of opts.modelIds.keys()) if (!structureIds.has(id)) errors.push(`src/three: 3D 模型里的 ${id} 没有知识条目`);
  }

  for (const [id, n] of cited) if (!n) warn(c.sources.find((s) => s.id === id), `来源 ${id} 未被引用`);
  if (noInline.length) warn(null, `${noInline.length} 条仅有条目级引用（没有句内引用），例如：${noInline.slice(0, 10).join(', ')}`);
  return { errors, warnings };
}
