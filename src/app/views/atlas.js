// 3D (the tab's single page, /anatomy?sp=&sex=&s=&sys=): the model on a dark stage below the status
// bar; species and sex on top, 图层 (systems and the structure list) and 工具 (views, explode, cut,
// skin, focus, spin, reset) at the top right; a drawer below shows the selection at three heights and
// covers the Dock at the tallest. The address rules are the website's (src/kb/atlas.js); without
// WebGL the stage shows the system's static plate.
import { icon, esc, sysChip, reviewBadge, diseaseChip, sourceList, richText } from '../../util.js';
import { kb, api } from '../../kb.js';
import { plateSrc } from '../../images.js';
import { getViewer, webglOK, nextFrame } from '../../viewerHost.js';
import { reloadForNewVersion } from '../../render.js';
import { atlasState, structureMatches } from '../../kb/atlas.js';
import { normalize } from '../../kb/normalize.js';
import { SPECIES_LABEL as SPN, SEX_LABEL as SEXN } from '../../kb/labels.js';
import { PAGES } from '../../pages.js';
import { replaceURL } from '../../nav.js';
import { dentalChart } from '../../views/anatomy.js';
import { openSheet } from '../sheet.js';
import { lensSegHTML, lensSelect } from '../lens.js';
import { PAGE, velocity } from '../motion.js';

// ───────── the drawer ─────────
// collapsed: 96 pt above the Dock; half: 45 % of the screen above the Dock; full: the whole screen.
export const DRAWER = { collapsed: 96, half: 0.45, step: 60 };
const DOCK = 60 + 8; // the Dock and its gap (base.css --dock-h, --dock-gap)
const STATES = ['collapsed', 'half', 'full'];
export function drawerHeight(state, screenH, safeBottom) {
  if (state === 'full') return screenH;
  const dock = DOCK + safeBottom;
  return state === 'half' ? Math.round(screenH * DRAWER.half) + dock : DRAWER.collapsed + dock;
}
// One step per drag: up (dy < 0) past 60 pt opens it further, down past 60 pt closes it further.
export function nextDrawerState(state, dy) {
  const i = STATES.indexOf(state);
  if (dy < -DRAWER.step) return STATES[Math.min(i + 1, STATES.length - 1)];
  if (dy > DRAWER.step) return STATES[Math.max(i - 1, 0)];
  return state;
}
// How far up (px) the camera's picture moves so the model sits in the middle of the stage the drawer
// leaves open, the drawer's top being at y: half the part it covers (its rounded top, 22 pt, counts
// as open). Past the half height the stage is covered anyway, so it stays where half put it.
export function viewShift(y, screenH, safeBottom) {
  const half = screenH - drawerHeight('half', screenH, safeBottom);
  return Math.max(0, screenH - Math.max(y, half) - 22) / 2;
}
// Moves the picture up by px without touching the canvas: the camera's projection is offset, so taps,
// the label and the orbit centre move with it. (setViewOffset also sets the aspect, hence the real size.)
export function aimView(viewer, px) {
  const c = viewer?.renderer?.domElement, w = c?.clientWidth, h = c?.clientHeight;
  if (!w || !h) return;
  viewer.camera.setViewOffset(w, h, 0, px, w, h);
  viewer.invalidate();
}

// ───────── state ─────────
// visit: each render gets a number; async work from an earlier one (a frame, the 3D code) stops.
let viewer = null, root = null, off = [], alive = false, visit = 0, noGL = false, sheet = null;
const st = { sp: 'dog', sex: 'male', sel: null, sys: null, q: '', plate: null };
const TOOLS0 = { view: 'oblique', ex: 0, cut: 'none', cutV: 0, skin: 100, focus: true, spin: false };
const tools = { ...TOOLS0 };
let spSeg = null, sexSeg = null; // the stage's 犬/猫 and 公/母 controls (lens.js)
let drawer = 'collapsed';
const details = new Map();

const LOADING = '<div><span class="spinner"></span>正在生成 3D 模型…</div>';
const RESTORING = '<div role="status"><span class="spinner"></span>3D 视图中断了，正在恢复…</div>';
const VIEWS = [['left', '左侧'], ['right', '右侧'], ['dorsal', '背侧'], ['ventral', '腹侧'], ['cranial', '头侧'], ['oblique', '斜视']];
const CUTS = [['none', '关闭'], ['sagittal', '矢状面'], ['transverse', '横断面'], ['dorsal', '背侧面']];

const app = () => root?.closest('.app');
// The address bar belongs to the page on screen: another tab or 病例助手 may be showing.
const onScreen = () => !!root && !root.closest('.tab-layer')?.hidden && !app()?.classList.contains('has-overlay');
const fitModel = () => { const s = st.sel && kb.get(st.sel); if (s?.only) st.sp = s.only; if (s?.sex) st.sex = s.sex; };
const safeBottom = () => {
  const p = document.createElement('div');
  p.style.cssText = 'position:fixed;visibility:hidden;padding-bottom:var(--safe-b)';
  document.body.append(p);
  const v = parseFloat(getComputedStyle(p).paddingBottom) || 0;
  p.remove();
  return v;
};

export const title = (r) => { const s = kb.get(atlasState(r.params, kb).sel); return s ? PAGES['/anatomy'].entry.title(s.name) : PAGES['/anatomy'].title; };

function writeURL() {
  if (!onScreen()) return;
  const q = new URLSearchParams({ sp: st.sp, sex: st.sex });
  if (st.sel) q.set('s', st.sel);
  replaceURL(`/anatomy?${q}`);
}

// ───────── drawer content ─────────
async function loadDetail(id) {
  try { details.set(id, await api.entry(id)); } catch { details.set(id, { error: true }); }
  if (st.sel === id) drawDrawer();
}

function emptyHTML() {
  const present = new Set(viewer ? viewer.ids().map((id) => viewer.systemOf(id)) : kb.systems.map((x) => x.id));
  return {
    head: `<b>点模型上的结构</b><span class="sub">${SPN[st.sp]} · ${SEXN[st.sex]} · 拖动旋转，双指缩放</span>`,
    body: `<div class="p-sec"><h4>按系统浏览</h4><div class="mini-plates">${kb.systems.filter((x) => present.has(x.id)).map((x) => `<button class="mini-plate" data-only="${x.id}"><img src="${plateSrc(st.sp, x.id)}" alt="" loading="lazy" decoding="async" width="1200" height="720"><span>${esc(x.name)}</span></button>`).join('')}</div></div>
      <div class="p-sec"><h4>颜色约定</h4><div class="color-key">
        <span><i style="background:var(--artery)"></i>动脉</span><span><i style="background:var(--vein)"></i>静脉</span>
        <span><i style="background:var(--pulm-a)"></i>肺动脉</span><span><i style="background:var(--pulm-v)"></i>肺静脉</span>
        <span><i style="background:var(--portal)"></i>门静脉</span><span><i style="background:var(--nerve)"></i>神经</span>
        <span><i style="background:var(--lymph-duct)"></i>淋巴管</span><span><i style="background:var(--lymph)"></i>淋巴结</span></div></div>
      <div class="callout">${icon('info')}<span>这是按犬猫解剖学资料程序化生成的<b>示意模型</b>：结构的相对位置、走行和数量经过核对，器官形状做了简化，不能替代真实标本或影像。</span></div>`,
  };
}

function selectedHTML() {
  const idx = kb.get(st.sel), d = details.get(st.sel), sys = kb.system(idx.system);
  const head = `<span class="drawer-chips">${sysChip(idx.system)}${d?.entry ? reviewBadge(d.entry.review, d.entry) : ''}</span><b>${esc(idx.name)}</b><span class="latin">${esc(idx.latin ?? '')}${idx.en ? ` · ${esc(idx.en)}` : ''}</span>`;
  if (!d) { loadDetail(st.sel); return { head, body: '<div class="panel-skel" aria-busy="true"><i></i><i></i><i></i></div>' }; }
  if (d.error) return { head, body: `<div class="callout">${icon('alert')}<span>这个结构的说明暂时无法加载。<button class="linkish" data-act="retry">重试</button></span></div>` };
  const s = d.entry, rt = (t) => richText(t, d.sources, st.sp);
  return {
    head,
    body: `<div class="panel-actions"><button class="btn sm" data-act="fly">${icon('target')}定位</button><button class="btn sm" data-act="isolate">${icon('isolate')}只看${esc(sys?.name ?? '')}</button><button class="btn sm" data-act="clear">${icon('close')}取消选择</button></div>
      <div class="p-sec"><h4>概述</h4><p>${rt(s.summary)}</p></div>
      ${st.sel === 'teeth' ? `<div class="p-sec"><h4>${SPN[st.sp]}恒齿 · Triadan 编号</h4>${dentalChart(st.sp)}</div>` : ''}
      <div class="p-sec"><h4>犬猫差异</h4><div class="sp-pair"><div class="sp-card"><b>犬</b>${rt(s.dog)}</div><div class="sp-card cat"><b>猫</b>${rt(s.cat)}</div></div></div>
      <div class="p-sec"><h4>临床要点</h4><ul>${(s.clinical ?? []).map((c) => `<li>${rt(c)}</li>`).join('')}</ul></div>
      ${s.diseases?.length ? `<div class="p-sec"><h4>相关疾病</h4><div class="chip-row">${s.diseases.map(diseaseChip).join('')}</div></div>` : ''}
      <div class="p-sec"><h4>资料来源</h4>${sourceList(d.sources ?? [])}</div>
      ${s.updated ? `<p class="sub">最后更新 ${esc(s.updated)}</p>` : ''}`,
  };
}

function drawDrawer() {
  if (!root) return;
  const { head, body } = st.sel && kb.get(st.sel) ? selectedHTML() : emptyHTML();
  root.querySelector('.drawer-title').innerHTML = head;
  const b = root.querySelector('.drawer-body');
  b.innerHTML = body; b.scrollTop = 0;
  // Its pictures (the eight system plates) are fetched and decoded now, off the main thread, so the
  // drawer's first opening has nothing left to decode and doesn't drop a frame.
  b.querySelectorAll('img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; img.decode?.().catch(() => {}); });
  const live = root.querySelector('[data-live]');
  if (live) live.textContent = st.sel ? `已选择：${kb.get(st.sel)?.name ?? ''}` : '';
}

// The drawer is as tall as the screen and slides (transform) so that drawerHeight() of it shows; its
// body ends where the screen does. It is glass, and the stage runs to the bottom of the screen behind
// it. The canvas never changes size as the drawer moves (a new size reallocates the GPU buffer and the
// model jumps): the camera's picture moves up instead (viewShift), with the finger while the drawer is
// dragged, and frame by frame with the drawer's own slide after that. The drawer's position is read
// from its style each frame, so the two stay together whatever the curve, even when a slide is cut short.
let aim = 0;
const screenH = () => root?.closest('.page')?.clientHeight || innerHeight;
const drawerY = (el, at) => {
  const m = getComputedStyle(el).transform;
  try { return m && m !== 'none' ? new DOMMatrixReadOnly(m).m42 : at; } catch { return at; }
};
function cover(y, h, sb) {
  const px = viewShift(y, h, sb);
  root?.style.setProperty('--stage-cover', `${px * 2}px`);
  aimView(viewer, px);
}
function follow() {
  cancelAnimationFrame(aim);
  const el = root?.querySelector('.drawer');
  if (!el) return;
  const h = screenH(), sb = safeBottom(), at = h - drawerHeight(drawer, h, sb), until = performance.now() + PAGE.ms + 80;
  const step = () => {
    if (!root) return;
    cover(drawerY(el, at), h, sb);
    if (performance.now() < until) aim = requestAnimationFrame(step);
  };
  step();
}
function layout() {
  if (!root) return;
  const h = screenH(), sb = safeBottom(), el = root.querySelector('.drawer');
  const off = h - drawerHeight(drawer, h, sb);
  el.style.setProperty('--drawer-y', `${off}px`);
  el.style.setProperty('--drawer-off', `${off}px`);
  el.dataset.state = drawer;
  app()?.classList.toggle('atlas-full', drawer === 'full' && onScreen());
  follow();
}
function setDrawer(state) { drawer = state; layout(); }

function drawSegs() { spSeg?.set(st.sp); sexSeg?.set(st.sex); }
function drawAll() { drawSegs(); drawDrawer(); redrawSheet(); }

// ───────── sheets: layers and structures; tools ─────────
function systemsHTML() {
  const ids = modelIds(), sysOf = (id) => (viewer ? viewer.systemOf(id) : kb.get(id)?.system);
  return kb.systems.map((sy) => [sy, ids.filter((id) => sysOf(id) === sy.id).length]).filter(([, n]) => n).map(([sy, n]) => {
    const on = !viewer || viewer.visible.has(sy.id);
    return `<div class="row layer${on ? '' : ' off'}"><span class="dot" style="background:${esc(sy.color)}"></span><button class="row-main" data-only="${sy.id}"><b>${esc(sy.name)}</b><span class="sub">${n} 个结构 · 点这里只看这一系统</span></button>${viewer ? `<button class="eye" data-toggle="${sy.id}" aria-pressed="${on}" aria-label="显示${esc(sy.name)}">${icon(on ? 'eye' : 'eyeOff')}</button>` : ''}</div>`;
  }).join('');
}
const modelIds = () => (viewer ? viewer.ids() : kb.all('structure').filter((e) => (!e.only || e.only === st.sp) && (!e.sex || e.sex === st.sex)).map((e) => e.id));

function structuresHTML() {
  const ids = modelIds(), sysOf = (id) => (viewer ? viewer.systemOf(id) : kb.get(id)?.system), q = normalize(st.q);
  const item = (id, note = '') => `<button class="row${id === st.sel ? ' on' : ''}" data-id="${id}"><span class="row-main"><b>${esc(kb.get(id).name)}</b>${note ? `<span class="sub">${note}</span>` : ''}</span>${id === st.sel ? icon('check') : ''}</button>`;
  const groups = kb.systems.map((sy) => {
    const items = ids.filter((id) => kb.get(id) && sysOf(id) === sy.id && (!q || structureMatches(kb.get(id), st.q)));
    if (!items.length) return '';
    const open = q || (st.sel && items.includes(st.sel));
    return `<details class="fold"${open ? ' open' : ''}><summary><span class="dot" style="background:${esc(sy.color)}"></span>${esc(sy.name)}<span class="ct">${items.length}</span>${icon('chevron')}</summary><div class="list">${items.map((id) => item(id)).join('')}</div></details>`;
  }).join('');
  if (groups) return `<div class="folds">${groups}</div>`;
  // Not in this model (子宫 on a male, 锁骨 on a dog): offer it anyway; picking it switches the model.
  const elsewhere = q ? kb.all('structure').filter((s) => !ids.includes(s.id) && structureMatches(s, st.q)) : [];
  const where = (s) => `在${s.only ? SPN[s.only] : ''}${s.sex ? SEXN[s.sex] : ''}模型中`;
  return elsewhere.length
    ? `<p class="sub sheet-note">当前模型里没有，下面的结构在其他模型中：</p><div class="list">${elsewhere.map((s) => item(s.id, where(s))).join('')}</div>`
    : `<p class="sub sheet-note">没有匹配“${esc(st.q)}”的结构</p>`;
}

const pct = (input) => `${((input.value - input.min) / (input.max - input.min)) * 100}%`;
const range = (k, min, label) => `<input type="range" class="glass-range" min="${min}" max="100" value="${tools[k]}" data-tool="${k}" aria-label="${label}" style="--p:${((tools[k] - min) / (100 - min)) * 100}%"${k === 'cutV' && tools.cut === 'none' ? ' disabled' : ''}>`;
function toolsHTML() {
  return `<div class="tool"><span>视角</span>${lensSegHTML({ label: '视角', options: VIEWS, value: tools.view, cls: 'views' })}</div>
    <div class="tool"><span>拆解视图<b data-out="ex">${tools.ex}%</b></span>${range('ex', 0, '拆解视图')}</div>
    <div class="tool"><span>剖切</span>${lensSegHTML({ label: '剖切方向', options: CUTS, value: tools.cut })}${range('cutV', -100, '剖切位置')}</div>
    <div class="tool"><span>皮肤轮廓<b data-out="skin">${tools.skin}%</b></span>${range('skin', 0, '皮肤轮廓')}</div>
    <div class="tool-toggles"><button class="btn sm" data-tog="focus" aria-pressed="${tools.focus}">${icon('focus')}聚焦选中</button><button class="btn sm" data-tog="spin" aria-pressed="${tools.spin}">${icon('rotate')}自动旋转</button><button class="btn sm" data-act="reset">${icon('reset')}全部重置</button></div>`;
}
// The tools sheet is updated in place, never redrawn, so its lenses slide from choice to choice.
function syncTools() {
  const el = sheet?.el;
  if (sheet?.kind !== 'tools' || !el) return;
  sheet.view.set(tools.view); sheet.cut.set(tools.cut);
  for (const k of ['ex', 'cutV', 'skin']) {
    const input = el.querySelector(`[data-tool="${k}"]`);
    input.value = tools[k]; input.style.setProperty('--p', pct(input));
    const out = el.querySelector(`[data-out="${k}"]`); if (out) out.textContent = `${tools[k]}%`;
  }
  el.querySelector('[data-tool="cutV"]').disabled = tools.cut === 'none';
  el.querySelectorAll('[data-tog]').forEach((b) => b.setAttribute('aria-pressed', String(tools[b.dataset.tog])));
}

function redrawSheet() {
  if (!sheet) return;
  if (sheet.kind === 'layers') {
    sheet.el.querySelector('[data-systems]').innerHTML = systemsHTML();
    sheet.el.querySelector('[data-structs]').innerHTML = structuresHTML();
  } else syncTools();
}

function openLayers() {
  const s = openSheet({
    title: '图层与结构',
    html: `<div class="sheet-row"><h3 class="label">系统</h3>${viewer ? '<button class="linkish" data-act="defaults">恢复默认</button>' : ''}</div><div class="list" data-systems></div>
      <h3 class="label sheet-label">结构</h3><label class="search-box">${icon('search')}<input type="search" placeholder="中文、英文或拉丁名" value="${esc(st.q)}" autocomplete="off" aria-label="查找结构"></label><div data-structs></div>`,
    onClose: () => { sheet = null; },
  });
  sheet = { kind: 'layers', ...s };
  redrawSheet();
  s.el.querySelector('input').addEventListener('input', (e) => { st.q = e.target.value; s.el.querySelector('[data-structs]').innerHTML = structuresHTML(); });
  s.el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-toggle]'), o = e.target.closest('[data-only]'), item = e.target.closest('[data-id]');
    if (e.target.closest('[data-act="defaults"]')) { viewer.setDefaultSystems(); redrawSheet(); return; }
    if (t && viewer) { viewer.setSystemVisible(t.dataset.toggle, !viewer.visible.has(t.dataset.toggle)); redrawSheet(); return; }
    if (o) { onlySystem(o.dataset.only); s.close(); return; }
    if (item) { s.close(); pick(item.dataset.id); }
  });
}

function openTools() {
  const s = openSheet({ title: '工具', html: toolsHTML(), dim: false, onClose: () => { sheet = null; } });
  const [viewEl, cutEl] = s.el.querySelectorAll('.lseg');
  sheet = {
    kind: 'tools', ...s,
    view: lensSelect(viewEl, { onPick: (v) => { tools.view = v; viewer?.setView(v); } }),
    cut: lensSelect(cutEl, { onPick: (v) => { tools.cut = v; viewer?.setClip(tools.cut, tools.cutV / 100); syncTools(); } }),
  };
  s.el.addEventListener('input', (e) => {
    const k = e.target.dataset.tool; if (!k) return;
    tools[k] = Number(e.target.value);
    e.target.style.setProperty('--p', pct(e.target));
    const out = s.el.querySelector(`[data-out="${k}"]`); if (out) out.textContent = `${tools[k]}%`;
    if (k === 'ex') viewer?.setExplode(tools.ex / 100);
    if (k === 'skin') viewer?.setSkinOpacity(tools.skin / 100);
    if (k === 'cutV') viewer?.setClip(tools.cut, tools.cutV / 100);
  });
  s.el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tog]');
    if (t) { tools[t.dataset.tog] = !tools[t.dataset.tog]; if (t.dataset.tog === 'focus') viewer?.setFocusMode(tools.focus); else viewer?.setAutoRotate(tools.spin); syncTools(); }
    else if (e.target.closest('[data-act="reset"]')) reset();
  });
}

// ───────── acting on the model ─────────
function applyTools() {
  if (!viewer) return;
  viewer.setExplode(tools.ex / 100, { instant: true });
  viewer.setClip(tools.cut, tools.cutV / 100);
  viewer.setSkinOpacity(tools.skin / 100);
  viewer.setFocusMode(tools.focus);
  viewer.setAutoRotate(tools.spin);
}

function reset() {
  Object.assign(tools, TOOLS0);
  if (viewer) { applyTools(); viewer.setDefaultSystems(); viewer.select(null, { silent: true }); viewer.setView('oblique'); }
  st.sel = null; writeURL(); setDrawer('collapsed'); drawAll();
}

// A structure from the list: select and fly to it (switching model when it lives in another one).
function pick(id) {
  st.sel = id; st.plate = null;
  if (drawer === 'collapsed') setDrawer('half');
  if (!viewer || !viewer.has(id)) { applyModel(); return; }
  const sys = viewer.systemOf(id);
  if (sys && !viewer.visible.has(sys)) viewer.setSystemVisible(sys, true);
  viewer.select(id, { fly: true, silent: true });
  writeURL(); drawAll();
}

// 只看X: one system. A selection from another system would stay solid over it, so it goes too.
function onlySystem(sys) {
  if (!viewer) { st.plate = sys; showPlate(); return; }
  viewer.setOnlySystem(sys);
  viewer.setView('left');
  if (st.sel && viewer.systemOf(st.sel) !== sys) { viewer.select(null, { silent: true }); st.sel = null; writeURL(); setDrawer('collapsed'); }
  drawAll();
}

function showPlate() {
  if (!noGL || !root) return;
  const id = [st.plate, st.sel && kb.get(st.sel)?.system].find((x) => x && kb.system(x)) || kb.systems[0]?.id, sys = kb.system(id);
  if (!sys) return;
  root.querySelector('.stage-loading').innerHTML = `<figure class="nogl"><img src="${plateSrc(st.sp, sys.id)}" alt="${SPN[st.sp]}${esc(sys.name)}系统示意图版" width="1200" height="720"><figcaption>这台设备不支持 WebGL，这里显示<b>${esc(sys.name)}</b>的静态图版；在“图层”里选结构或系统可以切换。</figcaption></figure>`;
}

async function applyModel() {
  const myVisit = visit;
  fitModel();
  if (!viewer) { writeURL(); drawAll(); showPlate(); return; }
  if (viewer.species !== st.sp || viewer.sex !== st.sex) {
    const ld = root.querySelector('.stage-loading');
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
  if (!st.sel && drawer !== 'collapsed') setDrawer('collapsed');
  writeURL(); drawAll();
}

async function start3D(el, myVisit) {
  if (!webglOK()) { noGL = true; el.querySelector('.atlas').classList.add('no-webgl'); showPlate(); return; }
  const ld = el.querySelector('.stage-loading');
  await nextFrame();
  let v;
  try { v = await getViewer(); } catch (e) {
    if (!alive || myVisit !== visit || !el.isConnected) return;
    console.error(e);
    if (reloadForNewVersion(e)) return;
    ld.innerHTML = `<div class="stage-fail" role="alert">${icon('alert')}<span>无法加载 3D 模型</span><button class="btn sm" data-act="retry-3d">重试</button></div>`;
    return;
  }
  if (!alive || myVisit !== visit || !el.isConnected) return;
  viewer = v;
  if (onScreen()) viewer.mount(el.querySelector('.viewer-host'));
  follow();
  viewer.setInteractive(true);
  viewer.controls.enableZoom = true;
  viewer.select(null, { silent: true });
  viewer.setDefaultSystems();
  viewer.load(st.sp, st.sex);
  applyTools();
  viewer.setView('oblique', false);
  await viewer.warm();
  if (!alive || myVisit !== visit || !el.isConnected) return;
  ld.hidden = true;
  const lost = () => { ld.innerHTML = RESTORING; ld.hidden = false; };
  off.push(viewer.on('contextlost', lost));
  off.push(viewer.on('contextrestored', () => { ld.hidden = true; ld.innerHTML = LOADING; }));
  if (viewer.contextLost) lost();
  off.push(viewer.on('select', (id) => {
    if (id === st.sel) return;
    st.sel = id;
    setDrawer(id ? (drawer === 'collapsed' ? 'half' : drawer) : 'collapsed');
    writeURL(); drawAll();
  }));
  off.push(viewer.on('autorotate', (on) => { tools.spin = on; if (sheet?.kind === 'tools') redrawSheet(); }));
  await applyModel();
}

// ───────── the page ─────────
function bind(el) {
  // 犬/猫 and 公/母: the choice shows at once (the lens), the model follows when it is built.
  spSeg = lensSelect(el.querySelector('.stage-top .lseg.sp'), { onPick: (v) => { st.sp = v; if (kb.get(st.sel)?.only && kb.get(st.sel).only !== st.sp) st.sel = null; applyModel(); } });
  sexSeg = lensSelect(el.querySelector('.stage-top .lseg.sex'), { onPick: (v) => { st.sex = v; if (kb.get(st.sel)?.sex && kb.get(st.sel).sex !== st.sex) st.sel = null; applyModel(); } });
  el.querySelector('.stage-top').addEventListener('click', (e) => {
    if (e.target.closest('[data-act="layers"]')) openLayers();
    if (e.target.closest('[data-act="tools"]')) openTools();
  });
  el.querySelector('.stage-loading').addEventListener('click', (e) => {
    if (!e.target.closest('[data-act="retry-3d"]') || viewer) return;
    e.currentTarget.innerHTML = LOADING;
    start3D(el, visit);
  });
  el.querySelector('.drawer-body').addEventListener('click', (e) => {
    const only = e.target.closest('[data-only]'), b = e.target.closest('[data-act]');
    if (only) { onlySystem(only.dataset.only); setDrawer('collapsed'); return; }
    if (!b || !st.sel) return;
    if (b.dataset.act === 'retry') { details.delete(st.sel); drawDrawer(); }
    if (b.dataset.act === 'clear') { viewer?.select(null, { silent: true }); st.sel = null; writeURL(); setDrawer('collapsed'); drawAll(); }
    if (b.dataset.act === 'fly') { viewer?.focusOn(st.sel); setDrawer('collapsed'); }
    if (b.dataset.act === 'isolate' && viewer) { const id = st.sel; onlySystem(viewer.systemOf(id)); viewer.focusOn(id); }
  });
  // The drawer's handle: drag it between the three heights (it follows the finger by transform; a
  // flick counts as a step), or tap it to open it further.
  const head = el.querySelector('.drawer-head'), box = el.querySelector('.drawer');
  let drag = null, frame = 0;
  const paint = () => {
    frame = 0;
    if (!drag?.moved) return;
    box.style.transform = `translate3d(0,${drag.y}px,0)`;
    cover(drag.y, drag.h, drag.sb);
  };
  head.addEventListener('pointerdown', (e) => {
    const h = screenH(), sb = safeBottom();
    cancelAnimationFrame(aim); // the finger has the drawer now
    drag = { h, sb, y0: e.clientY, from: h - drawerHeight(drawer, h, sb), max: h - drawerHeight('collapsed', h, sb), y: 0, dy: 0, moved: false, samples: [{ x: e.clientY, t: e.timeStamp }] };
    drag.y = drag.from;
    try { head.setPointerCapture(e.pointerId); } catch { /* not a live pointer */ }
  });
  head.addEventListener('pointermove', (e) => {
    if (!drag) return;
    drag.dy = e.clientY - drag.y0;
    drag.samples.push({ x: e.clientY, t: e.timeStamp });
    if (drag.samples.length > 8) drag.samples.shift();
    if (!drag.moved && Math.abs(drag.dy) > 6) { drag.moved = true; box.classList.add('dragging'); }
    drag.y = Math.min(drag.max, Math.max(0, drag.from + drag.dy));
    if (drag.moved && !frame) frame = requestAnimationFrame(paint);
  });
  const end = () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (frame) { cancelAnimationFrame(frame); frame = 0; }
    box.classList.remove('dragging'); box.style.transform = '';
    if (!d.moved) { setDrawer(drawer === 'collapsed' ? 'half' : drawer === 'half' ? 'full' : 'half'); return; }
    const v = velocity(d.samples), flick = Math.abs(v) > 0.5 && Math.abs(d.dy) > 10;
    setDrawer(nextDrawerState(drawer, flick ? Math.sign(d.dy) * (DRAWER.step + 1) : d.dy));
  };
  head.addEventListener('pointerup', end);
  head.addEventListener('pointercancel', end);
}

export function render(el, r) {
  alive = true;
  const thisVisit = ++visit;
  root = el; noGL = false; st.plate = null; st.q = '';
  Object.assign(st, atlasState(r.params, kb)); // ?s=uterus: build the female model once, not the male one first
  drawer = st.sel ? 'half' : 'collapsed';
  el.closest('.page')?.classList.add('atlas-page');
  el.innerHTML = `<div class="atlas">
    <section class="stage" aria-label="3D 视图"><div class="viewer-host"></div><div class="stage-loading">${LOADING}</div></section>
    <div class="stage-top">
      ${lensSegHTML({ label: '物种', options: [['dog', '犬'], ['cat', '猫']], value: st.sp, cls: 'sp' })}
      ${lensSegHTML({ label: '性别', options: [['male', '公 ♂'], ['female', '母 ♀']], value: st.sex, cls: 'sex' })}
      <span class="stage-gap"></span>
      <div class="stage-btns"><button class="round stage-btn" data-act="layers" aria-label="图层与结构">${icon('layers', 'ic-layers')}</button><button class="round stage-btn" data-act="tools" aria-label="工具">${icon('sliders')}</button></div>
    </div>
    <section class="drawer" aria-label="结构说明"><div class="drawer-head"><span class="drawer-grab" aria-hidden="true"></span><div class="drawer-title"></div></div><div class="drawer-body prose"></div></section>
    <div class="sr-only" role="status" data-live></div>
  </div>`;
  bind(el);
  drawSegs(); drawDrawer(); layout();
  start3D(el, thisVisit);
}

// Opened from elsewhere with another address (a disease's “在 3D 中查看”).
export function update(r) {
  Object.assign(st, atlasState(r.params, kb));
  st.plate = null;
  if (st.sel && drawer === 'collapsed') setDrawer('half');
  applyModel();
}

// Off screen (another tab, 病例助手): stop drawing frames and give the Dock back.
export function hide() {
  sheet?.close();
  if (viewer?.container) viewer.unmount();
  app()?.classList.remove('atlas-full');
}
export function show() {
  if (viewer && root && alive && !viewer.container) viewer.mount(root.querySelector('.viewer-host'));
  layout();
}

export function destroy() {
  alive = false;
  cancelAnimationFrame(aim);
  viewer?.camera.clearViewOffset();
  sheet?.close();
  off.forEach((f) => f()); off = [];
  if (viewer) { viewer.select(null, { silent: true }); viewer.setExplode(0, { instant: true }); viewer.setClip('none'); viewer.setAutoRotate(false); viewer.unmount(); viewer = null; }
  app()?.classList.remove('atlas-full');
  spSeg = sexSeg = null;
  root = null;
}
