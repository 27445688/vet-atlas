// Content rules (design §4.3). Errors block publishing; warnings are a to-do list for the maintainer.
// Every message starts with the file it is about, so it can be fixed straight from the GitHub check log.
import path from 'node:path';
import { parseMarkers, findMarkupErrors } from '../src/kb/text.js';
import { texts } from './fields.mjs';

const SPECIES = ['dog', 'cat'];
const URGENCY = ['emergency', 'urgent', 'routine'];
const KINDS = ['workflow', 'exam', 'lab', 'imaging', 'procedure', 'anesthesia', 'inpatient', 'emergency', 'drug', 'nutrition', 'behavior', 'prevention', 'biosecurity', 'communication', 'regulation'];
const TIERS = ['A', 'B', 'C', 'D', 'E'];
const POPULATIONS = ['clinic', 'insurance', 'survey', 'hospital'];
const STUDY_KINDS = ['rate', 'ranked', 'single'];

// Field kinds; a trailing '?' marks an optional field.
const SCHEMA = {
  structure: { id: 'id', name: 'str', latin: 'str', en: 'str', system: 'system', only: 'species?', sex: 'sex?', order: 'int', aliases: 'strList?', keywords: 'strList?', summary: 'text', dog: 'text', cat: 'text', clinical: 'textList', diseases: 'idList', sources: 'idList', review: 'review' },
  disease: { id: 'id', name: 'str', en: 'str', system: 'system', species: 'speciesList', urgency: 'urgency', order: 'int', aliases: 'strList?', keywords: 'strList?', structures: 'idList', figure: 'figure', epi: 'epiList?', summary: 'text', risk: 'text', signs: 'textList', dx: 'textList', tx: 'textList', prognosis: 'text', tips: 'textList', diff: 'text?', sources: 'idList', review: 'review' },
  topic: { id: 'id', kind: 'kind', name: 'str', en: 'str?', species: 'speciesList', scenario: 'strList', order: 'int', aliases: 'strList?', keywords: 'strList?', summary: 'text', sections: 'sections', related: 'idList', sources: 'idList', review: 'review' },
  reference: { id: 'id', name: 'str', short: 'str?', latin: 'str', order: 'int', note: 'text?', footnote: 'text?', sources: 'idList', review: 'review', data: 'obj' },
  system: { id: 'id', name: 'str', en: 'str', latin: 'str', color: 'color', desc: 'str', order: 'int' },
  source: { id: 'id', tier: 'tier', title: 'str', who: 'str', year: 'int', journal: 'str?', doi: 'str?', url: 'url?', note: 'str?', verified: 'bool?' },
  epi: { id: 'id', source: 'id', species: 'species', year: 'int', n: 'int', clinics: 'int?', withDisorder: 'int', precise: 'rows', grouped: 'rows' },
  // One card on the data page (content/epi/global/). Row shapes depend on kind, see checkStudy.
  study: { id: 'id', order: 'int', region: 'str', name: 'str', tab: 'str?', source: 'id', period: 'label', population: 'population', n: 'label', metric: 'str', kind: 'studyKind', anchor: 'bool?', decimals: 'int?', series: 'list?', rows: 'list?', note: 'text?', tables: 'list?' },
};

// What the 速查 page reads from each block's data (src/views/reference.js, home.js). A block missing
// here, or data without these keys, would break that page, so the check catches it first.
// list: items with these keys; arrays: keys that must be lists; rows: table rows with n cells; strs: text items.
const VACC = { obj: ['core', 'conditionalCore', 'schedule', 'nonCore', 'notRecommended'], arrays: ['conditionalCore', 'schedule'] };
const BLOCKS = {
  vitals: { vitals: { list: ['key', 'name', 'unit', 'dog', 'cat', 'axis'], arrays: ['dog', 'cat', 'axis'] }, table: { rows: 4 } },
  vaccines: { dog: VACC, cat: VACC, notes: { strs: true } },
  bcs: { bcs: { rows: 3 }, mcs: { rows: 2 } },
  pain: { scales: { list: ['name', 'species', 'text', 'threshold'] } },
  dehydration: { levels: { rows: 2 } },
  toxins: { toxins: { list: ['name', 'sp', 'organ', 'signs', 'note'] } },
  access: { venipuncture: { list: ['site', 'id', 'dog', 'cat'] }, injection: { rows: 3 } },
  flags: { flags: { list: ['title', 'text'] } },
  cpr: { steps: { strs: true } },
  iris: { creatinine: { rows: 3 }, sdma: { rows: 3 } },
};

// The site gives no drug doses (CONTENT.md §5). Caught: a number with a drug amount per kg or per m²
// (0.2 mg/kg, 300 mg/m2, 0.5 U/kg), a dosing interval (q12h) and sid/bid/tid/qid. Lab and physiology
// units (mg/dL, mmol/L, U/L, g/L, mL/kg, mL/kg/h) do not match.
const DOSE = [
  /\d\s*(?:mg|μg|µg|mcg|ug|iu|u|meq|mmol|毫克|微克|国际单位|单位)\s*\/\s*(?:kg|m2|m²|千克|公斤)/i,
  /(?<![a-z])q\s?\d{1,2}\s?h(?![a-z])/i,
  /(?<![a-z])(?:sid|bid|tid|qid)(?![a-z])/i,
];
const doseIn = (text) => DOSE.map((re) => text.match(re)?.[0]).find(Boolean);
const doseMsg = (label, dose) => `${label}：疑似药物剂量“${dose}”（本站不写剂量，只写药物类别和原则）`;

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim() !== '';
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const hasTag = (v) => /<[a-zA-Z/!]/.test(v);
const arr = (v) => (Array.isArray(v) ? v : []); // a list field written as one value is reported by checkShape
const enumMsg = (k, v, opts) => `字段 ${k} 的值 ${v} 不合法（应为 ${opts.join(' / ')}）`;

function checkKind(kind, k, v, ctx) {
  switch (kind) {
    case 'id': return /^[A-Za-z0-9_-]+$/.test(v ?? '') ? null : `字段 ${k} 应为只含字母、数字、-、_ 的 id`;
    case 'str': return !isStr(v) ? `字段 ${k} 应为非空文字` : hasTag(v) ? `字段 ${k} 不允许 HTML 标签` : null;
    case 'text': return isStr(v) ? null : `字段 ${k} 应为非空文字`; // markup and HTML are checked per text below
    case 'label': return Number.isInteger(v) || (isStr(v) && !hasTag(v)) ? null : `字段 ${k} 应为文字或年份`; // e.g. period: 2025
    case 'url': return typeof v === 'string' && /^https?:\/\/[^\s"'<>]+$/.test(v) ? null : `字段 ${k} 必须以 http:// 或 https:// 开头`;
    case 'color': return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? null : `字段 ${k} 应为 #RRGGBB 颜色`;
    case 'int': return Number.isInteger(v) ? null : `字段 ${k} 应为整数`;
    case 'bool': return typeof v === 'boolean' ? null : `字段 ${k} 应为 true 或 false`;
    case 'obj': return isRecord(v) ? null : `字段 ${k} 应为“字段: 值”结构`;
    case 'strList': return !(Array.isArray(v) && v.every(isStr)) ? `字段 ${k} 应为文字列表` : v.some(hasTag) ? `字段 ${k} 不允许 HTML 标签` : null;
    case 'textList': return Array.isArray(v) && v.every(isStr) ? null : `字段 ${k} 应为文字列表`;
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
    case 'population': return POPULATIONS.includes(v) ? null : enumMsg(k, v, POPULATIONS);
    case 'studyKind': return STUDY_KINDS.includes(v) ? null : enumMsg(k, v, STUDY_KINDS);
    case 'list': return Array.isArray(v) && v.length ? null : `字段 ${k} 应为非空列表`;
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

function checkBlock(e, err) {
  const spec = BLOCKS[e.id];
  if (!spec) return err(e, `未知速查块 ${e.id}（速查页没有对应的版块；新增速查块需要同时改页面）`);
  if (!isRecord(e.data)) return;
  const missing = (o, keys) => keys.filter((k) => o[k] === undefined || o[k] === null);
  for (const [key, s] of Object.entries(spec)) {
    const v = e.data[key];
    if (v === undefined || v === null) { err(e, `速查数据缺少 ${key}`); continue; }
    if (s.obj) {
      if (!isRecord(v)) { err(e, `${key} 应为“字段: 值”结构`); continue; }
      missing(v, s.obj).forEach((k) => err(e, `${key} 缺少 ${k}`));
      (s.arrays ?? []).filter((k) => v[k] !== undefined && !Array.isArray(v[k])).forEach((k) => err(e, `${key}.${k} 应为列表`));
      continue;
    }
    if (!Array.isArray(v) || !v.length) { err(e, `${key} 应为非空列表`); continue; }
    v.forEach((item, i) => {
      const at = `${key} 第 ${i + 1} ${s.rows ? '行' : '项'}`;
      if (s.rows && !(Array.isArray(item) && item.length >= s.rows)) err(e, `${at}应有 ${s.rows} 列`);
      if (s.strs && !isStr(item)) err(e, `${at}应为文字`);
      if (s.list && !isRecord(item)) err(e, `${at}应为“字段: 值”结构`);
      else if (s.list) {
        missing(item, s.list).forEach((k) => err(e, `${at}缺少 ${k}`));
        (s.arrays ?? []).filter((k) => item[k] !== undefined && !Array.isArray(item[k])).forEach((k) => err(e, `${at}的 ${k} 应为 [下限, 上限]`));
      }
    });
  }
}

// Data-page study cards. rate: series rows [中文, 原文, 数值, 疾病 id|null]; ranked: series rows in rank
// order [中文, 原文, 疾病 id|null, 上期位次?]; single: rows [指标, dog|cat, 数值, 下限|null, 上限|null, 疾病 id|null, 来源?]
// (a card can combine several papers, so a single row may name its own source).
function checkStudy(st, diseaseIds, err, sourceOk) {
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const idOrNull = (v) => v === null || (typeof v === 'string' && /^[A-Za-z0-9_-]+$/.test(v));
  const plain = (v) => (typeof v === 'string' ? !hasTag(v) : true);
  const link = (id) => { if (id !== null && !diseaseIds.has(id)) err(st, `链接到不存在的疾病 ${id}`); };
  if (st.kind === 'single') {
    if (!Array.isArray(st.rows)) return err(st, 'kind 为 single 时需要 rows');
    st.rows.forEach((r, i) => {
      const ok = Array.isArray(r) && (r.length === 6 || r.length === 7) && isStr(r[0]) && plain(r[0]) && SPECIES.includes(r[1]) && num(r[2]) && (r[3] === null || num(r[3])) && (r[4] === null || num(r[4])) && idOrNull(r[5]);
      if (!ok) return err(st, `rows 第 ${i + 1} 行应为 [指标, dog|cat, 数值, 下限或 null, 上限或 null, 疾病 id 或 null, 来源 id（可省略）]`);
      link(r[5]);
      if (r[6] !== undefined && !sourceOk(r[6])) err(st, `rows 第 ${i + 1} 行引用了不存在的来源 ${r[6]}`);
    });
  } else if (!Array.isArray(st.series)) {
    err(st, `kind 为 ${st.kind} 时需要 series`);
  } else {
    st.series.forEach((g, gi) => {
      if (!isRecord(g) || !SPECIES.includes(g.sp) || !isStr(g.label) || !Array.isArray(g.rows) || !g.rows.length) return err(st, `series 第 ${gi + 1} 组应为 { sp: dog|cat, label, rows }`);
      g.rows.forEach((r, i) => {
        const at = `series 第 ${gi + 1} 组第 ${i + 1} 行`;
        const names = Array.isArray(r) && isStr(r[0]) && isStr(r[1]) && plain(r[0]) && plain(r[1]);
        if (st.kind === 'rate') {
          if (names && r.length === 4 && num(r[2]) && idOrNull(r[3])) link(r[3]); else err(st, `${at}应为 [中文, 原文, 数值, 疾病 id 或 null]`);
        } else {
          const prev = r?.[3];
          if (names && r.length >= 3 && r.length <= 4 && idOrNull(r[2]) && (prev === undefined || prev === null || prev === 'new' || Number.isInteger(prev))) link(r[2]);
          else err(st, `${at}应为 [中文, 原文, 疾病 id 或 null, 上期位次（可省略；新进榜写 new）]`);
        }
      });
    });
  }
  arr(st.tables).forEach((t, ti) => {
    if (!isRecord(t) || !isStr(t.title) || !Array.isArray(t.head) || !t.head.every(isStr) || !Array.isArray(t.rows)) return err(st, `tables 第 ${ti + 1} 个应为 { title, head: [列名…], rows: [[…]] }`);
    t.rows.forEach((r, i) => {
      if (!Array.isArray(r) || r.length !== t.head.length || !r.every((x) => (isStr(x) && plain(x)) || num(x))) err(st, `tables 第 ${ti + 1} 个第 ${i + 1} 行应有 ${t.head.length} 个文字或数字`);
    });
  });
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
  const exists = (ids, kind, list, o) => arr(list).forEach((x) => { if (!ids.has(x)) err(o, `引用了不存在的${kind} ${x}`); });

  // Free text outside entries (study notes, comparability notes): same markup and citation rules.
  const checkProse = (o, label, text) => {
    const dose = doseIn(text);
    if (dose) err(o, doseMsg(label, dose));
    for (const m of findMarkupErrors(text)) err(o, `${label}：${m}`);
    const { cites, links } = parseMarkers(text);
    for (const ci of cites) { if (!sourceIds.has(ci.id)) err(o, `${label}：句内引用了未知来源 ${ci.id}`); cite(ci.id); }
    for (const l of links) if (!seen.has(l.id)) err(o, `${label}：链接到不存在的条目 ${l.id}`);
  };

  const noInline = [];
  for (const [type, e] of entries) {
    if (!checkShape(type, e, ctx, err) && !e.id) continue;
    for (const s of arr(e.sources)) { if (!sourceIds.has(s)) err(e, `引用了不存在的来源 ${s}`); cite(s); }
    let inline = 0;
    for (const { label, text } of texts(type, e)) {
      const dose = doseIn(text);
      if (dose) err(e, doseMsg(label, dose));
      for (const m of findMarkupErrors(text)) err(e, `${label}：${m}`);
      const { cites, links } = parseMarkers(text);
      // Data cells are shown as plain text; only the block's 说明 and 脚注 render markup.
      if (label === '数据' && (cites.length || links.length || text.includes('**'))) { err(e, `速查数据里不支持标记（只有 note、footnote 可以写引用、链接和加粗）：${text.slice(0, 30)}`); continue; }
      for (const ci of cites) { if (!sourceIds.has(ci.id)) err(e, `${label}：句内引用了未知来源 ${ci.id}`); cite(ci.id); }
      for (const l of links) if (!seen.has(l.id)) err(e, `${label}：链接到不存在的条目 ${l.id}`);
      if (type === 'topic' && !cites.length) err(e, `${label}缺少引用`);
      inline += cites.length;
    }
    if (!inline) noInline.push(e.id);
    // Every entry, reference blocks included, needs a source of its own (not only its linked entries').
    if (!inline && !(e.sources ?? []).length) err(e, '没有任何来源（既无 sources，也无句内引用）');
    if (e.review?.status === 'reviewed' && opts.reviewChanged?.has(fileOf(e))) warn(e, `审核后有修改（${e.review.by} ${e.review.date} 审核后又有提交，请重新审核）`);

    if (type === 'structure') exists(diseaseIds, '疾病', e.diseases, e);
    if (type === 'disease') {
      exists(structureIds, '结构', e.structures, e);
      exists(structureIds, '结构', arr(e.figure?.structures), e);
      const only = arr(e.figure?.structures).map((id) => c.structures.find((s) => s.id === id)?.only).find(Boolean);
      if (only && e.figure.species && e.figure.species !== only) err(e, `figure.species 为 ${e.figure.species}，但示意结构只存在于 ${only}`);
      if (e.figure?.species && Array.isArray(e.species) && !e.species.includes(e.figure.species)) err(e, `figure.species 为 ${e.figure.species}，但这个病只适用于 ${e.species.join('/')}`);
    }
    if (type === 'topic') arr(e.related).forEach((x) => { if (!seen.has(x)) err(e, `关联了不存在的条目 ${x}`); });
    if (type === 'reference') checkBlock(e, err);
    // A red flag links to the condition to rule out first; the AI's emergency rule keys off urgency
    // "emergency" (急症), so a link to a non-emergency entry is worth a second look.
    if (type === 'reference' && e.id === 'flags') arr(e.data?.flags).forEach((f) => {
      if (!f?.id) return;
      const d = c.diseases.find((x) => x.id === f.id);
      if (!d) err(e, `红旗征关联了不存在的疾病 ${f.id}`);
      else if (d.urgency !== 'emergency') warn(e, `红旗征 ${f.title} 关联的 ${f.id} 不是急症（urgency: ${d.urgency}），请确认是否应链接到更具体的急症条目`);
    });
    if (type === 'reference' && e.id === 'access') {
      exists(structureIds, '结构', arr(e.data?.venipuncture).map((v) => v?.id).filter(Boolean), e);
      exists(structureIds, '结构', arr(e.data?.injection).map((r) => r?.[2]).filter(Boolean), e);
    }
  }

  if (opts.allBlocks) {
    for (const id of Object.keys(BLOCKS)) if (!c.reference.some((r) => r.id === id)) errors.push(`content/reference: 缺少速查块 ${id}（速查页需要全部 ${Object.keys(BLOCKS).length} 个块）`);
  }

  // Data-page tables: every percentage the page draws must be a number it can draw.
  const pctOk = (v) => typeof v === 'number' && v >= 0 && v <= 100;
  const rowName = (r) => (isStr(r?.[0]) ? `（${r[0]}）` : '');
  for (const d of c.epi.datasets) {
    if (d.source && !sourceIds.has(d.source)) err(d, `引用了不存在的来源 ${d.source}`); else cite(d.source);
    arr(d.precise).forEach((r, i) => {
      const at = `precise 第 ${i + 1} 行${rowName(r)}`;
      if (!Array.isArray(r) || r.length !== 6 || !isStr(r[0]) || !isStr(r[1])) return err(d, `${at}应为 [中文名, 英文名, 百分比, 下限, 上限, 疾病 id 或 null]`);
      if (![r[2], r[3], r[4]].every(pctOk)) return err(d, `${at}的百分比和置信区间应为 0–100 的数字`);
      if (!(r[3] <= r[2] && r[2] <= r[4])) err(d, `${at}的置信区间 ${r[3]}–${r[4]} 没有包住 ${r[2]}`);
      if (r[5] !== null && !diseaseIds.has(r[5])) err(d, `流行病学数据关联到不存在的疾病 ${r[5]}`);
    });
    arr(d.grouped).forEach((r, i) => {
      const at = `grouped 第 ${i + 1} 行${rowName(r)}`;
      if (!Array.isArray(r) || r.length !== 3 || !isStr(r[0]) || !isStr(r[1])) return err(d, `${at}应为 [中文名, 英文名, 百分比]`);
      if (!pctOk(r[2])) err(d, `${at}的百分比应为 0–100 的数字`);
    });
  }
  const cmp = { _file: c.epi.compare?._file ?? 'content/epi/compare.yaml' };
  if (!Array.isArray(c.epi.compare)) err(cmp, 'compare.yaml：rows 应为 [名称, 犬 %, 猫 %] 的列表（每行以 “- ” 开头）');
  else c.epi.compare.forEach((r, i) => {
    if (!Array.isArray(r) || r.length !== 3 || !isStr(r[0]) || !pctOk(r[1]) || !pctOk(r[2])) err(cmp, `compare.yaml 第 ${i + 1} 行${rowName(r)}应为 [名称, 犬 %, 猫 %]，百分比为 0–100 的数字`);
  });

  // Data page: study cards, the cross-country rank matrix and the comparability notes.
  const studySeen = new Map();
  for (const st of c.epi.studies ?? []) {
    checkShape('study', st, ctx, err); // later checks only look at fields that passed their own type check
    if (!isStr(st.id)) continue;
    if (studySeen.has(st.id)) err(st, `id ${st.id} 重复（另见 ${studySeen.get(st.id)}）`); else studySeen.set(st.id, fileOf(st));
    if (st._file && path.basename(st._file) !== `${st.id}.yaml`) err(st, `文件名应为 ${st.id}.yaml`);
    if (isStr(st.source)) { if (!sourceIds.has(st.source)) err(st, `引用了不存在的来源 ${st.source}`); else cite(st.source); }
    if (STUDY_KINDS.includes(st.kind)) checkStudy(st, diseaseIds, err, (id) => (sourceIds.has(id) ? (cite(id), true) : false));
    if (isStr(st.note)) checkProse(st, '说明', st.note);
  }
  const g = c.epi.global ?? { notes: [], ranks: {} };
  arr(g.notes).forEach((t, i) => (isStr(t) ? checkProse(g, `口径说明第 ${i + 1} 条`, t) : err(g, `口径说明第 ${i + 1} 条应为文字`)));
  // The data page draws a rank table for each species; one missing would break the page.
  if (isRecord(g.ranks) && Object.keys(g.ranks).length) for (const sp of SPECIES) if (!g.ranks[sp]) err(g, `ranks 缺少 ${sp}`);
  for (const [sp, m] of Object.entries(isRecord(g.ranks) ? g.ranks : {})) {
    if (!SPECIES.includes(sp) || !isRecord(m) || !Array.isArray(m.cols) || !Array.isArray(m.rows)) { err(g, `ranks.${sp} 应为 dog 或 cat，含 cols 和 rows`); continue; }
    m.cols.forEach((col, j) => {
      if (!isRecord(col) || !isStr(col.label) || hasTag(col.label)) return err(g, `${sp} 第 ${j + 1} 列应为 { label, source }`);
      if (!sourceIds.has(col.source)) err(g, `${sp} 第 ${j + 1} 列引用了不存在的来源 ${col.source}`); else cite(col.source);
    });
    m.rows.forEach((row, i) => {
      if (!isRecord(row) || !isStr(row.name) || !Array.isArray(row.cells)) return err(g, `${sp} 第 ${i + 1} 行应为 { name, cells }`);
      if (row.cells.length !== m.cols.length) return err(g, `${sp} 第 ${i + 1} 行应有 ${m.cols.length} 列（现有 ${row.cells.length} 列）`);
      row.cells.forEach((cell, j) => {
        const ok = cell === null || (Array.isArray(cell) && cell.length === 2 && (cell[0] === null || Number.isInteger(cell[0])) && isStr(cell[1]) && !hasTag(cell[1]));
        if (!ok) err(g, `${sp} 第 ${i + 1} 行第 ${j + 1} 列应为 [位次或 null, 原文名称] 或 null`);
      });
    });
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
