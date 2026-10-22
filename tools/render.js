// Dev-only: renders all site imagery from the 3D models and saves it under public/ via the vite dev server.
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import { AnatomyViewer, VIEWS } from '../src/three/viewer.js';
import { PLATE_SEX, figureOf } from '../src/images.js';

// Names, systems and disease figures come from the knowledge-base API — run `npm run dev` (Vite + local D1).
const [index, diseases] = await Promise.all([fetch('/api/index').then((r) => r.json()), fetch('/api/list/disease').then((r) => r.json())]);
const NAMES = new Map(index.entries.map((e) => [e.id, e.name]));
const SYSTEMS = index.systems;
const DX_FIGURES = diseases.items.map((d) => ({ id: d.id, ...figureOf(d) }));

const stage = document.getElementById('stage');
const logEl = document.getElementById('log');
const log = (m) => { logEl.textContent += '\n' + m; logEl.scrollTop = 1e9; };
const v = new AnatomyViewer({ nameOf: (id) => NAMES.get(id) || id, systems: SYSTEMS.map((s) => s.id) });
v.renderer.setPixelRatio(1);
window.v = v;

function size(w, h) { stage.style.width = w + 'px'; stage.style.height = h + 'px'; v.mount(stage); v.resize(); }
async function save(path, dataUrl) {
  const r = await fetch('/__save?path=' + encodeURIComponent(path), { method: 'POST', body: dataUrl });
  if (!r.ok) throw new Error('save failed ' + path);
  log('✓ ' + path + '  ' + Math.round(dataUrl.length * 0.75 / 1024) + ' KB');
}
function reset(sp, sex) {
  v.load(sp, sex);
  // load() keeps the meshes when the model is the same, so undo plateFocus's tints from the last figure.
  for (const m of v.meshes) if (m.userData.baseColor) m.material.color.setHex(m.userData.baseColor);
  v.select(null, { silent: true });
  v.setExplode(0); v.explode = 0; v.meshes.forEach((m) => m.position.set(0, 0, 0));
  v.setClip('none'); v.setSkinOpacity(1); v.setFocusMode(true); v.setAutoRotate(false);
}

export async function plates() {
  size(1200, 720);
  for (const sp of ['dog', 'cat']) {
    for (const sys of SYSTEMS) {
      reset(sp, sys.id === 'reproductive' ? PLATE_SEX[sp] : 'male');
      const vis = new Set(['integument', sys.id]);
      if (sys.id === 'muscular') vis.add('skeletal');
      v.visible = vis; v._applyVisibility();
      if (sys.id === 'integument') v.setSkinOpacity(2.2);
      v.frame([0.0, 0.1, -1], 1.18);
      await save(`img/plates/${sp}-${sys.id}.webp`, v.capture('image/webp', 0.84));
    }
  }
}

export async function posters() {
  size(1400, 1000);
  for (const sp of ['dog', 'cat']) {
    reset(sp, 'male'); v.setDefaultSystems();
    v.frame(VIEWS.oblique, 1.42);
    await save(`img/poster-${sp}.webp`, v.capture('image/webp', 0.86));
  }
}

// Disease illustrations: target in true colour, skeleton as faint context, everything else nearly invisible.
function plateFocus(ids) {
  for (const m of v.meshes) {
    const ud = m.userData, mat = m.material;
    if (ud.kind === 'skin') { mat.uniforms.opacity.value = 0.75; continue; }
    if (ids.includes(ud.id)) {
      mat.transparent = ud.baseTransparent; mat.opacity = ud.baseOpacity; mat.depthWrite = !ud.baseTransparent; mat.needsUpdate = true;
      // pale tissues (bone, cartilage, nerve) get a warm tint so they read against the faint skeleton
      if (mat.emissive) mat.emissiveIntensity = 0;
      ud.baseColor ??= mat.color.getHex();
      if (ud.kind === 'bone' || ud.kind === 'cart') mat.color.set(0xd39a5a);
      else if (ud.sys === 'nervous') mat.color.set(0xe0a316);
      continue;
    }
    const ctx = ud.sys === 'skeletal' ? 0.2 : 0.05;
    mat.transparent = true; mat.opacity = ctx; mat.depthWrite = false; mat.needsUpdate = true;
  }
}
export async function figures(only) {
  size(800, 500);
  const fov = v.camera.fov;
  const dir = [0.38, 0.3, -0.95];
  for (const f of DX_FIGURES) {
    if (only && !only.includes(f.id)) continue;
    reset(f.sp, f.sex);
    v.setDefaultSystems();
    for (const id of f.ids) { const sys = v.systemOf(id); if (sys) v.setSystemVisible(sys, true); }
    v.select(f.s, { silent: true });
    const box = v.boxOf(f.ids[0]);
    f.ids.slice(1).forEach((id) => box.union(v.boxOf(id)));
    const c = box.getCenter(box.min.clone());
    const r = Math.max(box.getSize(box.min.clone()).length() / 2, 0.06);
    if (r > 0.62) v.frame(dir, 1.22);
    else {
      const dist = Math.min(Math.max((r / Math.tan((fov * Math.PI) / 360)) * 1.95, 1.0), 3.0);
      const n = Math.hypot(...dir);
      v.controls.target.copy(c);
      v.camera.position.set(c.x + (dir[0] / n) * dist, c.y + (dir[1] / n) * dist, c.z + (dir[2] / n) * dist);
      v.controls.update();
    }
    plateFocus(f.ids);
    await save(`img/dx/${f.id}.webp`, v.capture('image/webp', 0.8));
  }
}

export async function og() {
  size(780, 600);
  reset('dog', 'male'); v.setDefaultSystems();
  v.frame(VIEWS.oblique, 1.3);
  const img = new Image();
  await new Promise((resolve) => { img.onload = resolve; img.src = v.capture('image/png'); }); // decode() can stall in background tabs
  await document.fonts.ready;
  const c = document.createElement('canvas'); c.width = 1200; c.height = 630;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 1200, 630);
  const glow = g.createRadialGradient(840, 320, 40, 840, 320, 420);
  glow.addColorStop(0, 'rgba(255,255,255,0.06)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow; g.fillRect(0, 0, 1200, 630);
  g.drawImage(img, 560, 50, 676, 520);
  g.fillStyle = 'rgba(255,255,255,0.4)'; g.font = '500 17px "PingFang SC", sans-serif';
  g.fillText('面向实习兽医 · 犬与猫', 74, 104);
  g.fillStyle = '#fff'; g.font = '400 92px "Instrument Serif", "Songti SC", serif'; g.fillText('看透每一层', 70, 220);
  g.font = 'italic 400 34px "Instrument Serif", Georgia, serif'; g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillText('Atlas canis et felis', 74, 272);
  g.font = '500 25px "PingFang SC", sans-serif'; g.fillStyle = 'rgba(255,255,255,0.85)';
  ['可拆解的 3D 犬猫解剖', '疾病库 · 临床指引 · 临床速查', '每条知识注明出处'].forEach((t, i) => g.fillText(t, 74, 370 + i * 44));
  g.font = '500 19px "PingFang SC", sans-serif'; g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillText('vet.amoroneself.com', 74, 560);
  await save('img/og.jpg', c.toDataURL('image/jpeg', 0.9));
}

export async function icons() {
  const c = document.createElement('canvas'); c.width = 180; c.height = 180;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 180, 180);
  g.fillStyle = '#ffffff';
  const k = 180 / 32;
  const e = (cx, cy, rx, ry) => { g.beginPath(); g.ellipse(cx * k, cy * k, rx * k, ry * k, 0, 0, Math.PI * 2); g.fill(); };
  e(16, 20.5, 5.6, 4.6); e(9.2, 13.6, 2.4, 2.4); e(13.4, 9.6, 2.4, 2.4); e(18.6, 9.6, 2.4, 2.4); e(22.8, 13.6, 2.4, 2.4);
  await save('apple-touch-icon.png', c.toDataURL('image/png'));
}

window.render = async () => {
  const t0 = performance.now();
  await plates(); await posters(); await figures(); await og(); await icons();
  log(`done in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  return 'done';
};
Object.assign(window, { plates, posters, figures, og, icons });
