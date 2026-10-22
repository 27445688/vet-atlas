// The app shell: the floating nav pill, the router and page transitions. Pages live at real paths
// (/disease/gdv); src/pages.js lists them, and the Worker serves each with its own <head>.
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import './styles.css';
import { icon, PAW } from './util.js';
import { kb, boot, ApiError } from './kb.js';
import { enhance, forgetReveals, reducedMotion } from './motion.js';
import { renderView, reloadForNewVersion } from './render.js';
import { transition } from './transition.js';
import { PAGES, parsePath, isPage, pageTitle, canonicalPath } from './pages.js';
import { navigate, onNavigate, onReplace, routed, isShown } from './nav.js';
import { openSearch, searchKeys } from './search.js';

const NAV = [['/anatomy', '3D 解剖'], ['/diseases', '疾病库'], ['/guides', '临床指引'], ['/data', '数据'], ['/reference', '临床速查'], ['/sources', '来源与方法'], ['/ask', '病例助手']];
// One code chunk per page; the keys are exactly the paths in src/pages.js (tests/pages.test.mjs checks).
const ROUTES = {
  '/': () => import('./views/home.js'), '/anatomy': () => import('./views/anatomy.js'), '/diseases': () => import('./views/diseases.js'),
  '/disease': () => import('./views/disease.js'), '/ask': () => import('./views/ask.js'), '/guides': () => import('./views/guides.js'), '/topic': () => import('./views/topic.js'), '/data': () => import('./views/data.js'), '/reference': () => import('./views/reference.js'), '/sources': () => import('./views/sources.js'),
};
const NOT_FOUND = {
  title: () => '页面不存在',
  render(el) {
    el.innerHTML = `<div class="wrap nf"><div class="big">404</div><h1 style="font-size:24px">这一页不在图谱里</h1><p>链接可能已经变更。可以从首页、3D 解剖或疾病库重新进入。</p>
      <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><a class="btn primary" href="/">回到首页</a><a class="btn" href="/anatomy">3D 解剖</a><a class="btn" href="/diseases">疾病库</a></div></div>`;
  },
};

const topbar = document.getElementById('topbar');
const main = document.getElementById('main');
let current = null;
let navToken = 0;

// Addresses from before path routing (/#/disease/gdv, shared or bookmarked) open the page they named,
// whether the tab loads them or they are typed into a tab already on the site.
const fromHashRoute = () => { if (!location.hash.startsWith('#/')) return false; history.replaceState(null, '', location.hash.slice(1)); return true; };
fromHashRoute();
history.scrollRestoration = 'manual'; // the router restores each entry's position itself

// The floating nav pill is rendered once; route changes only move the active marker (so it can animate).
topbar.innerHTML = `<div class="inner liquid-glass">
  <a class="brand" href="/" aria-label="宠医图谱 首页"><span class="mark">${PAW}</span><span class="wm"><b>宠医图谱</b><i>Atlas canis et felis</i></span></a>
  <nav class="nav" aria-label="主导航">${NAV.map(([p, n]) => `<a href="${p}" data-path="${p}">${n}</a>`).join('')}</nav>
  <div class="top-actions">
    <button class="btn-search" id="open-search" aria-label="搜索结构和疾病">${icon('search')}<span class="t">搜索</span><kbd>⌘K</kbd></button>
    <a class="btn primary top-cta" href="/anatomy">进入 3D</a>
    <button class="menu-btn" id="menu-btn" aria-label="打开菜单" aria-expanded="false" aria-controls="nav-sheet">${icon('menu')}</button>
  </div></div>
  <nav class="nav-sheet" id="nav-sheet" aria-label="主导航（移动端）" hidden>${[['/', '首页'], ...NAV].map(([p, n]) => `<a href="${p}" data-path="${p}">${n}</a>`).join('')}</nav>`;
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

// A page's own title, else the title its path has in src/pages.js.
const setTitle = (view, r, data) => { document.title = pageTitle(view.title ? view.title(r, data) : PAGES[r.path]?.title); };
// The canonical address follows the page shown (the Worker puts the first one in the HTML).
function setCanonical(r) {
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.append(link); }
  link.href = location.origin + canonicalPath(r);
}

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
    if (shown !== LOADING) setCanonical(r);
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
  routed();
  const r = parsePath(location.pathname, location.search);
  const restoreY = historyEntry();
  const slow = setTimeout(() => { if (token === navToken) show(LOADING, r); }, 150);
  const done = () => clearTimeout(slow);
  let view, data = null;
  try {
    await boot(); // the index: names, systems, links (once per visit)
    const loader = ROUTES[r.path];
    try { view = loader ? await loader() : NOT_FOUND; } catch (e) {
      // A tab opened before a new version was published asks for page code that no longer exists.
      if (reloadForNewVersion(e)) return done();
      view = FAILED;
    }
    if (token !== navToken) return done();
    setActive(r.path);
    if (current && current.view === view && view.update) { done(); view.update(r); setTitle(view, r, current.data); setCanonical(r); return; }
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
onNavigate(route);
onReplace(() => setCanonical(parsePath(location.pathname, location.search)));
// Back/forward to another page routes; a change of the #fragment alone leaves the page as it is.
addEventListener('popstate', () => { if (fromHashRoute() || !isShown()) route(); });

// A section (临床速查) or a source in a reference list; a source is centred and briefly highlighted.
function scrollToPart(id, behavior) {
  const el = id && document.getElementById(id);
  if (!el) return;
  const item = el.tagName === 'LI';
  el.scrollIntoView({ behavior, block: item ? 'center' : 'start' });
  if (item) { el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
}

// Links between pages open without a reload. A plain left click only: a new tab, a download or another
// site is left to the browser. Pages that handle a link themselves call preventDefault first.
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest?.('a[href]');
  if (!a) return;
  const href = a.getAttribute('href');
  // The skip link targets #main: focus the content.
  if (href === '#main') { e.preventDefault(); main.focus(); main.scrollIntoView(); return; }
  // Citation numbers link to this page with ?to=ref-N (util.js citeHref), so one opened in a new tab
  // lands on the source. A plain click just scrolls there, leaving the address alone.
  if (a.matches('sup.cite > a')) {
    e.preventDefault();
    scrollToPart(href.startsWith('#') ? href.slice(1) : new URL(href, location.href).searchParams.get('to'), reducedMotion() ? 'auto' : 'smooth');
    return;
  }
  if ((a.target && a.target !== '_self') || a.hasAttribute('download')) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || !isPage(url.pathname)) return;
  e.preventDefault();
  navigate(url.pathname + url.search + url.hash);
});

document.addEventListener('keydown', (e) => {
  if (searchKeys(e)) return;
  if (e.key === 'Escape' && !sheet.hidden) { setMenu(false); menuBtn.focus(); }
});

route();
