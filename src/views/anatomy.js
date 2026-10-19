import { icon, esc, sysChip, reviewBadge, diseaseChip, sourceList, richText } from '../util.js';
import { kb, api } from '../kb.js';
import { plateSrc } from '../images.js';
import { getViewer, webglOK, nextFrame } from '../viewerHost.js';
import { imgFade, reducedMotion } from '../motion.js';
import { isStaleChunk } from '../render.js';

// visit: each render of the page gets a number; async work from an earlier visit (still waiting for a
// frame or for the 3D code to download) checks it and stops instead of taking over the new page.
let viewer = null, root = null, off = [], alive = false, visit = 0;
const st = { sp: 'dog', sex: 'male', sel: null, q: '', focus: true, sys: null, plate: null };
// Groups the visitor opened in the structure list stay open across re-renders (selection, model switch).
const openGroups = new Set();
// No WebGL: the stage shows the static plate of a system instead of the 3D model.
let noGL = false;

const LOADING = '<div><span class="spinner"></span>正在生成 3D 模型…</div>';
const RESTORING = '<div role="status"><span class="spinner"></span>3D 视图中断了，正在恢复…</div>';
// Same guard as the router's: a tab opened before a new version asks for 3D code that no longer
// exists; reload once to pick up the new version, but never loop on a real outage.
const RELOAD_KEY = 'va-reloaded';
const recentReload = () => { try { return Date.now() - Number(sessionStorage.getItem(RELOAD_KEY) || 0) < 60000; } catch { return true; } };
const markReload = () => { try { sessionStorage.setItem(RELOAD_KEY, String(Date.now())); } catch { /* reload anyway */ } };

// The layout puts the list below the model up to 900 px wide (styles.css: @media (max-width: 900px)).
const narrow = () => matchMedia('(max-width: 900px)').matches;
// The model a selection needs: a structure that exists in one species or sex only switches to it.
function fitModel() {
  const s = st.sel && kb.get(st.sel);
  if (s?.only) st.sp = s.only;
  if (s?.sex) st.sex = s.sex;
}

const VIEWS = [['left', '左侧'], ['right', '右侧'], ['dorsal', '背侧'], ['ventral', '腹侧'], ['cranial', '头侧'], ['oblique', '斜视']];
const SPN = { dog: '犬', cat: '猫' }, SEXN = { male: '公', female: '母' };

const DENTAL = {
  dog: { up: [110, 109, 108, 107, 106, 105, 104, 103, 102, 101], lo: [411, 410, 409, 408, 407, 406, 405, 404, 403, 402, 401] },
  cat: { up: [109, 108, 107, 106, 104, 103, 102, 101], lo: [409, 408, 407, 404, 403, 402, 401] },
};
function dentalChart(sp) {
  const d = DENTAL[sp];
  const mirror = (arr, q) => arr.slice().reverse().map((n) => q * 100 + (n % 100));
  const cell = (n) => {
    const t = n % 100, q = Math.floor(n / 100);
    const cls = t === 4 ? 'c' : (q <= 2 && t === 8) || (q >= 3 && t === 9) ? 'k' : '';
    return `<span class="t ${cls}">${n}</span>`;
  };
  return `<div class="dental">
    <div class="jaw">${d.up.map(cell).join('')}<span style="width:8px"></span>${mirror(d.up, 2).map(cell).join('')}</div>
    <div class="jaw">${d.lo.map(cell).join('')}<span style="width:8px"></span>${mirror(d.lo, 3).map(cell).join('')}</div>
    <p class="note">改良 Triadan 编号（面对动物：左上为右上颌 1xx）。<span class="dot" style="background:var(--signal)"></span> 犬齿 &nbsp;<span class="dot" style="background:var(--cat)"></span> 裂齿（上颌 P4、下颌 M1）${sp === 'cat' ? '。猫缺少上颌 05、下颌 05–06。' : ''}</p>
  </div>`;
}

// Structure details are fetched on selection and kept for the visit.
const details = new Map();
async function loadDetail(id) {
  try { details.set(id, await api.entry(id)); } catch (e) { details.set(id, { error: true }); }
  if (st.sel === id) refresh('panel');
}

function panelHTML() {
  const idx = st.sel && kb.get(st.sel);
  if (!idx) {
    const present = new Set(viewer ? viewer.ids().map((id) => viewer.systemOf(id)) : kb.systems.map((x) => x.id));
    return `<div class="panel-in empty-panel">
      <div class="intro"><div class="eyebrow">3D 解剖图谱</div><h2>${SPN[st.sp]} · ${SEXN[st.sex]}</h2><span class="latin">${st.sp === 'dog' ? 'Canis familiaris' : 'Felis catus'}</span></div>
      <div class="hint"><span class="n">1</span><span>在模型上<b>点击</b>任意结构，或在${narrow() ? '下方' : '左侧'}列表里选择。</span></div>
      <div class="hint"><span class="n">2</span><span>拖动旋转、滚轮或双指缩放、右键平移。底部工具栏可以<b>拆解</b>和<b>剖切</b>；右上角罗盘显示当前方位。</span></div>
      <div class="p-sec"><h4>按系统浏览</h4><div class="mini-plates">${kb.systems.filter((x) => present.has(x.id)).map((x) => `<button class="mini-plate" data-only="${x.id}"><img class="img-fade" src="${plateSrc(st.sp, x.id)}" alt="" loading="lazy" width="1200" height="720">${x.name}</button>`).join('')}</div></div>
      <div class="p-sec"><h4>颜色约定</h4><div class="color-key">
        <span><i style="background:var(--artery)"></i>动脉</span><span><i style="background:var(--vein)"></i>静脉</span>
        <span><i style="background:var(--pulm-a)"></i>肺动脉</span><span><i style="background:var(--pulm-v)"></i>肺静脉</span>
        <span><i style="background:var(--portal)"></i>门静脉</span><span><i style="background:var(--nerve)"></i>神经</span>
        <span><i style="background:var(--lymph-duct)"></i>淋巴管</span><span><i style="background:var(--lymph)"></i>淋巴结</span>
      </div></div>
      <div class="callout info">${icon('info')}<span>这是按犬猫解剖学资料程序化生成的<b>示意模型</b>：结构的相对位置、走行和数量（椎骨、肋骨、齿式、乳腺对数等）经过核对，器官形状做了简化，不能替代真实标本或影像。</span></div>
    </div>`;
  }
  const d = details.get(st.sel);
  if (!d) loadDetail(st.sel);
  const sys = kb.system(idx.system);
  const head = (badge) => `<div class="panel-head">
      <div class="row">${sysChip(idx.system)}${badge}</div>
      <h2>${esc(idx.name)}</h2>
      <div><span class="latin">${esc(idx.latin || '')}</span> <span class="muted">· ${esc(idx.en || '')}</span></div>
    </div>`;
  if (!d || d.error) {
    return `<div class="panel-in" style="--sys:${esc(sys?.color || 'var(--accent)')}">${head('')}
      ${d?.error ? `<div class="callout">${icon('alert')}<span>这个结构的说明暂时无法加载。<button class="linkish" data-act="retry">重试</button></span></div>` : '<div class="panel-skel" aria-busy="true"><i></i><i></i><i></i><i></i></div>'}</div>`;
  }
  const s = d.entry, sources = d.sources;
  const rt = (t) => richText(t, sources, st.sp);
  return `<div class="panel-in" style="--sys:${esc(sys?.color || 'var(--accent)')}">
    <div class="panel-head">
      <div class="row">${sysChip(s.system)}${reviewBadge(s.review, s)}</div>
      <h2>${esc(s.name)}</h2>
      <div><span class="latin">${esc(s.latin)}</span> <span class="muted">· ${esc(s.en)}</span></div>
    </div>
    <div class="panel-actions">
      <button class="btn sm" data-act="fly">${icon('target')}定位</button>
      <button class="btn sm" data-act="isolate">${icon('isolate')}只看${esc(sys?.name || '')}</button>
      <button class="btn sm" data-act="clear">${icon('close')}取消选择</button>
    </div>
    <div class="p-sec"><h4>概述</h4><p>${rt(s.summary)}</p></div>
    ${st.sel === 'teeth' ? `<div class="p-sec"><h4>${SPN[st.sp]}恒齿 · Triadan 编号</h4>${dentalChart(st.sp)}</div>` : ''}
    <div class="p-sec"><h4>犬猫差异</h4><div class="sp-pair"><div class="sp-card"><b>犬</b>${rt(s.dog)}</div><div class="sp-card cat"><b>猫</b>${rt(s.cat)}</div></div></div>
    <div class="p-sec"><h4>临床要点</h4><ul>${s.clinical.map((c) => `<li>${rt(c)}</li>`).join('')}</ul></div>
    ${s.diseases?.length ? `<div class="p-sec"><h4>相关疾病</h4><div class="chips">${s.diseases.map(diseaseChip).join('')}</div></div>` : ''}
    <div class="p-sec"><h4>资料来源</h4>${sourceList(sources)}</div>
    <p class="note">最后更新 ${esc(s.updated)}</p>
  </div>`;
}

function layersHTML() {
  const ids = viewer ? viewer.ids() : [];
  return kb.systems.map((sy) => {
    const n = ids.filter((id) => viewer.systemOf(id) === sy.id).length;
    if (!n) return '';
    const on = viewer.visible.has(sy.id);
    return `<div class="layer ${on ? '' : 'off'}">
      <span class="dot" style="background:${esc(sy.color)}"></span>
      <button class="nm" data-only="${sy.id}" title="只看${sy.name}">${sy.name}</button><span class="ct">${n}</span>
      <button class="tg" data-toggle="${sy.id}" aria-pressed="${on}" aria-label="显示${sy.name}">${icon(on ? 'eye' : 'eyeOff')}</button></div>`;
  }).join('');
}

function listHTML() {
  const ids = viewer ? viewer.ids() : kb.all('structure').filter((e) => !e.only || e.only === st.sp).map((e) => e.id);
  const sysOf = (id) => (viewer ? viewer.systemOf(id) : kb.get(id)?.system);
  const q = st.q.trim().toLowerCase();
  const html = kb.systems.map((sy) => {
    const items = ids.filter((id) => kb.get(id) && sysOf(id) === sy.id)
      .filter((id) => { if (!q) return true; const s = kb.get(id); return [s.name, s.latin, s.en].join(' ').toLowerCase().includes(q); });
    if (!items.length) return '';
    const open = q || (st.sel && items.includes(st.sel)) || openGroups.has(sy.id);
    return `<details class="struct-group" data-sys="${sy.id}" ${open ? 'open' : ''}><summary><span class="dot" style="background:${esc(sy.color)}"></span>${esc(sy.name)}<span class="ct">${items.length}</span></summary>
      ${items.map((id) => `<button class="struct-item ${id === st.sel ? 'on' : ''}" data-id="${id}">${esc(kb.get(id).name)}</button>`).join('')}</details>`;
  }).join('');
  if (html) return html;
  // Not in this model (子宫 on a male, 锁骨 on a dog): offer it anyway; selecting it switches the model.
  const elsewhere = q ? kb.all('structure').filter((s) => !ids.includes(s.id) && [s.name, s.latin, s.en].join(' ').toLowerCase().includes(q)) : [];
  const where = (s) => `${s.only ? (s.only === 'cat' ? '猫' : '犬') : ''}${s.sex ? (s.sex === 'female' ? '母' : '公') : ''}模型`;
  return elsewhere.length
    ? `<p class="note" style="padding:8px">当前模型里没有，下面的结构在其他模型中：</p>${elsewhere.map((s) => `<button class="struct-item" data-id="${s.id}">${esc(s.name)} <small class="muted">（${where(s)}）</small></button>`).join('')}`
    : `<p class="note" style="padding:8px">没有匹配“${esc(st.q)}”的结构</p>`;
}

// Re-rendering the list, the layers or the panel replaces the button that had keyboard focus, and
// focus falls back to <body>. Remember which button it was and focus its replacement afterwards.
function focusKey() {
  const a = document.activeElement;
  const box = a?.closest?.('#struct-list, #layers, #panel');
  if (!box || !root?.contains(box)) return null;
  const cssStr = (v) => (window.CSS?.escape ? CSS.escape(v) : v);
  if (a.matches('summary') && a.parentElement?.dataset.sys) return `#${box.id} [data-sys="${cssStr(a.parentElement.dataset.sys)}"] > summary`;
  const k = ['id', 'toggle', 'only', 'act'].find((x) => a.dataset[x] != null);
  return k ? `#${box.id} [data-${k}="${cssStr(a.dataset[k])}"]` : null;
}
function restoreFocus(key) {
  const a = document.activeElement;
  if (!key || !root || (a && a !== document.body && a.isConnected)) return;
  root.querySelector(key)?.focus({ preventScroll: true });
}

function refresh(part) {
  if (!root) return;
  const focused = focusKey();
  if (!part || part === 'panel') { const p = root.querySelector('#panel'); p.innerHTML = panelHTML(); p.scrollTop = 0; imgFade(p); }
  if (!part || part === 'layers') root.querySelector('#layers').innerHTML = viewer ? layersHTML() : '';
  if (!part || part === 'list') root.querySelector('#struct-list').innerHTML = listHTML();
  root.querySelectorAll('#sp-seg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sp === st.sp)));
  root.querySelectorAll('#sex-seg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sex === st.sex)));
  document.title = `${st.sel && kb.get(st.sel) ? kb.get(st.sel).name + ' · ' : ''}3D 解剖 · 宠医图谱`;
  announce();
  restoreFocus(focused);
}
// Screen readers hear the name of what was selected, not the whole panel (which fills in as it loads).
let announced = null;
function announce() {
  const live = root?.querySelector('#atlas-live');
  if (!live || st.sel === announced) return;
  announced = st.sel;
  live.textContent = st.sel && kb.get(st.sel) ? `已选择：${kb.get(st.sel).name}` : '';
}

function writeURL() {
  const q = new URLSearchParams({ sp: st.sp, sex: st.sex });
  if (st.sel) q.set('s', st.sel);
  history.replaceState(history.state, '', `#/anatomy?${q}`);
}

function showPlate() {
  if (!noGL || !root) return;
  const id = [st.plate, st.sel && kb.get(st.sel)?.system].find((x) => x && kb.system(x)) || kb.systems[0]?.id;
  const sys = kb.system(id);
  if (!sys) return;
  root.querySelector('#atlas-loading').innerHTML = `<figure class="nogl"><img src="${plateSrc(st.sp, sys.id)}" alt="${SPN[st.sp]}${esc(sys.name)}系统示意图版" width="1200" height="720">
    <figcaption>当前浏览器不支持 WebGL，这里显示<b>${esc(sys.name)}</b>的静态图版。点左侧的结构或右侧的系统图版可以切换，结构知识照常查看。</figcaption></figure>`;
}

async function applyModel() {
  const myVisit = visit;
  fitModel();
  if (!viewer) { writeURL(); refresh(); showPlate(); return; }
  if (viewer.species !== st.sp || viewer.sex !== st.sex) {
    const ld = root.querySelector('#atlas-loading');
    ld.hidden = false; await nextFrame();
    if (!alive || myVisit !== visit) return;
    viewer.load(st.sp, st.sex);
    await viewer.warm();
    if (!alive || myVisit !== visit) return;
    if (!viewer.contextLost) ld.hidden = true;
  }
  if (st.sys) { viewer.setOnlySystem(st.sys); st.sys = null; }
  if (st.sel && viewer.has(st.sel)) {
    const sys = viewer.systemOf(st.sel);
    if (sys && !viewer.visible.has(sys)) viewer.setSystemVisible(sys, true);
    viewer.select(st.sel, { fly: true, silent: true });
  } else { st.sel = null; viewer.select(null, { silent: true }); }
  writeURL();
  refresh();
}

// ?s= names the selected structure; anything else (a disease id, a typo) is ignored.
const structureParam = (r) => { const id = r.params.get('s'); return id && kb.get(id)?.type === 'structure' ? id : null; };

export const title = (r) => { const s = kb.get(structureParam(r)); return (s ? s.name + ' · ' : '') + '3D 解剖'; };

export function render(el, r) {
  alive = true;
  const thisVisit = ++visit;
  root = el;
  noGL = false; st.plate = null; openGroups.clear();
  st.sp = r.params.get('sp') === 'cat' ? 'cat' : 'dog';
  st.sex = r.params.get('sex') === 'female' ? 'female' : 'male';
  st.sel = structureParam(r);
  fitModel(); // ?s=uterus without &sex: build the female model once, not the male one first
  st.sys = kb.system(r.params.get('sys')) ? r.params.get('sys') : null;
  st.q = '';
  announced = st.sel; // arriving on a structure is not news; the page title already names it
  el.innerHTML = `<div class="atlas">
    <aside class="atlas-side" aria-label="图层与结构">
      <div class="side-head"><div class="search-field">${icon('search')}<input type="search" id="st-q" placeholder="查找结构（中/英/拉丁名）"></div></div>
      <div class="side-scroll">
        <div class="side-label">系统图层<button id="all-on">恢复默认</button></div>
        <div id="layers"></div>
        <div class="side-label">结构列表</div>
        <div id="struct-list"></div>
      </div>
    </aside>
    <section class="atlas-stage plate" aria-label="3D 视图">
      <span class="ticks"></span>
      <div class="viewer-host" id="atlas-host"></div>
      <div class="stage-loading" id="atlas-loading">${LOADING}</div>
      <div class="stage-top">
        <div class="views glass" role="group" aria-label="视角">${VIEWS.map(([k, n]) => `<button data-view="${k}">${n}</button>`).join('')}</div>
        <div class="switches">
          <div class="seg" id="sp-seg" role="group" aria-label="物种"><button data-sp="dog">犬</button><button data-sp="cat">猫</button></div>
          <div class="seg" id="sex-seg" role="group" aria-label="性别"><button data-sex="male">公 ♂</button><button data-sex="female">母 ♀</button></div>
        </div>
      </div>
      <div class="legend-mini glass" aria-hidden="true"><span><i style="background:var(--artery)"></i>动脉</span><span><i style="background:var(--vein)"></i>静脉</span><span><i style="background:var(--portal)"></i>门静脉</span><span><i style="background:var(--nerve)"></i>神经</span></div>
      <div class="toolbar glass">
        <div class="tool"><label for="ex">拆解视图<span id="ex-v">0%</span></label><input type="range" id="ex" min="0" max="100" value="0"></div>
        <div class="tool"><label for="cut">剖切<select id="cut-mode" aria-label="剖切方向"><option value="none">关闭</option><option value="sagittal">矢状面</option><option value="transverse">横断面</option><option value="dorsal">背侧面</option></select></label><input type="range" id="cut" min="-100" max="100" value="0" disabled></div>
        <div class="tool"><label for="skin">皮肤轮廓<span id="skin-v">100%</span></label><input type="range" id="skin" min="0" max="100" value="100"></div>
        <div class="tool-sep"></div>
        <div class="tbtns">
          <button class="tbtn" id="focus" title="聚焦：选中时淡化其他结构" aria-label="聚焦" aria-pressed="${st.focus}">${icon('focus')}</button>
          <button class="tbtn" id="spin" title="自动旋转" aria-label="自动旋转" aria-pressed="false">${icon('rotate')}</button>
          <button class="tbtn" id="reset" title="重置视角与工具" aria-label="重置视角与工具">${icon('reset')}</button>
        </div>
      </div>
    </section>
    <aside class="atlas-panel" id="panel" tabindex="-1"></aside>
    <div class="sr-only" id="atlas-live" role="status"></div>
  </div>`;
  refresh();
  bindUI();
  start3D(el, thisVisit);
}

async function start3D(el, myVisit, { retried = false } = {}) {
  if (!webglOK()) { noGL = true; el.querySelector('.atlas').classList.add('no-webgl'); showPlate(); return; }
  const ld = el.querySelector('#atlas-loading');
  await nextFrame();
  let v;
  try { v = await getViewer(); } catch (e) {
    if (!alive || myVisit !== visit || !el.isConnected) return;
    console.error(e);
    if (isStaleChunk(e) && !recentReload()) { markReload(); location.reload(); return; }
    // The 3D code didn't download or WebGL failed to start: say so instead of spinning forever.
    ld.innerHTML = `<div class="stage-fail" role="alert">${icon('alert')}<span>无法加载 3D 模型</span><button class="btn sm" data-act="retry-3d">重试</button></div>`;
    if (retried) ld.querySelector('button').focus();
    return;
  }
  if (!alive || myVisit !== visit || !el.isConnected) return;
  viewer = v;
  viewer.mount(el.querySelector('#atlas-host'));
  viewer.setInteractive(true);
  viewer.controls.enableZoom = true;
  viewer.select(null, { silent: true });
  viewer.setDefaultSystems();
  viewer.load(st.sp, st.sex);
  // The toolbar works while the 3D code downloads; take over whatever the visitor set meanwhile.
  applyControls(el);
  viewer.setView('oblique', false);
  await viewer.warm();
  if (!alive || myVisit !== visit || !el.isConnected) return;
  ld.hidden = true;
  // Lost WebGL context: cover the dead canvas until the browser gives it back.
  const lost = () => { ld.innerHTML = RESTORING; ld.hidden = false; };
  off.push(viewer.on('contextlost', lost));
  off.push(viewer.on('contextrestored', () => { ld.hidden = true; ld.innerHTML = LOADING; }));
  if (viewer.contextLost) lost();
  off.push(viewer.on('select', (id) => {
    if (id === st.sel) return;
    st.sel = id; writeURL(); refresh('panel'); refresh('list');
    document.title = `${id ? kb.get(id)?.name + ' · ' : ''}3D 解剖 · 宠医图谱`;
  }));
  off.push(viewer.on('autorotate', (on) => root?.querySelector('#spin')?.setAttribute('aria-pressed', String(on))));
  await applyModel();
}

// 只看X: show one system. A selected structure from another system would stay solid over the
// dimmed layer, so the selection goes too.
function onlySystem(sys) {
  viewer.setOnlySystem(sys);
  if (st.sel && viewer.systemOf(st.sel) !== sys) {
    viewer.select(null, { silent: true });
    st.sel = null; writeURL(); refresh('panel'); refresh('list');
  }
  refresh('layers');
}

// Push the toolbar's current values to the viewer (which may still hold another visit's settings).
function applyControls(el) {
  const pct = (sel) => Number(el.querySelector(sel).value) / 100;
  const spin = el.querySelector('#spin');
  viewer.setExplode(pct('#ex'), { instant: true });
  viewer.setClip(el.querySelector('#cut-mode').value, pct('#cut'));
  viewer.setSkinOpacity(pct('#skin'));
  viewer.setFocusMode(st.focus);
  viewer.setAutoRotate(spin.getAttribute('aria-pressed') === 'true');
  spin.setAttribute('aria-pressed', String(viewer.controls.autoRotate));
}

function bindUI() {
  const el = root;
  // Pressing the species or sex already shown changes nothing (and must not re-fly the camera).
  el.querySelector('#sp-seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || b.dataset.sp === st.sp) return; st.sp = b.dataset.sp; if (st.sel && kb.get(st.sel)?.only && kb.get(st.sel).only !== st.sp) st.sel = null; applyModel(); });
  el.querySelector('#sex-seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || b.dataset.sex === st.sex) return; st.sex = b.dataset.sex; if (st.sel && kb.get(st.sel)?.sex && kb.get(st.sel).sex !== st.sex) st.sel = null; applyModel(); });
  el.querySelector('#st-q').addEventListener('input', (e) => { st.q = e.target.value; refresh('list'); });
  el.querySelector('#struct-list').addEventListener('click', (e) => {
    const sum = e.target.closest('summary'); // the visitor opens or closes a group (the click comes before the toggle)
    if (sum) { const d = sum.parentElement; if (d.open) openGroups.delete(d.dataset.sys); else openGroups.add(d.dataset.sys); return; }
    const b = e.target.closest('.struct-item'); if (!b) return;
    st.sel = b.dataset.id;
    st.plate = null; // without 3D the plate follows the chosen structure's system
    if (!viewer || !viewer.has(st.sel)) { applyModel(); return; } // no 3D, or it lives in the other species or sex
    if (viewer) {
      const sys = viewer.systemOf(st.sel);
      if (sys && !viewer.visible.has(sys)) { viewer.setSystemVisible(sys, true); refresh('layers'); }
      viewer.select(st.sel, { fly: true, silent: true });
    }
    writeURL(); refresh('panel'); refresh('list');
    if (narrow()) el.querySelector('.atlas-stage').scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
  });
  el.querySelector('#layers').addEventListener('click', (e) => {
    if (!viewer) return;
    const t = e.target.closest('[data-toggle]'), o = e.target.closest('[data-only]');
    if (t) { viewer.setSystemVisible(t.dataset.toggle, !viewer.visible.has(t.dataset.toggle)); refresh('layers'); }
    else if (o) onlySystem(o.dataset.only);
  });
  el.querySelector('#atlas-loading').addEventListener('click', (e) => {
    if (!e.target.closest('[data-act="retry-3d"]') || viewer) return;
    const ld = e.currentTarget;
    ld.innerHTML = LOADING;
    start3D(el, visit, { retried: true });
  });
  el.querySelector('#all-on').addEventListener('click', () => { if (!viewer) return; viewer.setDefaultSystems(); refresh('layers'); });
  el.querySelector('.views').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b && viewer) viewer.setView(b.dataset.view); });
  const ex = el.querySelector('#ex');
  ex.addEventListener('input', () => { el.querySelector('#ex-v').textContent = ex.value + '%'; viewer?.setExplode(ex.value / 100); });
  const cutMode = el.querySelector('#cut-mode'), cut = el.querySelector('#cut');
  const applyCut = () => { cut.disabled = cutMode.value === 'none'; viewer?.setClip(cutMode.value, cut.value / 100); };
  cutMode.addEventListener('change', applyCut); cut.addEventListener('input', applyCut);
  const skin = el.querySelector('#skin');
  skin.addEventListener('input', () => { el.querySelector('#skin-v').textContent = skin.value + '%'; viewer?.setSkinOpacity(skin.value / 100); });
  el.querySelector('#focus').addEventListener('click', (e) => { st.focus = !st.focus; e.currentTarget.setAttribute('aria-pressed', String(st.focus)); viewer?.setFocusMode(st.focus); });
  el.querySelector('#spin').addEventListener('click', (e) => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', String(on)); viewer?.setAutoRotate(on); });
  el.querySelector('#reset').addEventListener('click', () => {
    ex.value = 0; el.querySelector('#ex-v').textContent = '0%'; cutMode.value = 'none'; cut.value = 0; cut.disabled = true; skin.value = 100; el.querySelector('#skin-v').textContent = '100%';
    el.querySelector('#spin').setAttribute('aria-pressed', 'false'); // setAutoRotate only reports changes
    if (!viewer) return;
    viewer.setExplode(0); viewer.setClip('none'); viewer.setSkinOpacity(1); viewer.setDefaultSystems(); viewer.setAutoRotate(false); viewer.select(null, { silent: true }); viewer.setView('oblique');
    st.sel = null; writeURL(); refresh();
  });
  el.querySelector('#panel').addEventListener('click', (e) => {
    const only = e.target.closest('[data-only]');
    if (only && !viewer) { st.plate = only.dataset.only; showPlate(); if (narrow()) root.querySelector('.atlas-stage').scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' }); return; }
    if (only && viewer) { onlySystem(only.dataset.only); viewer.setView('left'); return; }
    const b = e.target.closest('[data-act]'); if (!b || !st.sel) return;
    if (b.dataset.act === 'retry') { details.delete(st.sel); refresh('panel'); return; }
    if (b.dataset.act === 'clear') {
      // Works without WebGL too. The button disappears with the selection; keyboard focus stays in the
      // panel (now the intro), so Tab continues to the system plates instead of starting over.
      const panel = root.querySelector('#panel'), hadFocus = panel.contains(document.activeElement);
      viewer?.select(null, { silent: true });
      st.sel = null; writeURL(); refresh('panel'); refresh('list');
      if (hadFocus) panel.focus({ preventScroll: true });
      return;
    }
    if (!viewer) return;
    if (b.dataset.act === 'fly') viewer.focusOn(st.sel);
    if (b.dataset.act === 'isolate') { onlySystem(viewer.systemOf(st.sel)); viewer.focusOn(st.sel); }
  });
}

export function update(r) {
  st.sel = structureParam(r);
  st.plate = null;
  st.sp = r.params.get('sp') === 'cat' ? 'cat' : 'dog';
  st.sex = r.params.get('sex') === 'female' ? 'female' : 'male';
  st.sys = kb.system(r.params.get('sys')) ? r.params.get('sys') : null;
  applyModel();
}

export function destroy() {
  alive = false;
  off.forEach((f) => f()); off = [];
  // Instant: the loop stops with unmount, so an eased explode would only play out on the next visit.
  if (viewer) { viewer.select(null, { silent: true }); viewer.setExplode(0, { instant: true }); viewer.setClip('none'); viewer.setAutoRotate(false); viewer.unmount(); viewer = null; }
  root = null;
}
