// Dev-only: records the site's background video loops from the 3D models (black background, "x-ray specimen" look).
// Recordings are uploaded to media-raw/ and turned into MP4s by tools/encode.sh.
import { AnatomyViewer } from '../src/three/viewer.js';
// Structure names and systems come from the knowledge-base API — run `npm run dev` (Vite + local D1).
const INDEX = await fetch('/api/index').then((r) => r.json());
const NAMES = new Map(INDEX.entries.map((e) => [e.id, e.name]));

const stage = document.getElementById('stage');
const logEl = document.getElementById('log');
const log = (m) => { logEl.textContent += '\n' + m; };
const v = new AnatomyViewer({ nameOf: (id) => NAMES.get(id) || id, systems: INDEX.systems.map((s) => s.id) });
v.renderer.setPixelRatio(1);
window.v = v;

const D = Math.PI / 180;
const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);
const clamp01 = (x) => Math.max(0, Math.min(1, x));

function prepare(w, h, sp, sex = 'male') {
  stage.style.width = w + 'px'; stage.style.height = h + 'px';
  v.mount(stage); v.resize();
  v._running = false; // we drive every frame ourselves
  v.controls.enabled = false;
  v.load(sp, sex);
  v.select(null, { silent: true });
  v.setClip('none'); v.setSkinOpacity(1); v.setFocusMode(true); v.setDefaultSystems();
  setExplode(0);
  v.renderer.setClearColor(0x000000, 1);
}
function setExplode(e) {
  v.explode = v.explodeTarget = e;
  for (const m of v.meshes) m.position.copy(m.userData.explode).multiplyScalar(e);
  v._applySkin();
}
function orbit(target, az, el, dist) {
  v.camera.position.set(target.x + dist * Math.cos(el) * Math.cos(az), target.y + dist * Math.sin(el), target.z + dist * Math.cos(el) * Math.sin(az));
  v.camera.lookAt(target);
}
const size = () => v.bounds.getSize(v.bounds.min.clone()).length();

// Frame-by-frame render at exactly 30 fps: independent of tab visibility or GPU speed.
// Frames land in media-raw/<name>/NNNN.jpg; tools/encode.sh assembles them.
const FPS = 30;
async function record(name, w, h, secs, init, frame) {
  init();
  const canvas = v.renderer.domElement, n = Math.round(secs * FPS);
  for (let i = 0; i < n; i++) {
    frame(i / n); // t in [0, 1): the last frame is one step before the first, so loops close seamlessly
    v.renderer.render(v.scene, v.camera);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.95));
    await fetch(`/__raw?name=${name}/${String(i).padStart(4, '0')}.jpg`, { method: 'POST', body: blob });
    if (i % 30 === 0) window.recStatus = `recording ${name} ${i}/${n}`;
  }
  log(`✓ ${name}  ${n} frames`);
}

// 1. Hero: dog, slow cinematic sweep, animal sits low in frame under the headline.
const hero = () => record('hero', 1600, 900, 12, () => prepare(1600, 900, 'dog'), (t) => {
  const c = v.center.clone(); c.y += size() * 0.2;
  orbit(c, (-128 + 76 * ease(t)) * D, (8 + 6 * t) * D, size() * 1.55);
});

// 2. Featured: the exploded view breathes open and closed (seamless loop).
const featured = () => record('featured', 1280, 720, 10, () => prepare(1280, 720, 'dog'), (t) => {
  setExplode(0.5 - 0.5 * Math.cos(2 * Math.PI * t));
  const c = v.center.clone(); c.y += 0.04;
  orbit(c, (-72 + 16 * Math.sin(2 * Math.PI * t)) * D, 16 * D, size() * 1.3);
});

// 3. Philosophy: cat, systems appear layer by layer.
const LAYERS = [[0, ['integument', 'skeletal']], [0.2, ['cardiovascular']], [0.4, ['nervous']], [0.6, ['respiratory', 'digestive', 'urinary', 'lymphatic', 'endocrine', 'sensory', 'reproductive']]];
const appear = {};
LAYERS.forEach(([ta, systems]) => systems.forEach((s) => { appear[s] = ta; }));
const philosophy = () => record('philosophy', 1200, 900, 10, () => { prepare(1200, 900, 'cat'); v.setAllSystems(true); }, (t) => {
  for (const m of v.meshes) {
    const ud = m.userData, mat = m.material, ta = appear[ud.sys];
    const a = ta === undefined ? 0 : clamp01((t - ta) / 0.07);
    m.visible = a > 0;
    if (ud.kind === 'skin') { mat.uniforms.opacity.value = a; continue; }
    const wantT = a < 1 || ud.baseTransparent;
    if (mat.transparent !== wantT) { mat.transparent = wantT; mat.needsUpdate = true; }
    mat.opacity = ud.baseOpacity * a; mat.depthWrite = !wantT;
  }
  const c = v.center.clone(); c.y += 0.02;
  orbit(c, (-112 + 70 * t) * D, 14 * D, size() * 1.32);
});

// 4. Service card: cat x-ray turntable (seamless 360°).
const atlas = () => record('card-atlas', 1280, 720, 9, () => { prepare(1280, 720, 'cat'); v.visible = new Set(['integument', 'skeletal', 'cardiovascular', 'nervous']); v._applyVisibility(); }, (t) => {
  orbit(v.center.clone(), (-90 + 360 * t) * D, 14 * D, size() * 1.18);
});

// 5. Service card: orbit around the dog's heart and great vessels (seamless 360°).
const clinic = () => record('card-clinic', 1280, 720, 9, () => {
  prepare(1280, 720, 'dog');
  v.select('heart', { silent: true });
  v.byId.get('heart').forEach((m) => { if (m.material.emissive) m.material.emissiveIntensity = 0; });
}, (t) => {
  const b = v.boxOf('heart');
  orbit(b.getCenter(b.min.clone()), (-60 + 360 * t) * D, 18 * D, 1.15);
});

const ALL = { hero, featured, philosophy, atlas, clinic };
window.recStatus = 'idle';
window.recordAll = async (only) => {
  window.recStatus = 'running';
  for (const [k, fn] of Object.entries(ALL)) { if (only && !only.includes(k)) continue; await fn(); }
  window.recStatus = 'done';
  log('all done');
};
