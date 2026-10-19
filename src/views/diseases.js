import { icon, esc, spBadge, urgencyBadge, diseaseHref, fmtPct } from '../util.js';
import { stripMarkup } from '../kb/text.js';
import { kb, api } from '../kb.js';
import { normalize, terms } from '../kb/normalize.js';
import { dxSrc } from '../images.js';
import { enhance } from '../motion.js';
import { footer } from './footer.js';

const st = { q: '', sp: 'all', sys: 'all', u: 'all' };
const PAGE = 24; // cards rendered per step; more load as the user nears the end of the list
let root = null, DISEASES = [], current = [], shown = PAGE, io = null;
const memo = { key: null, shown: PAGE };
const hay = new WeakMap(); // disease → normalized searchable text (same rules as the server search)
const textOf = (d) => {
  // Readable text only: citation markers ([@msd]) must not make "msd" match every disease.
  if (!hay.has(d)) hay.set(d, normalize([d.name, d.en, ...(d.aliases || []), ...(d.keywords || []), d.summary, ...(d.signs || [])].map((t) => stripMarkup(t ?? '', (id) => kb.get(id)?.name)).join('\u0001')));
  return hay.get(d);
};

const URG_ORDER = { emergency: 0, urgent: 1, routine: 2 };
function filtered() {
  const ts = terms(st.q);
  return DISEASES.filter((d) => (st.sp === 'all' || d.species.includes(st.sp))
    && (st.sys === 'all' || d.system === st.sys)
    && (st.u === 'all' || d.urgency === st.u)
    && ts.every((t) => textOf(d).includes(t)));
}

const EMPTY = `<div class="card" style="grid-column:1/-1;padding:40px;text-align:center"><p class="muted">没有符合条件的疾病。</p><button class="btn sm" data-clear style="margin-top:12px">清除筛选</button></div>`;

function cards(list, from, to) {
  return list.slice(from, to).map((d, i) => `<a class="card d-card" href="${diseaseHref(d.id)}" data-reveal style="--i:${i % 6}">
    <div class="img"><img class="img-fade" src="${dxSrc(d.id)}" alt="${esc(d.name)}受累结构示意" loading="lazy" width="800" height="500">${d.urgency !== 'routine' ? `<span class="urg">${urgencyBadge(d.urgency)}</span>` : ''}</div>
    <div class="body">
      <div><h3>${esc(d.name)}</h3><div class="en">${esc(d.en)}</div></div>
      <p>${esc(stripMarkup(d.summary, (id) => kb.get(id)?.name))}</p>
      <div class="meta">${d.species.map(spBadge).join('')}<span class="badge"><span class="dot" style="background:${esc(kb.system(d.system)?.color)}"></span>${esc(kb.system(d.system)?.name)}</span>
      ${(d.epi || []).map((e) => `<span class="badge" title="VetCompass 初级诊疗患病率排名">${e.sp === 'dog' ? '犬' : '猫'}第 ${e.rank} 位 · ${fmtPct(e.pct, e.sp)}%</span>`).join('')}</div>
    </div>
  </a>`).join('');
}

function chips(key, opts) {
  return opts.map(([v, n, dot]) => `<button class="chip ${st[key] === v ? 'on' : ''}" data-k="${key}" data-v="${esc(v)}" aria-pressed="${st[key] === v}">${dot ? `<span class="dot" style="background:${esc(dot)}"></span>` : ''}${esc(n)}</button>`).join('');
}

// “显示更多” button doubling as the infinite-scroll sentinel.
function drawMore() {
  const slot = root.querySelector('#more-slot');
  const left = current.length - shown;
  slot.innerHTML = left > 0 ? `<button class="btn" data-more>显示更多（还有 ${left} 种）</button>` : '';
  io?.disconnect();
  if (left > 0 && 'IntersectionObserver' in window) {
    io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) showMore(); }, { rootMargin: '600px 0px' });
    io.observe(slot);
  }
}

function showMore() {
  if (!root || shown >= current.length) return;
  const grid = root.querySelector('#grid');
  grid.insertAdjacentHTML('beforeend', cards(current, shown, shown + PAGE));
  shown += PAGE;
  memo.shown = shown;
  enhance(grid);
  drawMore();
}

function draw() {
  root.querySelector('#f-sp').innerHTML = chips('sp', [['all', '全部'], ['dog', '犬'], ['cat', '猫']]);
  root.querySelector('#f-u').innerHTML = chips('u', [['all', '全部'], ['emergency', '急症'], ['urgent', '尽快处理'], ['routine', '常规']]);
  const used = new Set(DISEASES.map((d) => d.system));
  root.querySelector('#f-sys').innerHTML = chips('sys', [['all', '全部'], ...kb.systems.filter((s) => used.has(s.id)).map((s) => [s.id, s.name, s.color])]);
  current = filtered();
  // Same filters as last time (e.g. back from a disease page): show as many cards as before.
  const key = JSON.stringify(st);
  shown = memo.key === key ? Math.max(PAGE, memo.shown) : PAGE;
  memo.key = key;
  const grid = root.querySelector('#grid');
  grid.innerHTML = current.length ? cards(current, 0, shown) : EMPTY;
  memo.shown = shown;
  root.querySelector('#count').textContent = current.length;
  enhance(grid);
  drawMore();
}

export const title = () => '疾病库';
export const load = () => api.list('disease');

export function render(el, r, data) {
  root = el;
  DISEASES = data.items;
  el.innerHTML = `<div class="wrap">
    <div class="page-head"><div class="eyebrow" data-reveal>疾病库 · ${DISEASES.length} 种</div><h1 data-reveal style="--i:1">犬猫常见疾病</h1><span class="latin" data-reveal style="--i:2">Index morborum</span>
      <p data-reveal style="--i:3">按“概述 → 症状 → 诊断 → 治疗原则 → 实习要点”组织，每种疾病都配有受累结构示意图，并链接到 3D 模型和资料来源。<b>不提供药物剂量</b>，请以最新版处方集为准。</p></div>
    <div class="card filters">
      <div class="search-field">${icon('search')}<input type="search" id="q" placeholder="搜索病名、俗称、缩写或症状，如“细小”“GDV”“猫 呕吐”" value="${esc(st.q)}" aria-label="搜索疾病"></div>
      <div class="row"><span class="lbl">物种</span><span id="f-sp" class="chips"></span><span class="lbl" style="margin-left:12px">紧急度</span><span id="f-u" class="chips"></span><span class="count" role="status">共 <b id="count"></b> 种</span></div>
      <div class="row"><span class="lbl">系统</span><span id="f-sys" class="chips"></span></div>
    </div>
    <div class="d-grid" id="grid"></div>
    <div class="more-slot" id="more-slot"></div>
  </div>${footer()}`;
  el.querySelector('#more-slot').addEventListener('click', (e) => { if (e.target.closest('[data-more]')) showMore(); });
  el.querySelector('#q').addEventListener('input', (e) => { st.q = e.target.value; draw(); });
  // The chip rows are redrawn, so focus goes back to the chip just pressed (keyboard users stay in place).
  el.querySelector('.filters').addEventListener('click', (e) => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    const { k, v } = b.dataset, hadFocus = document.activeElement === b;
    st[k] = v; draw();
    if (hadFocus) el.querySelector(`.filters [data-k="${k}"][data-v="${CSS.escape(v)}"]`)?.focus();
  });
  el.querySelector('#grid').addEventListener('click', (e) => { if (e.target.closest('[data-clear]')) { Object.assign(st, { q: '', sp: 'all', sys: 'all', u: 'all' }); el.querySelector('#q').value = ''; draw(); } });
  draw();
}

export function destroy() { io?.disconnect(); io = null; root = null; }
export { URG_ORDER };
