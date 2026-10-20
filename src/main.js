import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import './styles.css';
import { icon, PAW, entryHref, searchResultsHTML, searchOptionId } from './util.js';
import { kb, api, boot, ApiError } from './kb.js';
import { enhance, forgetReveals, reducedMotion } from './motion.js';
import { renderView, isStaleChunk } from './render.js';
import { transition } from './transition.js';
import { looksLikeAsk } from './ai/intent.js';
import { matchNote, noteHTML, fetchCheer, waitHTML } from './search-notes.js';

const NAV = [['/anatomy', '3D 解剖'], ['/diseases', '疾病库'], ['/guides', '临床指引'], ['/data', '数据'], ['/reference', '临床速查'], ['/sources', '来源与方法'], ['/ask', '病例助手']];
const ROUTES = {
  '/': () => import('./views/home.js'), '/anatomy': () => import('./views/anatomy.js'), '/diseases': () => import('./views/diseases.js'),
  '/disease': () => import('./views/disease.js'), '/ask': () => import('./views/ask.js'), '/guides': () => import('./views/guides.js'), '/topic': () => import('./views/topic.js'), '/data': () => import('./views/data.js'), '/reference': () => import('./views/reference.js'), '/sources': () => import('./views/sources.js'),
};
const NOT_FOUND = {
  title: () => '页面不存在',
  render(el) {
    el.innerHTML = `<div class="wrap nf"><div class="big">404</div><h1 style="font-size:24px">这一页不在图谱里</h1><p>链接可能已经变更。可以从首页、3D 解剖或疾病库重新进入。</p>
      <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><a class="btn primary" href="#/">回到首页</a><a class="btn" href="#/anatomy">3D 解剖</a><a class="btn" href="#/diseases">疾病库</a></div></div>`;
  },
};

const topbar = document.getElementById('topbar');
const main = document.getElementById('main');
let current = null;
let navToken = 0;

// The floating nav pill is rendered once; route changes only move the active marker (so it can animate).
topbar.innerHTML = `<div class="inner liquid-glass">
  <a class="brand" href="#/" aria-label="宠医图谱 首页"><span class="mark">${PAW}</span><span class="wm"><b>宠医图谱</b><i>Atlas canis et felis</i></span></a>
  <nav class="nav" aria-label="主导航">${NAV.map(([p, n]) => `<a href="#${p}" data-path="${p}">${n}</a>`).join('')}</nav>
  <div class="top-actions">
    <button class="btn-search" id="open-search" aria-label="搜索结构和疾病">${icon('search')}<span class="t">搜索</span><kbd>⌘K</kbd></button>
    <a class="btn primary top-cta" href="#/anatomy">进入 3D</a>
    <button class="menu-btn" id="menu-btn" aria-label="打开菜单" aria-expanded="false" aria-controls="nav-sheet">${icon('menu')}</button>
  </div></div>
  <nav class="nav-sheet" id="nav-sheet" aria-label="主导航（移动端）" hidden>${[['/', '首页'], ...NAV].map(([p, n]) => `<a href="#${p}" data-path="${p}">${n}</a>`).join('')}</nav>`;
topbar.querySelector('#open-search').onclick = () => openSearch();
const menuBtn = topbar.querySelector('#menu-btn'), sheet = topbar.querySelector('#nav-sheet');
const setMenu = (open) => { sheet.hidden = !open; menuBtn.setAttribute('aria-expanded', String(open)); menuBtn.innerHTML = icon(open ? 'close' : 'menu'); };
menuBtn.onclick = () => setMenu(sheet.hidden);
sheet.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
// composedPath: the menu button swaps its icon on click, so e.target may already be detached here.
document.addEventListener('click', (e) => { if (!sheet.hidden && !e.composedPath().includes(topbar)) setMenu(false); });
// Over the hero video the pill is pure glass; once content scrolls under it, it gains a dark fill for legibility.
const onScroll = () => topbar.classList.toggle('solid', scrollY > 24 || document.body.dataset.page !== 'home');
addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('va-search', (e) => openSearch(e.detail));

// 临床指引 appears in the navigation only once at least one guide is published.
function refreshNav() {
  const hasGuides = kb.all('topic').length > 0;
  topbar.querySelectorAll('[data-path="/guides"]').forEach((a) => { a.hidden = !hasGuides; });
}

function setActive(path) {
  topbar.querySelectorAll('.nav a, .nav-sheet a').forEach((a) => {
    const on = a.dataset.path === path || (a.dataset.path === '/diseases' && path === '/disease') || (a.dataset.path === '/guides' && path === '/topic');
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

function parse() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [p, qs] = raw.split('?');
  const parts = p.split('/').filter(Boolean);
  return { path: '/' + (parts[0] || ''), arg: parts[1], params: new URLSearchParams(qs || '') };
}

const setTitle = (view, r, data) => { const t = view.title?.(r, data); document.title = t ? `${t} · 宠医图谱` : '宠医图谱 · 犬猫 3D 解剖与临床知识库'; };

// Shown instead of a page while its data loads (only if that takes >150 ms) or when it fails.
const LOADING = { title: () => '正在加载', render(el) { el.innerHTML = '<div class="wrap page-state" aria-busy="true"><span class="spinner"></span><p>正在加载…</p></div>'; } };
const FAILED = {
  title: () => '数据暂时无法加载',
  render(el) {
    el.innerHTML = `<div class="wrap page-state"><h1>数据暂时无法加载</h1><p>可能是网络不稳定，或服务器正在更新数据。稍等片刻再试一次。</p><button class="btn primary" id="retry">${icon('reset')}重试</button></div>`;
    el.querySelector('#retry').onclick = () => route();
  },
};

function show(view, r, data, restoreY = null) {
  const swap = () => {
    current?.view?.destroy?.();
    forgetReveals();
    main.innerHTML = '';
    window.scrollTo(0, 0);
    document.body.dataset.page = r.path.slice(1) || 'home';
    const shown = renderView(view, main, r, data, FAILED); // synchronous DOM; heavy work (3D, charts) continues afterwards
    current = { view: shown, data };
    setTitle(shown, r, data);
    enhance(main);
    setMenu(false); onScroll(); refreshNav();
    // Back/forward returns to where the visitor was; otherwise ?to= names the part of the page to show.
    if (restoreY != null) window.scrollTo(0, restoreY);
    else if (r.params.get('to')) requestAnimationFrame(() => scrollToPart(r.params.get('to'), 'auto'));
    // Focus moves to the new content, unless the page focused something itself (病例助手's question box).
    if (shown !== LOADING && !main.contains(document.activeElement)) main.focus({ preventScroll: true });
  };
  const first = !current || current.view === LOADING;
  if (!first && document.startViewTransition && !reducedMotion()) {
    transition(document, swap);
  } else {
    swap();
    if (!first) { main.classList.remove('page-enter'); void main.offsetWidth; main.classList.add('page-enter'); }
  }
}

// Back/forward: each history entry gets a number (history.state.va); the scroll position of every
// entry is remembered, so returning to a list puts the visitor back where they were.
const scrollOf = new Map();
let entry = 0, entries = 0;
addEventListener('scroll', () => scrollOf.set(entry, scrollY), { passive: true });
function historyEntry() {
  const s = history.state;
  if (s && typeof s.va === 'number') { entry = s.va; entries = Math.max(entries, entry); return scrollOf.get(entry) ?? null; }
  entry = ++entries;
  history.replaceState({ ...(s ?? {}), va: entry }, '');
  return null;
}

async function route() {
  const token = ++navToken;
  const r = parse();
  const restoreY = historyEntry();
  const slow = setTimeout(() => { if (token === navToken) show(LOADING, r); }, 150);
  const done = () => clearTimeout(slow);
  let view, data = null;
  try {
    await boot(); // the index: names, systems, links (once per visit)
    const loader = ROUTES[r.path];
    try { view = loader ? await loader() : NOT_FOUND; } catch (e) {
      // A tab opened before a new version was published asks for page code that no longer exists:
      // reload once to pick up the new version (guarded so a real outage can't loop).
      if (isStaleChunk(e) && !recentReload()) { markReload(); location.reload(); return done(); }
      view = FAILED;
    }
    if (token !== navToken) return done();
    setActive(r.path);
    if (current && current.view === view && view.update) { done(); view.update(r); setTitle(view, r, current.data); return; }
    if (view.load) data = await view.load(r);
  } catch (e) {
    if (token !== navToken) return done();
    done();
    console.error(e);
    if (e instanceof ApiError && e.status === 404) show(NOT_FOUND, r);
    else show(FAILED, r);
    return;
  }
  done();
  if (token !== navToken) return;
  show(view, r, data, restoreY);
}
window.addEventListener('hashchange', route);
// A section (临床速查) or a source in a reference list; a source is centred and briefly highlighted.
function scrollToPart(id, behavior) {
  const el = document.getElementById(id);
  if (!el) return;
  const item = el.tagName === 'LI';
  el.scrollIntoView({ behavior, block: item ? 'center' : 'start' });
  if (item) { el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
}
// Citation numbers link to this page with ?to=ref-N (util.js citeHref), so one opened in a new tab
// lands on the source. A plain click just scrolls there, leaving the address alone.
// The skip link targets #main, which the router would treat as a page: focus the content instead.
document.addEventListener('click', (e) => {
  if (!e.target.closest?.('a[href="#main"]')) return;
  e.preventDefault();
  main.focus(); main.scrollIntoView();
});
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('sup.cite > a');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  const href = a.getAttribute('href');
  scrollToPart(href.startsWith('#/') ? new URLSearchParams(href.split('?')[1]).get('to') : href.slice(1), reducedMotion() ? 'auto' : 'smooth');
});
route();

// ───────── Global search (server side: /api/search) ─────────
const searchRoot = document.getElementById('search-root');
const RELOAD_KEY = 'va-reloaded';
const recentReload = () => { try { return Date.now() - Number(sessionStorage.getItem(RELOAD_KEY) || 0) < 60000; } catch { return true; } };
const markReload = () => { try { sessionStorage.setItem(RELOAD_KEY, String(Date.now())); } catch { /* reload anyway */ } };

// 病例助手 keeps its conversation in sessionStorage; offer to go back to it from an empty search.
const hasSavedChat = () => { try { return !!JSON.parse(sessionStorage.getItem('va-ai'))?.turns?.length; } catch { return false; } };
let cancelSearch = () => {}, prevFocus = null;
// While the dialog is open the rest of the page is inert: Tab, Shift+Tab and screen readers stay inside it.
const setInert = (on) => { for (const el of document.body.children) if (el !== searchRoot && el.tagName !== 'SCRIPT') el.inert = on; };
// Every way of closing (Esc, the backdrop, opening a result) ends here, and focus goes back to where it
// was before the dialog opened (when a new page opens, the router then moves it to the content).
function closeSearch() {
  if (!searchRoot.innerHTML) return;
  cancelSearch(); searchRoot.innerHTML = ''; document.body.style.overflow = ''; setInert(false);
  const back = prevFocus; prevFocus = null;
  if (back?.isConnected) back.focus({ preventScroll: true });
}
function go(href, pending) {
  if (pending) { try { sessionStorage.setItem('va-ai-pending', pending); } catch { href = `#/ask?q=${encodeURIComponent(pending)}`; } }
  closeSearch(); if (location.hash === href) route(); else location.hash = href.slice(1);
}
function openSearch(initial = '') {
  if (searchRoot.innerHTML) { const box = searchRoot.querySelector('#sd-q'); box.focus(); box.select(); return; } // already open (⌘K again): keep it, and where focus came from
  prevFocus = document.activeElement;
  searchRoot.innerHTML = `<div class="sd-back" role="dialog" aria-modal="true" aria-label="全站搜索"><div class="sd">
    <div class="search-field">${icon('search')}<input type="search" id="sd-q" placeholder="搜索疾病、结构，或描述病例、直接提问…" autocomplete="off" role="combobox" aria-label="搜索疾病、结构，或描述病例" aria-autocomplete="list" aria-expanded="false" aria-controls="sd-res"><button type="button" class="sd-close" aria-label="关闭搜索">${icon('close')}</button></div>
    <div class="sd-res" id="sd-res" role="listbox" aria-label="搜索结果"></div>
    <div class="sd-foot"><span><kbd>↑</kbd><kbd>↓</kbd>选择</span><span><kbd>Enter</kbd>打开</span><span><kbd>Esc</kbd>关闭</span><span class="sd-hint">支持中英文、缩写与症状，多个词用空格分开</span></div></div></div>`;
  document.body.style.overflow = 'hidden';
  setInert(true);
  const back = searchRoot.firstElementChild, q = back.querySelector('#sd-q'), res = back.querySelector('#sd-res');
  let sel = 0, hits = [], seq = 0, timer = 0, shown = null, pendingEnter = false, note = '';
  cancelSearch = () => { ++seq; clearTimeout(timer); pendingEnter = false; }; // closing drops a pending search and Enter
  const open = (h) => go(h.href ?? entryHref(h), h.pending);
  const defaults = () => [...kb.all('reference'), ...kb.all('disease').slice(0, 8)].map((e) => ({ ...e, sub: e.type === 'reference' ? '' : e.en }));
  // The first row hands the text to 病例助手 (#/ask); it is preselected when the text reads like a case or question.
  // The text travels in sessionStorage (not the URL), so only this site can start a question.
  const aiRow = (text) => ({ type: 'ai', href: '#/ask', name: text, pending: text });
  const resume = { type: 'ai', href: '#/ask', name: '', resume: true };
  // note: a status line under the first row (the search failed); kept while the selection moves.
  const paint = (items, empty = '', n = '') => {
    hits = items; note = n;
    sel = Math.min(sel, Math.max(hits.length - 1, 0));
    q.setAttribute('aria-expanded', String(hits.length > 0));
    if (!hits.length) { q.removeAttribute('aria-activedescendant'); res.innerHTML = empty ? `<div class="sd-empty">${empty}</div>` : ''; return; }
    res.innerHTML = searchResultsHTML(hits, sel, { note });
    q.setAttribute('aria-activedescendant', searchOptionId(sel)); // screen readers announce the selection
    res.querySelector('.sd-item.on')?.scrollIntoView({ block: 'nearest' });
  };
  const draw = (now = false) => {
    const text = q.value.trim();
    if (!text) { clearTimeout(timer); ++seq; shown = ''; paint([...(hasSavedChat() ? [resume] : []), ...defaults()], ''); return; }
    // The owner's notes (search-notes.js) replace the results; nothing is searched or opened.
    const note = matchNote(text);
    if (note) {
      clearTimeout(timer); ++seq; shown = text; hits = []; sel = 0; pendingEnter = false;
      q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant');
      res.scrollTop = 0;
      if (note.kind !== 'cheer') { res.innerHTML = noteHTML(note); return; }
      // Two fresh paragraphs from the AI each time; this note's own two if the AI can't answer.
      res.innerHTML = waitHTML();
      const mine = seq;
      fetchCheer().then((r) => { if (mine === seq) res.innerHTML = noteHTML({ kind: 'cheer', paragraphs: r ? [r.text, r.extra ?? note.paragraphs[1]] : note.paragraphs }); });
      return;
    }
    const mine = ++seq;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try {
        const j = await api.search(text);
        if (mine !== seq) return;
        const items = j.groups.flatMap((g) => g.items);
        // An entry whose name is exactly the text (猫哮喘, 心脏) wins; otherwise a lookup selects the first
        // entry and a case or question keeps the AI row.
        const exact = items.findIndex((i) => i.exact);
        if (sel === 0 && items.length && (exact >= 0 || !looksLikeAsk(text))) sel = exact >= 0 ? exact + 1 : 1;
        shown = text;
        paint([aiRow(text), ...items], '');
        if (pendingEnter) { pendingEnter = false; if (hits[sel]) open(hits[sel]); }
      } catch (e) { if (mine === seq) { shown = text; paint([aiRow(text)], '', '搜索暂时不可用，可以直接问 AI，或稍后再试。'); if (pendingEnter) { pendingEnter = false; if (looksLikeAsk(text)) open(hits[0]); } } }
    }, now ? 0 : 150);
  };
  q.addEventListener('input', () => { sel = 0; draw(); });
  q.addEventListener('keydown', (e) => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && hits.length) {
      sel = e.key === 'ArrowDown' ? Math.min(sel + 1, hits.length - 1) : Math.max(sel - 1, 0);
      paint(hits, '', note); e.preventDefault();
    }
    if (e.key === 'Enter' && !e.isComposing) { // Enter while the IME is composing only confirms the characters
      e.preventDefault();
      // Results still belong to earlier text (typing or paste within the debounce): search now, then open.
      if (q.value.trim() !== shown) { pendingEnter = true; draw(true); return; }
      if (hits[sel]) open(hits[sel]);
    }
  });
  back.addEventListener('click', (e) => {
    if (e.target.closest('.sd-close')) { closeSearch(); return; }
    const item = e.target.closest('.sd-item');
    if (item) { e.preventDefault(); const h = hits[Number(item.dataset.i)]; if (h) open(h); else go(item.getAttribute('href')); return; }
    if (e.target === back) closeSearch();
  });
  q.value = initial;
  draw();
  q.focus();
}
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
  if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement?.tagName || '') && !searchRoot.innerHTML) { e.preventDefault(); openSearch(); }
  if (e.key === 'Escape' && searchRoot.innerHTML) closeSearch();
  else if (e.key === 'Escape' && !sheet.hidden) { setMenu(false); menuBtn.focus(); }
});
