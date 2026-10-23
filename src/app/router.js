// The iOS app's pages on screen: one layer per Dock tab with its stack of pages (each page keeps its
// own scroll position), 病例助手 as an overlay, iOS-style push and pop, the left-edge swipe back, and
// the loading / failed / not-found / offline states. The model lives in tabs.js.
import { createTabs, isAppPath, TABS } from './tabs.js';
import { parsePath, PAGES, pageTitle } from '../pages.js';
import { onNavigate, onReplace } from '../nav.js';
import { renderView, reloadForNewVersion } from '../render.js';
import { kb, boot, ApiError } from '../kb.js';
import { icon } from '../util.js';

const SLOW = 150, MOVE = 300, EDGE = 24, SWIPE = 80;
const reduced = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const split = (url) => String(url).split(/(?=\?)/);
const here = () => `${location.pathname}${location.search}`;

const LOADING = { render(el) { el.innerHTML = '<div class="page-state" aria-busy="true"><span class="spinner"></span><p>正在加载…</p></div>'; } };
const NOT_FOUND = { title: () => '页面不存在', render(el) { el.innerHTML = '<div class="page-state"><p class="big">404</p><h2 class="section-title">这一页不在图谱里</h2><p class="sub">链接可能已经变更。</p></div>'; } };
const failedView = (retry) => ({
  title: () => '数据暂时无法加载',
  render(el) {
    el.innerHTML = `<div class="page-state"><h2 class="section-title">数据暂时无法加载</h2><p class="sub">可能是网络不稳定，或服务器正在更新数据。稍等片刻再试一次。</p><button class="btn primary" data-retry>${icon('reset')}重试</button></div>`;
    el.querySelector('[data-retry]').onclick = retry;
  },
});

// routes: { '/path': () => import(view) }. onShow(url, view, data) after a page is drawn.
export function startRouter({ shell, routes, onShow = () => {} }) {
  const tabs = createTabs();
  const pages = Object.fromEntries(TABS.map((t) => [t, []])); // [{ url, el, body, view }] parallel to the stacks
  let overlay = null;

  const layer = (t) => shell.querySelector(`.tab-layer[data-tab="${t}"]`);
  const overlayLayer = shell.querySelector('.overlay-layer');
  const visible = () => overlay ?? pages[tabs.active].at(-1);
  const banner = shell.querySelector('.offline-banner');

  function makePage(url, { root = false } = {}) {
    const el = document.createElement('section');
    el.className = `page${root ? ' is-root' : ''}`;
    el.innerHTML = `${root ? '' : `<header class="page-bar glass-bar"><button class="back" aria-label="返回">${icon('back')}<span>返回</span></button><h1 class="bar-title"></h1></header>`}<div class="page-body"></div>`;
    el.querySelector('.back')?.addEventListener('click', () => back());
    return { url, el, body: el.querySelector('.page-body'), view: null };
  }

  // Loads the page's view and data into it; a slow load shows a spinner, a failure says so.
  async function load(page) {
    const r = parsePath(...split(page.url));
    const slow = setTimeout(() => { if (!page.view) renderView(LOADING, page.body, r, null, LOADING); }, SLOW);
    let view = NOT_FOUND, data = null;
    try {
      await boot();
      const loader = routes[r.path];
      if (loader) {
        try { view = await loader(); } catch (e) { if (reloadForNewVersion(e)) return; throw e; }
        if (view.load) data = await view.load(r);
      }
    } catch (e) {
      console.error(e);
      view = e instanceof ApiError && e.status === 404 ? NOT_FOUND : failedView(() => { page.view = null; load(page); });
    } finally { clearTimeout(slow); }
    if (!page.el.isConnected) return;
    page.view?.destroy?.();
    page.view = renderView(view, page.body, r, data, failedView(() => { page.view = null; load(page); }));
    const title = page.view.title ? page.view.title(r, data) : PAGES[r.path]?.title;
    const bar = page.el.querySelector('.bar-title');
    if (bar) { bar.textContent = title ?? ''; largeTitle(page, bar); }
    if (page === visible()) { document.title = pageTitle(title); syncAddress(page.url); }
    banner.hidden = !kb.offline;
    onShow(page.url, page.view, data);
  }

  // iOS large titles: a page with its own big title (h1) keeps the bar's title hidden until the big
  // one scrolls under the bar.
  function largeTitle(page, bar) {
    page.titleWatch?.disconnect();
    const big = page.body.querySelector('h1');
    if (!big || !('IntersectionObserver' in globalThis)) { bar.classList.add('shown'); return; }
    const under = page.el.querySelector('.page-bar').offsetHeight;
    page.titleWatch = new IntersectionObserver(([e]) => bar.classList.toggle('shown', !e.isIntersecting), { root: page.el, rootMargin: `-${under}px 0px 0px 0px` });
    page.titleWatch.observe(big);
  }

  const syncAddress = (url) => { try { history.replaceState(null, '', url); } catch { /* sandboxed */ } };
  const hide = (page) => { page?.view?.hide?.(); };
  const reveal = (page) => {
    if (!page) return;
    page.view?.show?.();
    document.title = pageTitle(page.view?.title ? page.view.title(parsePath(...split(page.url)), null) : PAGES[parsePath(...split(page.url)).path]?.title);
    syncAddress(page.url);
  };
  const destroy = (page) => { page.view?.destroy?.(); page.titleWatch?.disconnect(); page.el.remove(); };
  const later = (f) => (reduced() ? f() : setTimeout(f, MOVE));
  // Starts a CSS transition from the class's position: a forced layout, not a frame callback (frames
  // may not come while the web view is in the background, and the page would stay off screen).
  const slideIn = (el, cls = 'entering') => { void el.offsetWidth; el.classList.remove(cls); };

  function ensureRoot(t) {
    if (pages[t].length) return;
    const p = makePage(tabs.stack(t)[0], { root: true });
    pages[t].push(p); layer(t).append(p.el); load(p);
  }
  function showTab(t) {
    for (const x of TABS) layer(x).hidden = x !== t;
    shell.querySelectorAll('.dock [data-tab]').forEach((b) => { const on = b.dataset.tab === t; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  }
  function closeOverlay() {
    if (!overlay) return;
    const o = overlay; overlay = null;
    shell.classList.remove('has-overlay');
    o.el.classList.add('leaving');
    later(() => { destroy(o); overlayLayer.hidden = true; });
  }
  function push(t, url) {
    const below = pages[t].at(-1), p = makePage(url);
    pages[t].push(p);
    p.el.classList.add('entering');
    layer(t).append(p.el);
    hide(below);
    slideIn(p.el);
    below?.el.classList.add('covered');
    load(p);
  }
  function popTo(t, n) { // keep the first n pages of tab t
    const gone = pages[t].splice(n);
    const top = pages[t].at(-1);
    top.el.classList.remove('covered');
    gone.forEach((g, i) => { if (i === gone.length - 1) { g.el.classList.add('leaving'); later(() => destroy(g)); } else destroy(g); });
    reveal(top);
  }

  // Applies one result of the navigation model to the screen.
  function apply(res, url) {
    if (res.action === 'overlay') {
      if (overlay && overlay.url.split('?')[0] === url.split('?')[0] && overlay.view?.update) { overlay.url = url; overlay.view.update(parsePath(...split(url))); return; }
      if (overlay) destroy(overlay);
      hide(pages[tabs.active].at(-1));
      overlay = makePage(url); // with a bar: 返回 closes it
      overlay.el.classList.add('entering');
      overlayLayer.hidden = false; overlayLayer.append(overlay.el);
      shell.classList.add('has-overlay');
      slideIn(overlay.el);
      load(overlay);
      return;
    }
    closeOverlay();
    const t = res.tab;
    if (res.action === 'switch') {
      hide(visible());
      showTab(t); ensureRoot(t);
      const stack = tabs.stack(t), have = pages[t];
      if (have[0].url !== stack[0]) { have[0].url = stack[0]; rootChanged(have[0]); }
      // A link from another tab may have pushed a page onto this one.
      if (stack.length > have.length) push(t, stack.at(-1));
      else if (stack.length < have.length) popTo(t, stack.length);
      else reveal(have.at(-1));
    } else if (res.action === 'push') push(t, url);
    else if (res.action === 'none') reveal(pages[t].at(-1)); // already on top (behind 病例助手, which just closed)
    else if (res.action === 'root') {
      ensureRoot(t);
      const root = pages[t][0];
      if (pages[t].length > 1) popTo(t, 1);
      if (root.url !== tabs.stack(t)[0]) { root.url = tabs.stack(t)[0]; rootChanged(root); }
      root.el.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' });
      reveal(root);
    }
  }
  // The atlas's single page shows something else (?s=): update in place when the view can.
  function rootChanged(page) {
    if (page.view?.update) page.view.update(parsePath(...split(page.url)));
    else { page.view = null; load(page); }
  }

  function open(url) { apply(tabs.open(url), url); }
  function back() {
    const res = tabs.back();
    if (!res) return false;
    if (res.action === 'close-overlay') { closeOverlay(); reveal(pages[tabs.active].at(-1)); }
    else popTo(res.tab, tabs.stack(res.tab).length);
    return true;
  }
  function select(t) {
    const res = tabs.select(t);
    if (res.action === 'switch') { closeOverlay(); hide(visible()); showTab(t); ensureRoot(t); reveal(pages[t].at(-1)); }
    else apply(res, tabs.current(t));
  }

  // Links between pages stay in the app; citations scroll to their source on the same page.
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest?.('a[href]');
    if (!a) return;
    const href = a.getAttribute('href');
    if (a.matches('sup.cite > a')) {
      e.preventDefault();
      const id = href.startsWith('#') ? href.slice(1) : new URL(href, location.href).searchParams.get('to');
      const target = id && visible()?.el.querySelector(`[id="${CSS.escape(id)}"]`);
      target?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' });
      target?.classList.remove('hit'); void target?.offsetWidth; target?.classList.add('hit');
      return;
    }
    if (a.target === '_blank') return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || !isAppPath(u.pathname)) return;
    e.preventDefault();
    open(u.pathname + u.search);
  });
  // Shared code (search results, a question handed to 病例助手) navigates through nav.js.
  onNavigate(() => open(here()));
  // A page that records its own state (a structure picked in 3D) is shown anew under that address.
  onReplace(() => { const url = here(), p = visible(); tabs.replace(url); if (p) { p.url = url; onShow(url, p.view, null); } });

  shell.querySelector('.dock').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) select(b.dataset.tab); });
  shell.querySelector('.orb').addEventListener('click', () => open('/ask'));

  // Swipe from the left edge goes back, as everywhere on iOS.
  let swipe = null;
  shell.addEventListener('touchstart', (e) => {
    const t = e.touches[0], p = visible();
    if (e.touches.length !== 1 || t.clientX > EDGE || !p || (!overlay && pages[tabs.active].length < 2)) return;
    swipe = { x: t.clientX, y: t.clientY, p, dx: 0 };
  }, { passive: true });
  shell.addEventListener('touchmove', (e) => {
    if (!swipe) return;
    const t = e.touches[0];
    swipe.dx = Math.max(0, t.clientX - swipe.x);
    if (Math.abs(t.clientY - swipe.y) > swipe.dx && swipe.dx < 10) { swipe = null; return; }
    swipe.p.el.style.transition = 'none';
    swipe.p.el.style.transform = `translateX(${swipe.dx}px)`;
  }, { passive: true });
  shell.addEventListener('touchend', () => {
    if (!swipe) return;
    const { p, dx } = swipe; swipe = null;
    p.el.style.transition = ''; p.el.style.transform = '';
    if (dx > SWIPE) back();
  });

  // First screen: what the address names (today when it names nothing).
  showTab('today'); ensureRoot('today');
  const start = here();
  if (start !== '/' && isAppPath(start.split('?')[0])) open(start);
  return { open, back, select, tabs };
}

