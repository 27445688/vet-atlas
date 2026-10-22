// The site's pages and their addresses. Shared by the router (main.js), which loads each page's
// code, the links (util.js), and the Worker (worker/pages.js), which serves every page with its own
// title, description and canonical address so search engines can index the knowledge base.
export const SITE = '宠医图谱';
export const HOME_TITLE = '宠医图谱 · 犬猫 3D 解剖与临床知识库';

// entry: the page shows one knowledge entry, named by the path (/disease/gdv) or by a query parameter
// (/anatomy?s=heart); title(name) is that page's title.
export const PAGES = {
  '/': { title: '', description: '面向实习兽医的犬猫 3D 解剖图谱、疾病知识库、流行病学数据与临床速查。每条知识注明出处。' },
  '/anatomy': {
    title: '3D 解剖', description: '可拆解、剖切的犬猫 3D 解剖示意模型：12 个系统，含全身动静脉、门脉、神经与淋巴；每个结构写明犬猫差异和临床要点。',
    entry: { type: 'structure', param: 's', title: (name) => `${name} · 3D 解剖` },
  },
  '/diseases': { title: '疾病库', description: '犬猫常见疾病：按概述、症状、诊断、治疗原则和实习要点组织，配受累结构示意图，链接到 3D 模型和资料来源。' },
  '/disease': { title: '疾病库', description: '犬猫常见疾病知识条目。', entry: { type: 'disease', title: (name) => name } },
  '/guides': { title: '临床指引', description: '按接诊、检查、操作、住院、急诊、沟通等工作场景整理的临床指引，每一条标注出处。' },
  '/topic': { title: '临床指引', description: '按工作场景整理的临床指引。', entry: { type: 'topic', title: (name) => name } },
  '/data': { title: '数据', description: '犬猫初级诊疗常见病的全球数据：英国 VetCompass 患病率与置信区间，各国保险、问卷与连锁医院数据，跨国位次对照与口径说明。' },
  '/reference': { title: '临床速查', description: '实习常用参考：生命体征、WSAVA 疫苗程序、体况与疼痛评分、脱水评估、中毒速查、采血与注射部位、急诊红旗征、CPR、IRIS 分期。' },
  '/sources': { title: '来源与方法', description: '本站知识的来源分级、引用方法与审核流程。' },
  '/ask': { title: '病例助手', description: '描述犬猫病例或提出临床问题，AI 依据本站知识条目给出急症排查、鉴别诊断、检查与处理思路。仅供学习参考。' },
};

export const pageTitle = (title) => (title ? `${title} · ${SITE}` : HOME_TITLE);

// /disease/gdv?to=ref-1 → { path: '/disease', arg: 'gdv', params }.
export function parsePath(pathname, search = '') {
  let parts = String(pathname ?? '/').split('/').filter(Boolean);
  if (parts[0] === 'index.html') parts = [];
  return { path: `/${parts[0] ?? ''}`, arg: parts[1], params: new URLSearchParams(search) };
}
export const isPage = (pathname) => Object.hasOwn(PAGES, parsePath(pathname).path);

// The entry a page shows ({ type, id }), or null.
export function entryOf(r) {
  const e = PAGES[r.path]?.entry;
  const id = e && (e.param ? r.params.get(e.param) : r.arg);
  return id ? { type: e.type, id } : null;
}
// The address of an entry's own page, or null (速查 blocks are sections of /reference).
export function entryPath(type, id) {
  const hit = Object.entries(PAGES).find(([, p]) => p.entry?.type === type);
  if (!hit) return null;
  const [path, { entry }] = hit;
  return entry.param ? `${path}?${entry.param}=${encodeURIComponent(id)}` : `${path}/${encodeURIComponent(id)}`;
}
// The address search engines should list: only what names the content, never view state (?sp=, ?to=).
export function canonicalPath(r) {
  const e = entryOf(r);
  return e ? entryPath(e.type, e.id) : r.path;
}
