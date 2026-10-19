import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import './styles.css';
import { icon, PAW, esc, anatomyHref, diseaseHref } from './util.js';
import { STRUCTURES } from './data/structures.js';
import { DISEASES } from './data/diseases.js';
import { SYSTEM_BY_ID } from './data/systems.js';
import { enhance, reducedMotion } from './motion.js';

const NAV = [['/anatomy', '3D 解剖'], ['/diseases', '疾病库'], ['/data', '数据'], ['/reference', '临床速查'], ['/sources', '来源与方法']];
const ROUTES = {
  '/': () => import('./views/home.js'), '/anatomy': () => import('./views/anatomy.js'), '/diseases': () => import('./views/diseases.js'),
  '/disease': () => import('./views/disease.js'), '/data': () => import('./views/data.js'), '/reference': () => import('./views/reference.js'), '/sources': () => import('./views/sources.js'),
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

function setActive(path) {
  topbar.querySelectorAll('.nav a, .nav-sheet a').forEach((a) => {
    const on = a.dataset.path === path || (a.dataset.path === '/diseases' && path === '/disease');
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

const setTitle = (view, r) => { const t = view.title?.(r); document.title = t ? `${t} · 宠医图谱` : '宠医图谱 · 犬猫 3D 解剖与临床知识库'; };

async function route() {
  const token = ++navToken;
  const r = parse();
  const loader = ROUTES[r.path];
  let view;
  try { view = loader ? await loader() : NOT_FOUND; } catch (e) { view = NOT_FOUND; }
  if (token !== navToken) return; // a newer navigation won the race
  setActive(r.path);
  if (current && current.view === view && view.update) { view.update(r); setTitle(view, r); return; }
  const first = !current;
  const swap = () => {
    current?.view?.destroy?.();
    main.innerHTML = '';
    window.scrollTo(0, 0);
    current = { view };
    document.body.dataset.page = r.path.slice(1) || 'home';
    view.render(main, r); // synchronous DOM; heavy work (3D, charts) continues afterwards
    setTitle(view, r);
    enhance(main);
    setMenu(false); onScroll();
  };
  if (!first && document.startViewTransition && !reducedMotion()) document.startViewTransition(swap);
  else {
    swap();
    if (!first) { main.classList.remove('page-enter'); void main.offsetWidth; main.classList.add('page-enter'); }
  }
  if (!first) main.focus({ preventScroll: true });
}
window.addEventListener('hashchange', route);
route();

// ───────── Global search ─────────
const searchRoot = document.getElementById('search-root');
let index = null;
function buildIndex() {
  const items = [];
  for (const [id, s] of Object.entries(STRUCTURES)) {
    items.push({ type: '解剖结构', title: s.name, sub: SYSTEM_BY_ID[s.sys]?.name, hay: [s.name, s.latin, s.en, s.summary].join(' ').toLowerCase(), href: anatomyHref(id) });
  }
  for (const d of DISEASES) items.push({ type: '疾病', title: d.name, sub: d.en, hay: [d.name, d.en, d.summary, ...(d.signs || [])].join(' ').toLowerCase(), href: diseaseHref(d.id) });
  for (const [a, t] of [['vitals', '生命体征参考值'], ['vaccines', '疫苗程序 WSAVA 2024'], ['bcs', '体况评分 BCS'], ['pain', '疼痛评估量表'], ['dehydration', '脱水评估'], ['toxins', '常见中毒物质'], ['access', '采血与注射部位'], ['flags', '急诊红旗征'], ['cpr', '心肺复苏 CPR'], ['iris', 'IRIS 慢性肾病分期']]) {
    items.push({ type: '临床速查', title: t, sub: '', hay: t.toLowerCase(), href: `#/reference?to=${a}` });
  }
  return items;
}
function closeSearch() { searchRoot.innerHTML = ''; document.body.style.overflow = ''; }
function go(href) { closeSearch(); if (location.hash === href) route(); else location.hash = href.slice(1); }
function openSearch(initial = '') {
  index ||= buildIndex();
  const prevFocus = document.activeElement;
  searchRoot.innerHTML = `<div class="sd-back" role="dialog" aria-modal="true" aria-label="全站搜索"><div class="sd">
    <div class="search-field">${icon('search')}<input type="search" id="sd-q" placeholder="搜索：心脏、坐骨神经、细小、疫苗…" autocomplete="off" aria-controls="sd-res"></div>
    <div class="sd-res" id="sd-res" role="listbox"></div>
    <div class="sd-foot"><span><kbd>↑</kbd><kbd>↓</kbd>选择</span><span><kbd>Enter</kbd>打开</span><span><kbd>Esc</kbd>关闭</span></div></div></div>`;
  document.body.style.overflow = 'hidden';
  const back = searchRoot.firstElementChild, q = back.querySelector('#sd-q'), res = back.querySelector('#sd-res');
  let sel = 0, hits = [];
  const draw = () => {
    const t = q.value.trim().toLowerCase();
    hits = t ? index.filter((i) => i.hay.includes(t)).slice(0, 40) : index.filter((i) => i.type !== '解剖结构').slice(0, 12);
    sel = Math.min(sel, Math.max(hits.length - 1, 0));
    if (!hits.length) { res.innerHTML = `<div class="sd-empty">没有找到“${esc(q.value)}”，试试中文名、英文名或症状</div>`; return; }
    let last = '';
    res.innerHTML = hits.map((h, i) => {
      const g = h.type !== last ? `<div class="sd-grp">${h.type}</div>` : '';
      last = h.type;
      return `${g}<a class="sd-item ${i === sel ? 'on' : ''}" href="${h.href}" data-i="${i}" role="option" aria-selected="${i === sel}">${esc(h.title)}<small>${esc(h.sub || '')}</small></a>`;
    }).join('');
    res.querySelector('.sd-item.on')?.scrollIntoView({ block: 'nearest' });
  };
  q.addEventListener('input', () => { sel = 0; draw(); });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, hits.length - 1); draw(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); draw(); e.preventDefault(); }
    if (e.key === 'Enter' && hits[sel]) { e.preventDefault(); go(hits[sel].href); }
  });
  back.addEventListener('click', (e) => {
    const item = e.target.closest('.sd-item');
    if (item) { e.preventDefault(); go(item.getAttribute('href')); return; }
    if (e.target === back) { closeSearch(); prevFocus?.focus?.(); }
  });
  q.value = initial;
  draw();
  q.focus();
}
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
  if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement?.tagName || '') && !searchRoot.innerHTML) { e.preventDefault(); openSearch(); }
  if (e.key === 'Escape' && searchRoot.innerHTML) closeSearch();
});
