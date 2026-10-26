// The iOS app's pages on screen: one layer per Dock tab with its stack of pages (each page keeps its
// own scroll position), 病例助手 as an overlay (with 病例历史's pages pushed onto it), iOS-style push and pop, the left-edge swipe back (both
// pages follow the finger), dragging 病例助手 down to close it, instant tab switches (as on iOS), and
// the loading / failed / not-found states (离线 is the phone's network: network.js). The model lives in tabs.js, the motion's math in
// motion.js. Everything moves with transform and opacity only, so the compositor can run it.
import { createTabs, isAppPath, TABS } from './tabs.js';
import { parsePath, PAGES, pageTitle } from '../pages.js';
import { onNavigate, onReplace } from '../nav.js';
import { renderView, reloadForNewVersion } from '../render.js';
import { boot, ApiError } from '../kb.js';
import { icon } from '../util.js';
import { PAGE, coveredX, dimAt, finishes, velocity, remainingMs, edgeSwipe, quiet, afterFrame } from './motion.js';
import { createDock } from './dock.js';

// SLOW: spinner after; MOVE: a push or pop and its cleanup; EDGE: the swipe-back zone; IDLE: when the
// pages' code and the lists of two other tabs are fetched ahead, so switching to them is instant.
const SLOW = 150, MOVE = PAGE.ms + 40, EDGE = 28, IDLE = 1200;
// Controls with their own drag: a touch starting on one never begins the edge swipe.
const OWN_DRAG = '.dock, .orb, .lseg, input[type="range"], .sheet-back, .sd-back, .drawer-head';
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

// routes: { '/path': () => import(view) }. onShow(url, view, data) after a page is drawn. warm(): the
// addresses of heavy pages to build once off screen while idle (see below).
export function startRouter({ shell, routes, onShow = () => {}, warm = () => [] }) {
  const tabs = createTabs();
  // [{ url, el, body, view }] parallel to the stacks; 'overlay': 病例助手 and the pages pushed onto it
  const pages = Object.fromEntries([...TABS, 'overlay'].map((t) => [t, []]));
  const ov = pages.overlay;

  const overlayLayer = shell.querySelector('.overlay-layer');
  const layer = (t) => (t === 'overlay' ? overlayLayer : shell.querySelector(`.tab-layer[data-tab="${t}"]`));
  const visible = () => ov.at(-1) ?? pages[tabs.active].at(-1);

  function makePage(url, { root = false } = {}) {
    const el = document.createElement('section');
    el.className = `page${root ? ' is-root' : ''}`;
    el.innerHTML = `${root ? '' : `<header class="page-bar glass-bar"><button class="back" aria-label="返回">${icon('back', 'ic-back')}</button><h1 class="bar-title"></h1></header>`}<div class="page-body"></div>`;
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
    if (!page.warm) onShow(page.url, page.view, data);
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
  // Pages get their own compositing layer only while they move (will-change), not for good.
  const moving = (...ps) => { ps.forEach((p) => p?.el.classList.add('moving')); setTimeout(() => ps.forEach((p) => p?.el.classList.remove('moving')), MOVE); };
  // Starts a CSS transition from the class's position: a forced layout, not a frame callback (frames
  // may not come while the web view is in the background, and the page would stay off screen).
  const slideIn = (el, cls = 'entering') => { void el.offsetWidth; el.classList.remove(cls); };

  // The black layer that dims a covered page: one per tab, kept just under the top page and shown while
  // a page is covered. Its opacity moves; the pages' never does (shell.css).
  const dims = new Map();
  const dimOf = (t) => {
    if (!dims.has(t)) { const d = document.createElement('div'); d.className = 'page-dim'; d.setAttribute('aria-hidden', 'true'); dims.set(t, d); }
    return dims.get(t);
  };
  // After a pop: under the new top page, already on (no fade: that page hides it), or gone at the root.
  const placeDim = (t) => {
    const dim = dimOf(t), top = pages[t].at(-1);
    if (pages[t].length < 2) { dim.remove(); dim.classList.remove('on'); return; }
    if (dim.nextElementSibling !== top.el) layer(t).insertBefore(dim, top.el);
    dim.classList.add('on');
  };

  function ensureRoot(t) {
    if (pages[t].length) return;
    const p = makePage(tabs.stack(t)[0], { root: true });
    pages[t].push(p); layer(t).append(p.el); load(p);
  }
  // A tab switch is instant, as on iOS: the new tab is simply shown.
  function showTab(t) {
    for (const x of TABS) layer(x).hidden = x !== t;
    dock.setActive(t);
  }
  // 病例助手 goes down (pages pushed onto it go right), all at once.
  function closeOverlay() {
    if (!ov.length) return;
    const gone = ov.splice(0);
    // Closed by a swipe or a drag, nothing else takes the focus: the keyboard would stay up.
    if (overlayLayer.contains(document.activeElement)) document.activeElement.blur();
    shell.classList.remove('has-overlay');
    dimOf('overlay').classList.remove('on');
    moving(...gone);
    gone.forEach((o) => o.el.classList.add('leaving'));
    later(() => { gone.forEach(destroy); if (!ov.length) { dimOf('overlay').remove(); overlayLayer.hidden = true; } });
  }
  // The new page slides in at once, and its content is drawn in the frame after the slide has started:
  // the slide runs on the GPU and goes on while the page is built (50–90 ms for the long ones), where
  // building it first held the slide back by that much.
  function push(t, url) {
    const below = pages[t].at(-1), p = makePage(url), dim = dimOf(t);
    pages[t].push(p);
    p.el.classList.add('entering');
    layer(t).append(p.el);
    dim.classList.remove('on');
    layer(t).insertBefore(dim, p.el); // the dim fades in under the page that slides in
    hide(below);
    slideIn(p.el);
    dim.classList.add('on');
    afterFrame(() => load(p));
    below?.el.classList.add('covered');
    moving(p, below);
  }
  function popTo(t, n) { // keep the first n pages of tab t
    const gone = pages[t].splice(n);
    const top = pages[t].at(-1);
    moving(top, gone.at(-1));
    top.el.classList.remove('covered');
    dimOf(t).classList.remove('on'); // fades out with the slide
    gone.forEach((g, i) => { if (i === gone.length - 1) { g.el.classList.add('leaving'); later(() => { destroy(g); placeDim(t); }); } else destroy(g); });
    reveal(top);
  }

  // Applies one result of the navigation model to the screen.
  function apply(res, url) {
    if (res.action === 'overlay') {
      const root = ov[0];
      // Already open (a case picked in 病例历史 over it): back down to it, shown anew in place.
      if (root && root.url.split('?')[0] === url.split('?')[0] && root.view?.update) {
        if (ov.length > 1) popTo('overlay', 1);
        root.url = url; root.view.update(parsePath(...split(url)));
        return;
      }
      ov.splice(0).forEach(destroy); dimOf('overlay').remove();
      hide(pages[tabs.active].at(-1));
      const o = makePage(url); // with a bar: 返回 closes it, and dragging the bar down
      ov.push(o);
      o.el.classList.add('ov-root', 'entering');
      overlayLayer.hidden = false; overlayLayer.append(o.el);
      shell.classList.add('has-overlay');
      load(o);
      slideIn(o.el);
      moving(o);
      return;
    }
    if (res.tab === 'overlay') { if (res.action === 'push') push('overlay', url); return; }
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

  const dock = createDock(shell.querySelector('.dock'), { onSelect: select });
  shell.querySelector('.orb').addEventListener('click', () => open('/ask'));

  // Swipe from the left edge goes back, as everywhere on iOS: the page follows the finger and the one
  // beneath comes back from the left. 病例助手 closes the same way (it follows the finger off to the
  // right), or by dragging its bar down. On release the gesture finishes (far enough, or flicked) or
  // returns, at the finger's speed.
  let drag = null, frame = 0;
  const paint = () => {
    frame = 0;
    const d = drag;
    if (!d?.locked) return;
    if (d.kind === 'back') {
      d.top.el.style.transform = `translate3d(${d.dist}px,0,0)`;
      d.below.el.style.transform = `translate3d(${coveredX(d.dist, d.size)}px,0,0)`;
      d.dim.style.opacity = dimAt(d.dist, d.size, d.dimmed);
    } else if (d.kind === 'close') d.top.el.style.transform = `translate3d(${d.dist}px,0,0)`;
    else d.top.el.style.transform = `translate3d(0,${d.dist}px,0)`;
  };
  const els = (d) => (d.kind === 'back' ? [d.top.el, d.below.el, d.dim] : [d.top.el]);
  shell.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1 || drag) return;
    const t = e.touches[0], key = ov.length ? 'overlay' : tabs.active, stack = pages[key];
    const at = { x0: t.clientX, y0: t.clientY, dist: 0, locked: false };
    // Over 病例助手, a pushed page goes back; 病例助手 itself closes.
    const edge = edgeSwipe({ x: t.clientX, edge: EDGE, depth: stack.length, overlay: ov.length === 1, onControl: !!e.target.closest?.(OWN_DRAG) });
    if (edge === 'close') {
      drag = { ...at, kind: 'close', top: ov[0], size: shell.clientWidth, samples: [{ x: t.clientX, t: e.timeStamp }] };
    } else if (ov.length === 1 && e.target.closest?.('.overlay-layer .page-bar')) {
      drag = { ...at, kind: 'dismiss', top: ov[0], size: shell.clientHeight, samples: [{ x: t.clientY, t: e.timeStamp }] };
    } else if (edge === 'back') {
      drag = { ...at, kind: 'back', top: stack.at(-1), below: stack.at(-2), dim: dimOf(key), size: shell.clientWidth, samples: [{ x: t.clientX, t: e.timeStamp }] };
    }
  }, { passive: true });
  shell.addEventListener('touchmove', (e) => {
    const d = drag;
    if (!d) return;
    const t = e.touches[0], dx = t.clientX - d.x0, dy = t.clientY - d.y0;
    const along = d.kind === 'dismiss' ? dy : dx, across = d.kind === 'dismiss' ? dx : dy;
    if (!d.locked) {
      if (Math.abs(across) > 10 && Math.abs(across) > Math.abs(along)) { drag = null; return; } // a scroll
      if (along < 8) return;
      d.locked = true;
      if (d.kind === 'back') d.dimmed = parseFloat(getComputedStyle(d.dim).opacity) || 0;
      els(d).forEach((el) => { el.style.transition = 'none'; el.classList.add('moving'); });
      d.top.el.style.overflowY = 'hidden'; // the page stops scrolling while it is dragged
    }
    d.dist = Math.max(0, along);
    d.samples.push({ x: d.kind === 'dismiss' ? t.clientY : t.clientX, t: e.timeStamp });
    if (d.samples.length > 8) d.samples.shift();
    if (!frame) frame = requestAnimationFrame(paint);
  }, { passive: true });
  const release = (e) => {
    const d = drag;
    if (!d) return;
    drag = null;
    if (frame) { cancelAnimationFrame(frame); frame = 0; }
    if (!d.locked) return;
    const v = velocity(d.samples), done = e.type === 'touchend' && finishes(d.dist, d.size, v);
    const ms = remainingMs(done ? d.size - d.dist : d.dist, d.size, done ? v : 0);
    // From where the finger left them to the end (or back), in the time the rest of the way takes.
    els(d).forEach((el) => {
      el.style.transition = `transform ${ms}ms var(--ease-page), opacity ${ms}ms var(--ease-page)`;
      el.style.transform = ''; el.style.opacity = ''; el.style.overflowY = '';
    });
    // 病例助手 swiped away carries on off to the right (closing alone would send it down).
    if (done && d.kind === 'close') d.top.el.style.transform = 'translate3d(100%,0,0)';
    if (done) back();
    setTimeout(() => els(d).forEach((el) => { el.style.transition = ''; el.classList.remove('moving'); }), ms + 40);
  };
  shell.addEventListener('touchend', release);
  shell.addEventListener('touchcancel', release);

  // First screen: what the address names (today when it names nothing).
  showTab('today'); ensureRoot('today');
  const start = here();
  if (start !== '/' && isAppPath(start.split('?')[0])) open(start);
  // Once the first screen is up: every page's code, and the 疾病 and 速查 lists drawn in their hidden
  // tabs (not 3D, which would build its model), so the first visit to them is instant too.
  setTimeout(() => {
    Object.values(routes).forEach((loader) => loader().catch(() => {}));
    ['diseases', 'reference'].forEach(ensureRoot);
    setTimeout(warmUp, IDLE);
  }, IDLE);

  // The first visit to a heavy page (数据, a disease) paid for its fonts, styles and compiled code at
  // the moment of the tap: the slide started ~250 ms late. Each is built once beforehand, off screen
  // and invisible, then thrown away; only while no finger is on the screen, one at a time.
  let lastTouch = -Infinity;
  shell.addEventListener('touchstart', () => { lastTouch = performance.now(); }, { passive: true, capture: true });
  async function warmUp() {
    for (const url of warm()) {
      while (!quiet(lastTouch, performance.now(), 800)) await new Promise((r) => setTimeout(r, 500));
      const host = document.createElement('div');
      host.className = 'warm-host'; host.setAttribute('aria-hidden', 'true'); host.inert = true;
      document.body.append(host);
      const p = makePage(url);
      p.warm = true;
      host.append(p.el);
      try { await load(p); void p.el.offsetHeight; } catch { /* only a warm-up */ } finally { destroy(p); host.remove(); }
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  return { open, back, select, tabs };
}

