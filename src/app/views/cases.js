// 病例历史 in the app: the history (/cases: search, 文件夹, 病例 by day; 文件夹 and 置顶 fold away), a
// folder (/folder/<id>) and 最近删除 (/trash, from the bin button in the bar: cases deleted one by one,
// and deleted folders whole). Rows swipe left for 归档 / 删除 (移出 in a folder, 恢复 / 永久删除 in the bin),
// long-press for 置顶, 改名 and the rest, and 选择 picks several for one action at the bottom. Every
// change but a permanent delete has 撤销. A case opens in 病例助手 (/ask?case=<id>). Each page is its
// own instance (the history can be open in 今天 and over 病例助手 at once): main.js calls the factories.
import { icon, esc } from '../../util.js';
import { navigate } from '../../nav.js';
import { myCases } from '../my-cases.js';
import { newCaseId } from '../case-store.js';
import * as M from '../cases.js';
import { bindSwipeRows } from '../swipe-row.js';
import { showToast } from '../toast.js';
import { openSheet } from '../sheet.js';

const ACTS = {
  all: [['archive', '归档'], ['delete', '删除']],
  folder: [['out', '移出'], ['delete', '删除']],
  trash: [['restore', '恢复'], ['purge', '永久删除']],
};
const BULK = {
  all: [['pin', '置顶'], ['move', '移到…'], ['delete', '删除']],
  folder: [['pin', '置顶'], ['move', '移到…'], ['out', '移出'], ['delete', '删除']],
  trash: [['restore', '恢复'], ['purge', '永久删除']],
};
const DANGER = new Set(['delete', 'purge', 'fdelete']);
const EMPTY = {
  none: '还没有病例。在病例助手里提问后，每个病例都会自动留在这里，连同照片。',
  filed: '没有未归档的病例，都在上面的文件夹里。',
  folder: '这个文件夹还是空的。在病例历史里左滑病例，点“归档”放进来。',
  trash: '最近删除是空的。',
  noFolders: '还没有文件夹。点“新建”，或左滑病例点“归档”。',
};
const cut = (s, n) => ([...s].length > n ? `${[...s].slice(0, n).join('')}…` : s);

// The text with every occurrence of q (any case) marked.
export function highlight(text, q) {
  const needle = String(q ?? '').trim().toLowerCase(), s = String(text ?? '');
  if (!needle) return esc(s);
  const low = s.toLowerCase();
  let out = '', i = 0, j;
  while ((j = low.indexOf(needle, i)) >= 0) { out += `${esc(s.slice(i, j))}<mark>${esc(s.slice(j, j + needle.length))}</mark>`; i = j + needle.length; }
  return out + esc(s.slice(i));
}

const STATUS = { answering: '回答中…', error: '回答出错了', stopped: '回答中断了' };
// One case in three lines: title and time (in the bin: days left), the latest answer, the model.
// clock: under a day's title, only the time.
export function caseRowHTML(m, { lib, now, kind, q = '', at = null, folder = null, picked = false, clock = false }) {
  const line2 = q && at ? highlight(at, q) : m.state !== 'done' && !m.preview ? `<i>${STATUS[m.state] ?? ''}</i>` : esc(m.preview);
  const photos = m.photos ? ` · ${m.photos} 张照片` : '';
  const line3 = kind === 'trash'
    ? `${esc(M.fromLabel(lib, m))} · ${esc(m.model)}`
    : `${m.pinned ? icon('pin', 'pin-ic') : ''}<span class="case-model">${highlight(m.model, q)}${photos}</span>${folder ? `<span class="tag">${icon('folder')}${highlight(folder, q)}</span>` : ''}`;
  const right = kind === 'trash' ? M.dueLabel(m.deletedAt, now) : clock ? M.clockLabel(m.updatedAt) : M.timeLabel(m.updatedAt, now);
  return `<div class="swipe${picked ? ' picked' : ''}" data-case="${esc(m.id)}"><div class="swipe-acts">${ACTS[kind].map(([k, l]) => `<button type="button" class="sa-${k}" data-swipe="${k}">${l}</button>`).join('')}</div>`
    + `<button type="button" class="row swipe-face case-row"><span class="case-pick" aria-hidden="true">${icon('check')}</span><span class="row-main">`
    + `<span class="case-top"><b>${highlight(M.caseTitle(m), q)}</b><span class="case-time">${esc(right)}</span></span>`
    + `<span class="case-pre">${line2 || '&nbsp;'}</span><span class="case-meta">${line3}</span></span></button></div>`;
}
const folderRowHTML = (f) => `<div class="swipe" data-folder="${esc(f.id)}"><div class="swipe-acts"><button type="button" class="sa-delete" data-swipe="fdelete">删除</button></div>`
  + `<button type="button" class="row swipe-face folder-row">${icon('folder', 'folder-ic')}<span class="row-main"><b>${esc(f.name)}</b></span>${f.pinned ? icon('pin', 'pin-ic') : ''}<span class="count">${f.count}</span>${icon('chevron')}</button></div>`;
// 置顶's title folds the group away (a small arrow, down while open; the count while folded).
const foldHTML = (key, label, shut, n = '') => `<button type="button" class="sec-toggle" data-toggle="${key}" aria-expanded="${!shut}">${label}${shut && n !== '' ? `<span class="fold-n">${n}</span>` : ''}${icon('chevron', 'fold-ic')}</button>`;
const groupsHTML = (groups, row, collapsed = {}) => groups.map((g) => (g.key === 'pinned'
  ? `<h3 class="group-label">${foldHTML('pinned', g.label, !!collapsed.pinned, g.items.length)}</h3>${collapsed.pinned ? '' : `<div class="list">${g.items.map((m) => row(m)).join('')}</div>`}`
  : `<h3 class="group-label">${g.label}</h3><div class="list">${g.items.map((m) => row(m, { clock: true })).join('')}</div>`)).join('');
// A deleted folder in the bin: one row (its name, how many cases, days left); tapped, its cases below.
function binFolderHTML({ folder: f, cases }, { now, picked, open }) {
  const inside = open ? `<div class="bin-inside">${cases.map((m) => `<div class="row bin-case"><span class="row-main"><b>${esc(M.caseTitle(m))}</b><span class="sub">${esc(m.preview || STATUS[m.state] || '')}</span></span></div>`).join('') || '<p class="sub">文件夹是空的。</p>'}</div>` : '';
  return `<div class="swipe${picked ? ' picked' : ''}" data-folder="${esc(f.id)}"><div class="swipe-acts">${ACTS.trash.map(([k, l]) => `<button type="button" class="sa-${k}" data-swipe="${k}">${l}</button>`).join('')}</div>`
    + `<button type="button" class="row swipe-face case-row bin-folder" aria-expanded="${!!open}"><span class="case-pick" aria-hidden="true">${icon('check')}</span>${icon('folder', 'folder-ic')}<span class="row-main">`
    + `<span class="case-top"><b>${esc(f.name)}</b><span class="case-time">${esc(M.dueLabel(f.deletedAt, now))}</span></span><span class="case-pre">${cases.length} 个病例</span></span>${icon('chevron', 'fold-ic')}</button></div>${inside}`;
}

// What a page shows (no DOM): kind 'all' (the history; q: a search), 'folder' (folder: its id) or 'trash'.
// picked: chosen case ids (and 'folder:<id>' in the bin); collapsed: { folders, pinned } folded away;
// expanded: the bin's folders opened.
export function casesHTML(lib, { kind, folder = null, q = '', now = Date.now(), picked = new Set(), collapsed = {}, expanded = new Set() }) {
  const row = (m, extra = {}) => caseRowHTML(m, { lib, now, kind, ...extra, picked: picked.has(m.id) });
  if (kind === 'trash') {
    const items = M.binItems(lib);
    return items.length
      ? `<p class="sub cases-note">删除的病例和文件夹在这里保留 ${M.TRASH_DAYS} 天，之后连同照片自动彻底删除。</p><div class="list">${items.map((x) => (x.kind === 'case' ? row(x.meta) : binFolderHTML(x, { now, picked: picked.has(`folder:${x.folder.id}`), open: expanded.has(x.folder.id) }))).join('')}</div>`
      : `<p class="sub cases-empty">${EMPTY.trash}</p>`;
  }
  if (kind === 'folder') {
    const groups = M.groupCases(M.caseList(lib, folder));
    return groups.length ? groupsHTML(groups, row, collapsed) : `<p class="sub cases-empty">${EMPTY.folder}</p>`;
  }
  if (q.trim()) {
    const hits = M.searchCases(lib, q);
    return hits.length
      ? `<h3 class="group-label">找到 ${hits.length} 个病例</h3><div class="list">${hits.map((h) => row(h.meta, { q, at: h.at, folder: h.folder })).join('')}</div>`
      : `<div class="cases-none">${icon('search')}<p>没有找到包含“${esc(q.trim())}”的病例</p><p class="sub">试试症状、检查、药名或模型名。</p></div>`;
  }
  const c = M.counts(lib), loose = M.caseList(lib, null), fl = M.folderList(lib);
  const folderRows = fl.length ? `<div class="list">${fl.map(folderRowHTML).join('')}</div>` : `<p class="sub cases-empty">${EMPTY.noFolders}</p>`;
  const folders = `<section class="cases-sec"><div class="sec-row">${foldHTML('folders', '<span class="label">文件夹</span>', !!collapsed.folders)}<button type="button" class="linkish" data-act="new-folder">${icon('plus')}新建</button></div>`
    + `${collapsed.folders ? '' : folderRows}</section>`;
  const list = loose.length ? groupsHTML(M.groupCases(loose), row, collapsed) : `<p class="sub cases-empty">${c.cases ? EMPTY.filed : EMPTY.none}</p>`;
  return `${folders}<section class="cases-sec"><h2 class="label">病例</h2>${list}</section>`;
}

// Which sections are folded away (文件夹, 置顶): kept on this phone only.
const FOLD_KEY = 'va-cases-fold';
function readFold() { try { return JSON.parse(globalThis.localStorage.getItem(FOLD_KEY)) ?? {}; } catch { return {}; } }
function saveFold(v) { try { globalThis.localStorage.setItem(FOLD_KEY, JSON.stringify(v)); } catch { /* private mode */ } }

// ───────── sheets ─────────
function menuSheet(title, items, pick) {
  const s = openSheet({ title: cut(title, 22), html: `<div class="list">${items.map(([k, l]) => `<button type="button" class="row" data-k="${k}"><span class="row-main"><b class="${DANGER.has(k) ? 'danger-text' : ''}">${esc(l)}</b></span></button>`).join('')}</div>` });
  s.el.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) { s.close(); pick(b.dataset.k); } });
}
// A name to type: check(name) → '' or what's wrong; done(name) once it's right.
function nameSheet({ title, value = '', placeholder = '', max, ok, check, done }) {
  const s = openSheet({ title, html: `<form class="name-form"><input type="text" enterkeyhint="done" autocomplete="off" maxlength="${max}" placeholder="${esc(placeholder)}" value="${esc(value)}" aria-label="${esc(title)}"><p class="name-err" role="alert"></p><button class="btn primary" type="submit">${esc(ok)}</button></form>` });
  const input = s.el.querySelector('input'), err = s.el.querySelector('.name-err');
  input.focus();
  if (value) input.select();
  input.addEventListener('input', () => { err.textContent = ''; });
  s.el.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const why = check(input.value);
    if (why) { err.textContent = why; return; }
    input.blur(); s.close(); done(input.value.trim());
  });
}
// → Promise<boolean>: the red button was tapped.
function confirmSheet({ title, message, ok }) {
  return new Promise((resolve) => {
    let yes = false;
    const s = openSheet({ title, html: `<div class="confirm"><p class="sub">${esc(message)}</p><button type="button" class="btn danger-fill" data-yes>${esc(ok)}</button><button type="button" class="btn" data-no>取消</button></div>`, onClose: () => resolve(yes) });
    s.el.querySelector('[data-yes]').addEventListener('click', () => { yes = true; s.close(); });
    s.el.querySelector('[data-no]').addEventListener('click', () => s.close());
  });
}

// ───────── a page ─────────
function listPage(kind) {
  const store = myCases();
  let el = null, page = null, r = null, swipe = null, unsub = null, q = '', selecting = false, last = '', retry = 0, typing = 0;
  const picked = new Set(), expanded = new Set(); // picked: case ids, and 'folder:<id>' in the bin
  let collapsed = readFold();
  const lib = () => store.lib;
  const folderOf = (id) => lib().folders.find((f) => f.id === id && !f.deletedAt) ?? null;
  const binFolder = (id) => lib().folders.find((f) => f.id === id && f.deletedAt) ?? null;
  const here = () => (kind === 'folder' ? r.arg : null);
  const title = () => (kind === 'trash' ? '最近删除' : kind === 'folder' ? folderOf(here())?.name ?? '文件夹' : '病例历史');
  const undoable = (text, undo) => showToast(text, { action: '撤销', onAction: undo });
  const app = () => document.querySelector('.app');

  // ── drawing ──
  function paint(force = false) {
    if (!el?.isConnected) return;
    if (swipe?.busy() && !force) { clearTimeout(retry); retry = setTimeout(paint, 400); return; } // not under a finger
    if (kind === 'folder' && !folderOf(here())) { el.querySelector('.cases-content').innerHTML = '<p class="sub cases-empty">这个文件夹已经删除了。</p>'; paintBar(); return; }
    const html = casesHTML(lib(), { kind, folder: here(), q: kind === 'all' ? q : '', picked, collapsed, expanded });
    if (html !== last || force) { if (force) swipe?.close(); last = html; el.querySelector('.cases-content').innerHTML = html; }
    const shown = new Set(shownIds());
    for (const id of [...picked]) if (!shown.has(id)) picked.delete(id);
    paintBar();
  }
  // What can be picked on screen: cases; in the bin, deleted folders too.
  const keyOf = (row) => row.dataset.case ?? (kind === 'trash' && row.dataset.folder ? `folder:${row.dataset.folder}` : null);
  const shownIds = () => [...el.querySelectorAll('.swipe')].map(keyOf).filter(Boolean);
  function paintBar() {
    const bar = page.querySelector('.page-bar');
    bar.querySelector('.bar-title').textContent = selecting ? (picked.size ? `已选 ${picked.size} 个` : '选择病例') : title();
    bar.querySelector('.back').hidden = selecting;
    bar.querySelector('[data-act="all"]').hidden = !selecting;
    bar.querySelector('[data-act="all"]').textContent = picked.size && picked.size === shownIds().length ? '全不选' : '全选';
    bar.querySelector('[data-act="select"]').textContent = selecting ? '完成' : '选择';
    bar.querySelector('[data-act="select"]').hidden = !selecting && !shownIds().length;
    bar.querySelector('[data-act="more"]')?.toggleAttribute('hidden', selecting);
    bar.querySelector('[data-act="bin"]')?.toggleAttribute('hidden', selecting);
    bar.querySelector('[data-act="empty"]')?.toggleAttribute('hidden', selecting || !M.counts(lib()).trash);
    page.classList.toggle('selecting', selecting);
    app()?.classList.toggle('selecting', selecting);
    const ids = [...picked], all = ids.length && ids.every((id) => lib().cases[id]?.pinned);
    for (const b of page.querySelectorAll('.select-bar button')) {
      b.disabled = !ids.length || (b.dataset.bulk === 'out' && !ids.some((id) => lib().cases[id]?.folder));
      if (b.dataset.bulk === 'pin') b.textContent = all ? '取消置顶' : '置顶';
    }
  }
  function select(on) { selecting = on; picked.clear(); swipe?.close(); paint(true); }

  // ── changes ──
  const many = (ids, one, more) => (ids.length > 1 ? more.replace('N', ids.length) : one);
  function act(name, keys) {
    const fids = keys.filter((k) => k.startsWith('folder:')).map((k) => k.slice(7)).filter(binFolder);
    const ids = keys.filter((k) => lib().cases[k]);
    if (!ids.length && !fids.length) return;
    const done = () => { if (selecting) select(false); };
    if (fids.length && (name === 'restore' || name === 'purge')) { binAct(name, ids, fids, done); return; }
    if (!ids.length) return;
    if (name === 'archive' || name === 'move') { moveSheet(ids, name === 'move' ? '移到' : '归档到', done); return; }
    if (name === 'rename') { renameCase(ids[0]); return; }
    if (name === 'purge') {
      confirmSheet({ title: many(ids, '永久删除这个病例？', '永久删除这 N 个病例？'), message: '删除后不能恢复，照片也会一起删除。', ok: '永久删除' })
        .then((yes) => { if (yes) { store.drop(ids); done(); } });
      return;
    }
    let undo, text;
    if (name === 'delete') { undo = store.change((l) => M.deleteCases(l, ids, Date.now())); text = many(ids, '已移到最近删除', 'N 个病例已移到最近删除'); }
    else if (name === 'restore') { undo = store.change((l) => M.restoreCases(l, ids)); text = many(ids, '已恢复', '已恢复 N 个病例'); }
    else if (name === 'out') { undo = store.change((l) => M.moveCases(l, ids, null)); text = many(ids, '已移出文件夹', 'N 个病例已移出文件夹'); }
    else if (name === 'pin') { const on = !ids.every((id) => lib().cases[id].pinned); undo = store.change((l) => M.pinCases(l, ids, on)); text = on ? '已置顶' : '已取消置顶'; }
    else return;
    undoable(text, undo);
    done();
  }
  // In the bin, with deleted folders among them: back with their cases, or gone with them.
  function binAct(name, ids, fids, done) {
    const n = ids.length + fids.length, one = n === 1 ? binFolder(fids[0])?.name : null;
    if (name === 'restore') {
      const undo = store.change((l) => { const a = M.restoreCases(l, ids), b = M.restoreFolders(l, fids); return () => { b(); a(); }; });
      undoable(one ? `已恢复文件夹“${one}”` : `已恢复 ${n} 项`, undo);
      done();
      return;
    }
    const inside = Object.values(lib().cases).filter((m) => fids.includes(m.via)).map((m) => m.id);
    confirmSheet({ title: one ? `永久删除文件夹“${one}”？` : `永久删除这 ${n} 项？`, message: `${inside.length ? `连同文件夹里的 ${inside.length} 个病例，` : ''}删除后不能恢复，照片也会一起删除。`, ok: '永久删除' })
      .then((yes) => { if (yes) { store.drop([...ids, ...inside], fids); done(); } });
  }
  function moveSheet(ids, heading, done) {
    const from = new Set(ids.map((id) => lib().cases[id]?.folder ?? null));
    const only = from.size === 1 ? [...from][0] : undefined;
    const rows = M.folderList(lib()).map((f) => `<button type="button" class="row" data-to="${esc(f.id)}"${f.id === only ? ' disabled' : ''}>${icon('folder', 'folder-ic')}<span class="row-main"><b>${esc(f.name)}</b></span><span class="count">${f.count}</span></button>`).join('');
    const out = [...from].some(Boolean) ? `<button type="button" class="row" data-to="">${icon('back')}<span class="row-main"><b>移出文件夹</b><span class="sub">回到“病例”</span></span></button>` : '';
    const s = openSheet({ title: heading, html: `<div class="list">${out}${rows}<button type="button" class="row" data-to="+">${icon('plus')}<span class="row-main"><b>新建文件夹…</b></span></button></div>` });
    s.el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-to]');
      if (!b || b.disabled) return;
      s.close();
      const to = b.dataset.to;
      const move = (id) => { const undo = store.change((l) => M.moveCases(l, ids, id)); undoable(id ? `已归档到“${folderOf(id)?.name}”` : many(ids, '已移出文件夹', 'N 个病例已移出文件夹'), undo); done(); };
      if (to === '+') newFolder((f) => move(f.id));
      else move(to || null);
    });
  }
  function newFolder(then = () => {}) {
    nameSheet({ title: '新建文件夹', placeholder: '文件夹名称，比如“猫泌尿”', max: 20, ok: '新建', check: (n) => M.folderNameError(lib(), n),
      done: (n) => { let f; store.change((l) => { f = M.addFolder(l, n, { id: newCaseId(), now: Date.now() }); }); then(f); } });
  }
  function renameCase(id) {
    const m = lib().cases[id];
    nameSheet({ title: '病例改名', value: m.name || m.title, placeholder: m.title, max: 40, ok: '完成', check: M.caseNameError,
      done: (n) => store.change((l) => M.renameCase(l, id, n === m.title ? '' : n)) });
  }
  function folderAct(name, id) {
    const f = folderOf(id);
    if (!f) return;
    if (name === 'fpin') { const undo = store.change((l) => M.pinFolder(l, id, !f.pinned)); undoable(f.pinned ? '已取消置顶' : '已置顶', undo); }
    else if (name === 'frename') {
      nameSheet({ title: '文件夹改名', value: f.name, max: 20, ok: '完成', check: (n) => M.folderNameError(lib(), n, id), done: (n) => store.change((l) => M.renameFolder(l, id, n)) });
    } else if (name === 'fdelete') {
      const n = M.caseList(lib(), id).length;
      confirmSheet({ title: `删除文件夹“${f.name}”？`, message: n ? `“${f.name}”里的 ${n} 个病例会一起移到最近删除，${M.TRASH_DAYS} 天内都可以恢复。` : '这个文件夹是空的。', ok: '删除文件夹' }).then((yes) => {
        if (!yes) return;
        const undo = store.change((l) => M.deleteFolder(l, id, Date.now()));
        undoable(`已删除文件夹“${f.name}”`, undo);
        if (kind === 'folder' && here() === id) page.querySelector('.back').click();
      });
    }
  }
  const folderMenu = (id) => { const f = folderOf(id); if (f) menuSheet(f.name, [['fpin', f.pinned ? '取消置顶' : '置顶'], ['frename', '改名'], ['fdelete', '删除文件夹']], (k) => folderAct(k, id)); };
  function caseMenu(id) {
    const m = lib().cases[id];
    if (!m) return;
    const items = kind === 'trash' ? [['restore', '恢复'], ['purge', '永久删除']]
      : [['pin', m.pinned ? '取消置顶' : '置顶'], ['rename', '改名'], ['archive', m.folder ? '移到其他文件夹…' : '归档到…'], ...(m.folder ? [['out', '移出文件夹']] : []), ['delete', '删除']];
    menuSheet(M.caseTitle(m), items, (k) => act(k, [id]));
  }
  const binMenu = (id) => { const f = binFolder(id); if (f) menuSheet(f.name, [['restore', '恢复'], ['purge', '永久删除']], (k) => act(k, [`folder:${id}`])); };
  function emptyTrash() {
    const items = M.binItems(lib());
    if (!items.length) return;
    const ids = Object.values(lib().cases).filter((m) => m.deletedAt).map((m) => m.id), fids = items.filter((x) => x.kind === 'folder').map((x) => x.folder.id);
    confirmSheet({ title: '清空最近删除？', message: `${ids.length} 个病例${fids.length ? `（含 ${fids.length} 个文件夹里的）` : ''}会被永久删除，照片也一起删除，不能恢复。`, ok: '清空' }).then((yes) => { if (yes) store.drop(ids, fids); });
  }

  // ── taps ──
  function tapRow(row) {
    const id = row.dataset.case, fid = row.dataset.folder, key = keyOf(row);
    if (selecting) {
      if (!key) return;
      if (picked.has(key)) picked.delete(key); else picked.add(key);
      row.classList.toggle('picked', picked.has(key));
      paintBar();
      return;
    }
    if (fid && kind === 'trash') { if (expanded.has(fid)) expanded.delete(fid); else expanded.add(fid); paint(true); }
    else if (fid) navigate(`/folder/${encodeURIComponent(fid)}`);
    else if (kind === 'trash') caseMenu(id);
    else navigate(`/ask?case=${encodeURIComponent(id)}`);
  }
  function onClick(e) {
    const b = e.target.closest('[data-act], [data-go], [data-bulk], [data-toggle]');
    if (!b) return;
    if (b.dataset.toggle) { collapsed = { ...collapsed, [b.dataset.toggle]: !collapsed[b.dataset.toggle] }; saveFold(collapsed); paint(true); return; }
    if (b.dataset.go) { if (!selecting) navigate(b.dataset.go); return; }
    if (b.dataset.bulk) { act(b.dataset.bulk, [...picked]); return; }
    const a = b.dataset.act;
    if (a === 'select') select(!selecting);
    else if (a === 'all') { const ids = shownIds(), all = picked.size === ids.length; picked.clear(); if (!all) ids.forEach((id) => picked.add(id)); paint(true); }
    else if (a === 'new-folder') newFolder();
    else if (a === 'more') folderMenu(here());
    else if (a === 'empty') emptyTrash();
    else if (a === 'bin') { if (!selecting) navigate('/trash'); }
  }

  return {
    title,
    render(body, route) {
      el = body; r = route; page = body.closest('.page');
      page.classList.add('cases-page');
      page.querySelectorAll('.cases-ctl').forEach((x) => x.remove());
      const bar = page.querySelector('.page-bar');
      bar.querySelector('.back').insertAdjacentHTML('afterend', '<button type="button" class="bar-act linkish cases-ctl bar-left" data-act="all" hidden>全选</button>');
      bar.insertAdjacentHTML('beforeend', `<div class="bar-acts cases-ctl">${kind === 'all' ? `<button type="button" class="bar-act round" data-act="bin" aria-label="最近删除">${icon('trash')}</button>` : ''}${kind === 'folder' ? `<button type="button" class="bar-act round" data-act="more" aria-label="文件夹操作">${icon('more')}</button>` : ''}${kind === 'trash' ? '<button type="button" class="bar-act linkish danger-text" data-act="empty" hidden>清空</button>' : ''}<button type="button" class="bar-act linkish" data-act="select">选择</button></div>`);
      page.insertAdjacentHTML('beforeend', `<div class="select-bar lg cases-ctl">${BULK[kind].map(([k, l]) => `<button type="button" data-bulk="${k}"${DANGER.has(k) ? ' class="danger-text"' : ''} disabled>${l}</button>`).join('')}</div>`);
      el.innerHTML = `<div class="cases-view">${kind === 'all' ? `<div class="cases-search"><label class="search-box">${icon('search')}<input type="search" enterkeyhint="search" placeholder="搜索病例、症状、检查、模型" aria-label="搜索病例" autocomplete="off"></label></div>` : ''}<div class="cases-content"></div></div>`;
      const input = el.querySelector('.cases-search input');
      input?.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(() => { q = input.value; paint(); }, 120); });
      input?.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
      page.addEventListener('click', onClick);
      swipe = bindSwipeRows(el, {
        enabled: () => !selecting,
        onTap: tapRow,
        onLongPress: (row) => (row.dataset.folder ? (kind === 'trash' ? binMenu : folderMenu)(row.dataset.folder) : caseMenu(row.dataset.case)),
        onAction: (row, k) => (row.dataset.folder ? (kind === 'trash' ? act(k, [`folder:${row.dataset.folder}`]) : folderAct(k, row.dataset.folder)) : act(k, [row.dataset.case])),
      });
      unsub = store.subscribe(() => paint());
      store.ready.then(() => { if (kind !== 'folder') store.purge(); paint(true); });
    },
    show() { app()?.classList.toggle('selecting', selecting); if (kind !== 'folder') store.purge(); paint(); },
    hide() { app()?.classList.remove('selecting'); swipe?.close(); },
    destroy() {
      clearTimeout(retry); clearTimeout(typing);
      unsub?.(); swipe?.destroy(); page?.removeEventListener('click', onClick);
      if (selecting) app()?.classList.remove('selecting');
      el = null;
    },
  };
}

export const historyView = () => listPage('all');
export const folderView = () => listPage('folder');
export const trashView = () => listPage('trash');
