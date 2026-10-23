// 疾病 (the tab's root): every disease as a row, searched and filtered by the website's rules
// (src/kb/disease-filter.js), 30 rows at a time as the list nears its end. The filters stay while the
// app runs, so coming back finds the list as it was.
import { esc, icon, spBadge, urgencyBadge, diseaseHref } from '../../util.js';
import { kb, api } from '../../kb.js';
import { filterDiseases } from '../../kb/disease-filter.js';
import { openSheet } from '../sheet.js';

export const BATCH = 30;
const SPECIES = ['dog', 'cat']; // one column order for the badges, whatever the content's
const st = { q: '', sp: 'all', sys: 'all', u: 'all' };
let shown = BATCH, io = null;

const row = (d) => `<a class="row d-row" href="${diseaseHref(d.id)}"><span class="row-main"><b>${esc(d.name)}</b><span class="sub">${esc(d.en)}</span></span><span class="d-tags">${d.urgency === 'emergency' ? urgencyBadge('emergency') : ''}${SPECIES.filter((s) => d.species.includes(s)).map(spBadge).join('')}</span></a>`;

// The rows for filter state st, the first `count` of them, and a marker that asks for more.
export function listHTML(items, st, count) {
  const list = filterDiseases(items, st);
  if (!list.length) return '<div class="page-state"><p class="sub">没有符合条件的疾病。</p><button class="btn sm" data-act="reset">清除筛选</button></div>';
  return `<div class="list">${list.slice(0, count).map(row).join('')}</div>${list.length > count ? '<div class="more" data-more><span class="spinner sm"></span></div>' : ''}`;
}

function chipsHTML() {
  const sys = st.sys !== 'all' ? kb.system(st.sys) : null;
  const chip = (on, act, label, v = '') => `<button class="chip${on ? ' on' : ''}" data-act="${act}"${v ? ` data-v="${v}"` : ''} aria-pressed="${on}">${label}</button>`;
  return chip(st.sp === 'all' && st.u === 'all' && st.sys === 'all', 'all', '全部')
    + chip(st.sp === 'dog', 'sp', '犬', 'dog') + chip(st.sp === 'cat', 'sp', '猫', 'cat')
    + chip(st.u === 'emergency', 'emergency', `${icon('alert')}急症`)
    + chip(!!sys, 'sys', `${sys ? `<span class="dot" style="background:${esc(sys.color)}"></span>${esc(sys.name)}` : '系统'}${icon('chevron', 'down')}`);
}

export const load = () => api.list('disease');
export const title = () => '疾病';

export function render(el, r, data) {
  const items = data.items;
  el.innerHTML = `<header class="root-head"><div><p class="label">疾病库 · ${items.length} 种</p><h1 class="title">疾病</h1></div></header>
    <div class="list-tools">
      <label class="search-box">${icon('search')}<input type="search" placeholder="病名、俗称、缩写或症状" value="${esc(st.q)}" enterkeyhint="search" autocomplete="off" aria-label="搜索疾病"></label>
      <div class="chips" role="group" aria-label="筛选"></div>
    </div>
    <p class="count" role="status"></p>
    <div class="d-list"></div>`;
  const box = el.querySelector('.d-list'), chips = el.querySelector('.chips'), input = el.querySelector('input');
  const watch = () => {
    io?.disconnect();
    const more = box.querySelector('[data-more]');
    if (!more || !('IntersectionObserver' in globalThis)) return;
    io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { shown += BATCH; drawList(); } }, { root: el.closest('.page'), rootMargin: '600px 0px' });
    io.observe(more);
  };
  const drawList = () => {
    box.innerHTML = listHTML(items, st, shown);
    el.querySelector('.count').textContent = `共 ${filterDiseases(items, st).length} 种`;
    watch();
  };
  const changed = () => { shown = BATCH; chips.innerHTML = chipsHTML(); drawList(); };
  const pickSystem = () => {
    const used = new Set(items.map((d) => d.system));
    const opt = (id, name, color) => `<button class="row${st.sys === id ? ' on' : ''}" data-sys="${esc(id)}">${color ? `<span class="dot" style="background:${esc(color)}"></span>` : ''}<span class="row-main"><b>${esc(name)}</b></span>${st.sys === id ? icon('check') : ''}</button>`;
    const sheet = openSheet({ title: '按系统筛选', html: `<div class="list">${opt('all', '全部系统')}${kb.systems.filter((s) => used.has(s.id)).map((s) => opt(s.id, s.name, s.color)).join('')}</div>` });
    sheet.el.addEventListener('click', (e) => { const b = e.target.closest('[data-sys]'); if (b) { st.sys = b.dataset.sys; sheet.close(); changed(); } });
  };
  const act = {
    all() { Object.assign(st, { sp: 'all', u: 'all', sys: 'all' }); },
    sp(b) { st.sp = st.sp === b.dataset.v ? 'all' : b.dataset.v; },
    emergency() { st.u = st.u === 'emergency' ? 'all' : 'emergency'; },
    reset() { Object.assign(st, { q: '', sp: 'all', u: 'all', sys: 'all' }); input.value = ''; },
  };
  el.onclick = (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'sys') { pickSystem(); return; }
    act[b.dataset.act]?.(b); changed();
  };
  input.addEventListener('input', () => { st.q = input.value; shown = BATCH; drawList(); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
  changed();
}

export function destroy() { io?.disconnect(); io = null; }
