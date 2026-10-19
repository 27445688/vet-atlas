// Dev-only: renders all site imagery from the 3D models and saves it under public/ via the vite dev server.
import '@fontsource-variable/fraunces/opsz.css';
import '@fontsource-variable/fraunces/opsz-italic.css';
import { AnatomyViewer, VIEWS } from '../src/three/viewer.js';
import { STRUCTURES } from '../src/data/structures.js';
import { SYSTEMS } from '../src/data/systems.js';
import { DX_FIGURES, PLATE_SEX } from '../src/images.js';

const stage = document.getElementById('stage');
const logEl = document.getElementById('log');
const log = (m) => { logEl.textContent += '\n' + m; logEl.scrollTop = 1e9; };
const v = new AnatomyViewer({ nameOf: (id) => STRUCTURES[id]?.name || id });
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
  img.src = v.capture('image/png');
  await img.decode();
  await document.fonts.ready;
  const c = document.createElement('canvas'); c.width = 1200; c.height = 630;
  const g = c.getContext('2d');
  g.fillStyle = '#f5f2ea'; g.fillRect(0, 0, 1200, 630);
  g.strokeStyle = 'rgba(36,30,20,0.06)'; g.lineWidth = 1;
  for (let x = 0; x < 1200; x += 32) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, 630); g.stroke(); }
  for (let y = 0; y < 630; y += 32) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(1200, y + 0.5); g.stroke(); }
  g.drawImage(img, 450, 20, 780, 600);
  g.fillStyle = '#0e7c66'; g.fillRect(72, 96, 36, 2);
  g.font = '600 18px "PingFang SC", sans-serif'; g.fillText('面向实习兽医 · 犬与猫', 120, 104);
  g.fillStyle = '#1b1915'; g.font = '700 76px "PingFang SC", sans-serif'; g.fillText('宠医图谱', 72, 210);
  g.font = 'italic 400 32px "Fraunces Variable", Georgia, serif'; g.fillStyle = '#4d4840'; g.fillText('Atlas canis et felis', 74, 262);
  g.font = '500 26px "PingFang SC", sans-serif'; g.fillStyle = '#1b1915';
  ['可拆解的 3D 犬猫解剖', '疾病知识库 · 临床速查', '每条知识注明出处'].forEach((t, i) => g.fillText(t, 74, 360 + i * 44));
  g.font = '500 20px "PingFang SC", sans-serif'; g.fillStyle = '#0a5c4c'; g.fillText('vet.amoroneself.com', 74, 560);
  await save('img/og.jpg', c.toDataURL('image/jpeg', 0.9));
}

export async function icons() {
  const c = document.createElement('canvas'); c.width = 180; c.height = 180;
  const g = c.getContext('2d');
  g.fillStyle = '#0e7c66'; g.fillRect(0, 0, 180, 180);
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
