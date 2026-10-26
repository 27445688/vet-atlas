// 病例历史 in the iOS app (no DOM, no storage): the library's index and every rule about it. A case is
// one 病例助手 conversation; the index keeps what lists and search need (title, all its text, the
// model's name, times, folder, pin, the bin) and the store (case-store.js) keeps the turns and photos.
// Changes edit the library in place and return an undo, which puts back only the fields they changed,
// so an answer that finished meanwhile stays. A deleted folder goes to the bin whole: it keeps its
// cases (each marked `via` it) and comes back with them.
export const TRASH_DAYS = 30;
const DAY = 86400e3;
const TITLE_MAX = 200, PREVIEW_MAX = 160, FOLDER_MAX = 20, NAME_MAX = 40;
const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export const emptyLibrary = () => ({ v: 1, cases: {}, folders: [] });

const oneLine = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const len = (s) => [...s].length;

// An answer as plain words for previews and search: entry links become their names, the page's own
// marks (模型补充, 剂量仅供参考) and Markdown go.
export function plainAnswer(text, nameOf = () => undefined) {
  return oneLine(String(text ?? '')
    .replace(/\[\[([A-Za-z0-9_-]+)\|([^\]\n]*)\]\]/g, '$2')
    .replace(/\[\[([A-Za-z0-9_-]+)\]\]/g, (m, id) => nameOf(id) ?? '')
    .replace(/\[([^\]\n]*)\]\([^)\n]*\)/g, '$1')
    .replace(/\s*[（(](?:剂量仅供参考|模型补充)[）)]/g, '')
    .replace(/(?:\*\*)?【模型补充】(?:\*\*)?[:：]?\s*/g, '')
    .split('\n')
    .map((ln) => (/^[\s|:-]*$/.test(ln) ? '' : ln.replace(/^\s*#{1,6}\s*/, '').replace(/^\s*>\s?/, '').replace(/^\s*(?:[-*•+]|\d+[.)、])\s+/, '')))
    .join('\n')
    .replace(/\*\*|__|~~|[`*]/g, '')
    .replace(/\|/g, ' '));
}

// The index entry for a conversation ({ turns, model, photos }); prev: the entry it replaces, whose
// place (folder, pin, name, bin) it keeps. The time moves only when the content changed.
export function metaFrom(state, { id, now, labelOf = () => undefined, nameOf, prev = null, bytes = 0 }) {
  const turns = state.turns ?? [], last = turns.at(-1);
  const text = turns.map((t) => `${oneLine(t.q)}\n${plainAnswer(t.answer, nameOf)}`).join('\n');
  const answer = last ? plainAnswer(last.answer, nameOf) : '';
  const kind = !last ? 'stopped' : last.status === 'streaming' ? 'answering' : answer ? 'done' : last.status === 'error' ? 'error' : 'stopped';
  const modelId = last?.model ?? state.model;
  const meta = {
    id, title: [...oneLine(turns[0]?.q ?? prev?.title ?? '')].slice(0, TITLE_MAX).join(''), name: prev?.name ?? '', text,
    preview: [...answer].slice(0, PREVIEW_MAX).join(''), state: kind, model: labelOf(modelId) ?? prev?.model ?? modelId ?? '',
    photos: state.photos?.length ?? 0, bytes,
    createdAt: prev?.createdAt ?? now, updatedAt: now,
    folder: prev?.folder ?? null, pinned: prev?.pinned ?? false, deletedAt: prev?.deletedAt ?? null, from: prev?.from ?? null, via: prev?.via ?? null,
  };
  if (prev && prev.text === meta.text && prev.photos === meta.photos && prev.state === meta.state) meta.updatedAt = prev.updatedAt;
  return meta;
}

export const caseTitle = (m) => m.name || m.title || '（空白病例）';

// ───────── times ─────────
const dayStart = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const daysAgo = (t, now) => Math.round((dayStart(now) - dayStart(t)) / DAY);
const pad = (n) => String(n).padStart(2, '0');
// 14:32 today, 昨天, 周二 within the week, 10月20日 earlier, with the year when it isn't this one.
export function timeLabel(t, now) {
  const d = new Date(t), ago = daysAgo(t, now);
  if (ago <= 0) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (ago === 1) return '昨天';
  if (ago < 7) return WEEK[d.getDay()];
  const md = `${d.getMonth() + 1}月${d.getDate()}日`;
  return d.getFullYear() === new Date(now).getFullYear() ? md : `${d.getFullYear()}年${md}`;
}
// The time of day (rows under a day's own title), and that day: 2026年10月26日.
export const clockLabel = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const dateLabel = (t) => { const d = new Date(t); return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`; };
export function dueLabel(deletedAt, now) {
  const left = deletedAt + TRASH_DAYS * DAY - now;
  return left < DAY ? '今天到期' : `还剩 ${Math.ceil(left / DAY)} 天`;
}

// ───────── lists ─────────
const live = (lib) => Object.values(lib.cases).filter((m) => !m.deletedAt);
const newest = (a, b) => b.updatedAt - a.updatedAt;
const folderById = (lib, id) => lib.folders.find((f) => f.id === id) ?? null;
const liveFolder = (lib, id) => { const f = folderById(lib, id); return f && !f.deletedAt ? f : null; };

// The cases in a folder (null: 病例, those in none), newest first.
export const caseList = (lib, folder) => live(lib).filter((m) => m.folder === folder).sort(newest);
// 置顶 first, then one group a day, titled with its date, the newest first; only groups with cases.
export function groupCases(metas) {
  const pinned = { key: 'pinned', label: '置顶', items: [] }, days = new Map();
  for (const m of [...metas].sort(newest)) {
    if (m.pinned) { pinned.items.push(m); continue; }
    const day = dayStart(m.updatedAt);
    if (!days.has(day)) days.set(day, { key: `day:${day}`, label: dateLabel(m.updatedAt), items: [] });
    days.get(day).items.push(m);
  }
  return [...(pinned.items.length ? [pinned] : []), ...days.values()];
}
// Pinned folders first, then the newest; with how many cases each holds. Not those in the bin.
export function folderList(lib) {
  const all = live(lib);
  return lib.folders.filter((f) => !f.deletedAt).sort((a, b) => (b.pinned - a.pinned) || (b.createdAt - a.createdAt)).map((f) => ({ ...f, count: all.filter((m) => m.folder === f.id).length }));
}
// Cases deleted one by one (not with their folder), the latest first.
export const trashList = (lib) => Object.values(lib.cases).filter((m) => m.deletedAt && !m.via).sort((a, b) => b.deletedAt - a.deletedAt);
// 最近删除: those cases and the deleted folders (each with its cases), the latest first.
export function binItems(lib) {
  const folders = lib.folders.filter((f) => f.deletedAt).map((f) => ({ kind: 'folder', folder: f, at: f.deletedAt, cases: Object.values(lib.cases).filter((m) => m.via === f.id).sort(newest) }));
  return [...folders, ...trashList(lib).map((m) => ({ kind: 'case', meta: m, at: m.deletedAt }))].sort((a, b) => b.at - a.at);
}
export const counts = (lib) => {
  const binned = lib.folders.filter((f) => f.deletedAt).length;
  return { cases: live(lib).length, folders: lib.folders.length - binned, trash: trashList(lib).length + binned };
};
export function fromLabel(lib, m) {
  if (!m.from?.folder) return '来自‘病例’';
  const f = liveFolder(lib, m.from.folder);
  return f ? `来自‘${f.name}’` : `来自已删除的‘${m.from.name}’`;
}

// Every case not in the bin whose title, questions, answers, model or folder holds q (any case); `at`
// is the passage around the first hit after the first question, else the preview.
export function searchCases(lib, q) {
  const needle = oneLine(q).toLowerCase();
  if (!needle) return [];
  const out = [];
  for (const m of live(lib).sort(newest)) {
    const folder = m.folder ? folderById(lib, m.folder)?.name ?? null : null;
    const low = m.text.toLowerCase();
    if (![caseTitle(m), m.model, folder ?? ''].some((s) => s.toLowerCase().includes(needle)) && !low.includes(needle)) continue;
    const i = low.indexOf(needle, Math.max(0, m.text.indexOf('\n')));
    let at = m.preview;
    if (i >= 0) {
      const start = Math.max(0, i - 16);
      at = `${start ? '…' : ''}${m.text.slice(start, i + needle.length + 40).replace(/\n/g, ' ')}`;
    }
    out.push({ meta: m, folder, at });
  }
  return out;
}

// ───────── names ─────────
export function folderNameError(lib, name, exceptId = null) {
  const n = oneLine(name);
  if (!n) return '请输入文件夹名称';
  if (len(n) > FOLDER_MAX) return `文件夹名称最多 ${FOLDER_MAX} 个字`;
  if (lib.folders.some((f) => !f.deletedAt && f.name === n && f.id !== exceptId)) return `已经有叫“${n}”的文件夹了`;
  return '';
}
export const caseNameError = (name) => (len(oneLine(name)) > NAME_MAX ? `名称最多 ${NAME_MAX} 个字` : '');

// ───────── changes (each returns its undo) ─────────
const FIELDS = ['folder', 'pinned', 'deletedAt', 'from', 'name', 'via'];
function keep(lib, ids) {
  const saved = ids.filter((id) => lib.cases[id]).map((id) => [id, Object.fromEntries(FIELDS.map((k) => [k, lib.cases[id][k]]))]);
  return () => { for (const [id, v] of saved) if (lib.cases[id]) Object.assign(lib.cases[id], v); };
}
const each = (lib, ids, f) => { const undo = keep(lib, ids); ids.forEach((id) => lib.cases[id] && f(lib.cases[id])); return undo; };

export function addFolder(lib, name, { id, now }) {
  const f = { id, name: oneLine(name), createdAt: now, pinned: false };
  lib.folders.push(f);
  return f;
}
export function renameFolder(lib, id, name) {
  const f = folderById(lib, id), was = f?.name;
  if (f) f.name = oneLine(name);
  return () => { if (f) f.name = was; };
}
export function pinFolder(lib, id, on) {
  const f = folderById(lib, id), was = f?.pinned;
  if (f) f.pinned = !!on;
  return () => { if (f) f.pinned = was; };
}
export const renameCase = (lib, id, name) => each(lib, [id], (m) => { m.name = oneLine(name); });
export const moveCases = (lib, ids, folder) => each(lib, ids, (m) => { if (!m.deletedAt) m.folder = folder; });
export const pinCases = (lib, ids, on) => each(lib, ids, (m) => { m.pinned = !!on; });
// Into the bin, remembering where from (and that folder's name, for when it is deleted too).
export const deleteCases = (lib, ids, now) => each(lib, ids, (m) => {
  if (m.deletedAt) return;
  m.from = { folder: m.folder, name: m.folder ? folderById(lib, m.folder)?.name ?? null : null };
  m.folder = null; m.deletedAt = now; m.via = null;
});
// Back where it was; to 病例 when that folder is gone.
export const restoreCases = (lib, ids) => each(lib, ids, (m) => {
  if (!m.deletedAt) return;
  m.folder = m.from?.folder && liveFolder(lib, m.from.folder) ? m.from.folder : null;
  m.deletedAt = null; m.from = null;
});
// The folder goes to the bin whole, its cases in it.
export function deleteFolder(lib, id, now) {
  const f = liveFolder(lib, id);
  if (!f) return () => {};
  const undoCases = each(lib, live(lib).filter((m) => m.folder === id).map((m) => m.id), (m) => { m.deletedAt = now; m.via = id; });
  f.deletedAt = now;
  return () => { f.deletedAt = null; undoCases(); };
}
// Back with its cases; if another folder took its name meanwhile, it becomes “name 2”.
export function restoreFolders(lib, ids) {
  const undos = [];
  for (const id of ids) {
    const f = folderById(lib, id);
    if (!f?.deletedAt) continue;
    const was = { deletedAt: f.deletedAt, name: f.name };
    f.deletedAt = null;
    f.name = freeName(lib, f.name, id);
    undos.push(() => Object.assign(f, was), each(lib, Object.values(lib.cases).filter((m) => m.via === id).map((m) => m.id), (m) => { m.deletedAt = null; m.via = null; }));
  }
  return () => undos.reverse().forEach((u) => u());
}
function freeName(lib, name, id) {
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? '' : ` ${n}`, candidate = `${[...name].slice(0, FOLDER_MAX - suffix.length).join('')}${suffix}`;
    if (!folderNameError(lib, candidate, id)) return candidate;
  }
}

// In the bin for 30 days or more: deleted for good (with their files) at start and when history opens.
// A case deleted with its folder goes when the folder does. → { cases, folders } (ids)
export function expired(lib, now) {
  const old = (t) => now - t >= TRASH_DAYS * DAY;
  const folders = lib.folders.filter((f) => f.deletedAt && old(f.deletedAt)).map((f) => f.id);
  const cases = Object.values(lib.cases).filter((m) => m.deletedAt && (m.via && folderById(lib, m.via) ? folders.includes(m.via) : old(m.deletedAt))).map((m) => m.id);
  return { cases, folders };
}
export const dropCases = (lib, ids) => { for (const id of ids) delete lib.cases[id]; };
export const dropFolders = (lib, ids) => { lib.folders = lib.folders.filter((f) => !ids.includes(f.id)); };
