import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildAnimal } from './animal.js';
import { fitDistance, focusDistance } from './fit.js';
import { explodeOffset, restBounds, cutPlane, meshCutPlane, cutAway } from './layout.js';
import { TapTracker, pickCandidates, skinAlpha } from './input.js';
import { stepExplode } from './anim.js';
import { reducedMotion } from '../motion.js';

// Hidden until the visitor turns them on (muscles would cover everything else).
export const DEFAULT_HIDDEN = ['muscular'];

export const VIEWS = {
  left: [0, 0.1, -1], right: [0, 0.1, 1], dorsal: [0.02, 1, -0.1], ventral: [0.02, -1, -0.1],
  cranial: [1, 0.15, 0], caudal: [-1, 0.15, 0], oblique: [0.55, 0.42, -0.9],
};

// Anatomical axes of the model: +x cranial, +y dorsal, +z right.
const AXES = [
  { v: new THREE.Vector3(1, 0, 0), pos: '头', neg: '尾' },
  { v: new THREE.Vector3(0, 1, 0), pos: '背', neg: '腹' },
  { v: new THREE.Vector3(0, 0, 1), pos: '右', neg: '左' },
];

const DIM_OPACITY = 0.075;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

function skinMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, opacity: { value: 1 }, rim: { value: 0.55 } },
    vertexShader: `
      #include <common>
      #include <clipping_planes_pars_vertex>
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <clipping_planes_pars_fragment>
      uniform vec3 color; uniform float opacity; uniform float rim;
      varying vec3 vN; varying vec3 vV;
      void main() {
        #include <clipping_planes_fragment>
        float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float a = opacity * (0.06 + pow(f, 2.2) * rim);
        gl_FragColor = vec4(color, a);
      }`,
    transparent: true, depthWrite: false, clipping: true, side: THREE.FrontSide,
  });
}

function materialFor(kind, color) {
  switch (kind) {
    case 'skin': return skinMaterial(color);
    case 'bone': return new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0 });
    case 'cart': return new THREE.MeshStandardMaterial({ color, roughness: 0.35 });
    case 'muscle': return new THREE.MeshPhysicalMaterial({ color, roughness: 0.62, clearcoat: 0.18, clearcoatRoughness: 0.5, sheen: 0.4, sheenColor: new THREE.Color(0xffb0a0), side: THREE.DoubleSide });
    case 'membrane': return new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 0.3, side: THREE.DoubleSide, transparent: true, opacity: 0.5, depthWrite: false });
    default: return new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, clearcoat: 0.55, clearcoatRoughness: 0.3 });
  }
}

export class AnatomyViewer {
  // systems: the system ids (content/systems.yaml, from the knowledge-base index); each part of the
  // model names one of them (npm run check keeps the two in step).
  constructor({ nameOf = (id) => id, systems } = {}) {
    if (!Array.isArray(systems) || !systems.length) throw new Error('AnatomyViewer needs the list of system ids');
    this.nameOf = nameOf;
    this.systems = systems;
    this.listeners = { select: [], hover: [], load: [], autorotate: [], contextlost: [], contextrestored: [] };
    const coarse = matchMedia('(pointer: coarse)').matches;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.localClippingEnabled = true;
    r.setClearColor(0x000000, 0);
    r.domElement.className = 'viewer-canvas';

    this.scene = new THREE.Scene();
    this._buildEnvironment();
    this.scene.environmentIntensity = 0.55;
    // The GPU can drop the context (driver reset, memory pressure, too many tabs). Ask the browser to
    // restore it and tell the page, which covers the stage meanwhile. three.js re-uploads geometry and
    // materials by itself; the environment map was rendered on the GPU, so it is rendered again.
    this.contextLost = false;
    r.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.contextLost = true; this.emit('contextlost'); });
    r.domElement.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this._buildEnvironment();
      this.dirty = true;
      this.emit('contextrestored');
    });
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7f74, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(-1.5, 3, -2.5); this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xdfe9ff, 0.6); fill.position.set(2, 1, 2.5); this.scene.add(fill);

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.02, 60);
    this.controls = new OrbitControls(this.camera, r.domElement);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 0.35, maxDistance: 9, rotateSpeed: 0.8, zoomSpeed: 0.9, autoRotateSpeed: 0.8 });

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.meshes = [];
    this.byId = new Map();
    this.visible = new Set(this.systems.filter((s) => !DEFAULT_HIDDEN.includes(s)));
    this.explode = 0; this.explodeTarget = 0;
    this.skinOpacity = 1;
    this.clip = { mode: 'none', value: 0 };
    this.clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this.selected = null; this.hovered = null; this.anchor = null;
    this.focusMode = true;
    this.interactive = true;
    this.ray = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.flight = null;
    this.dirty = true;
    this._last = 0;
    this._bindEvents();
    this._loop = this._loop.bind(this);
  }

  _buildEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer), room = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose(); room.dispose();
  }

  on(evt, fn) { this.listeners[evt].push(fn); return () => { this.listeners[evt] = this.listeners[evt].filter((f) => f !== fn); }; }
  emit(evt, ...a) { this.listeners[evt].forEach((f) => f(...a)); }
  invalidate() { this.dirty = true; }

  mount(el) {
    this.container = el;
    el.appendChild(this.renderer.domElement);
    if (!this.overlay) {
      this.overlay = document.createElement('div');
      this.overlay.className = 'viewer-overlay';
      this.overlay.innerHTML = `<div class="v-tip" hidden></div>
        <svg class="v-lead" aria-hidden="true"><line/><circle r="4"/></svg><div class="v-label" hidden></div>
        <svg class="v-compass" viewBox="-50 -50 100 100" aria-hidden="true"><circle r="34" class="ring"/><g class="axes"></g></svg>`;
      this.tipEl = this.overlay.querySelector('.v-tip');
      this.labelEl = this.overlay.querySelector('.v-label');
      this.leadEl = this.overlay.querySelector('.v-lead');
      this.compassEl = this.overlay.querySelector('.v-compass .axes');
    }
    el.appendChild(this.overlay);
    this._ro?.disconnect();
    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(el);
    // Reduced motion: the camera stops as soon as the visitor lets go (no inertia).
    this.controls.enableDamping = !reducedMotion();
    this.resize();
    if (!this._running) { this._running = true; this._last = 0; this._raf = requestAnimationFrame(this._loop); }
  }

  // Also stops the render loop, so other pages don't pay for a frame callback they never see.
  unmount() {
    this._running = false;
    cancelAnimationFrame(this._raf);
    this._ro?.disconnect();
    this.renderer.domElement.remove();
    this.overlay?.remove();
    this.container = null;
  }

  resize() {
    if (!this.container) return;
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  setInteractive(on) {
    this.interactive = on;
    this.controls.enabled = on;
    this.renderer.domElement.style.pointerEvents = on ? '' : 'none';
    this.renderer.domElement.style.touchAction = on ? 'none' : 'pan-y';
  }

  load(species, sex = 'male') {
    if (this.species === species && this.sex === sex) return false;
    const keepCam = !!this.species;
    this.species = species; this.sex = sex;
    for (const m of this.meshes) { m.geometry.dispose(); m.material.dispose(); this.root.remove(m); }
    this.meshes = []; this.byId.clear();
    for (const p of buildAnimal(species, sex)) {
      const mat = materialFor(p.kind, p.color);
      const mesh = new THREE.Mesh(p.geo, mat);
      p.geo.computeBoundingSphere();
      mesh.userData = {
        id: p.id, sys: p.sys, kind: p.kind, baseOpacity: mat.opacity ?? 1, baseTransparent: mat.transparent, baseSide: mat.side,
        center: p.geo.boundingSphere.center.clone(), radius: p.geo.boundingSphere.radius,
        explode: explodeOffset(p.id, species), clipPlane: new THREE.Plane(),
      };
      mesh.renderOrder = p.kind === 'skin' ? 10 : p.kind === 'membrane' ? 5 : 0;
      mesh.position.copy(mesh.userData.explode).multiplyScalar(this.explode);
      this.root.add(mesh);
      this.meshes.push(mesh);
      if (!this.byId.has(p.id)) this.byId.set(p.id, []);
      this.byId.get(p.id).push(mesh);
    }
    // Framing and cut positions come from the model at rest, whatever the explode slider says.
    this.bounds = restBounds(this.meshes);
    this.center = this.bounds.getCenter(new THREE.Vector3());
    this.hovered = null;
    this._applyVisibility();
    this._applyClip();
    if (!keepCam) this.setView('oblique', false);
    // Silent: the page decides what to select in the new model (often the structure that caused the switch).
    if (this.selected && !this.byId.has(this.selected)) this.select(null, { silent: true });
    else { if (this.selected) this._setAnchor(); this._applyFocus(); } // new skin takes the current opacity
    this.dirty = true;
    this.emit('load', species, sex);
    return true;
  }

  ids() { return [...this.byId.keys()]; }
  has(id) { return this.byId.has(id); }
  systemOf(id) { return this.byId.get(id)?.[0].userData.sys; }

  setSystemVisible(sys, on) { if (on) this.visible.add(sys); else this.visible.delete(sys); this._applyVisibility(); }
  setOnlySystem(sys) { this.visible = new Set([sys]); this._applyVisibility(); }
  setAllSystems(on = true) { this.visible = on ? new Set(this.systems) : new Set(); this._applyVisibility(); }
  setDefaultSystems() { this.visible = new Set(this.systems.filter((s) => !DEFAULT_HIDDEN.includes(s))); this._applyVisibility(); }
  _applyVisibility() {
    for (const m of this.meshes) m.visible = this.visible.has(m.userData.sys) || (!!this.selected && m.userData.id === this.selected);
    this.dirty = true;
  }

  // instant: jump there (a page taking over the viewer, reduced motion) instead of easing.
  setExplode(t, { instant = false } = {}) {
    this.explodeTarget = t;
    if (instant || reducedMotion()) { this.explode = t; this._applyExplode(); }
    this.dirty = true;
  }
  setSkinOpacity(t) { this.skinOpacity = t; this._applyFocus(); }
  setAutoRotate(on) { if (this.controls.autoRotate !== on) { this.controls.autoRotate = on; this.emit('autorotate', on); } this.dirty = true; }

  setClip(mode, value = 0) { this.clip = { mode, value }; this._applyClip(); }
  _applyClip() {
    const { mode, value } = this.clip;
    cutPlane(mode, value, this.center || new THREE.Vector3(), this.clipPlane);
    const on = mode !== 'none';
    this._updateMeshPlanes();
    for (const m of this.meshes) {
      const mat = m.material;
      mat.clippingPlanes = on ? [m.userData.clipPlane] : [];
      // show the inside of cut organs instead of an empty shell
      if (m.userData.kind !== 'skin') {
        const side = on ? THREE.DoubleSide : m.userData.baseSide;
        if (mat.side !== side) { mat.side = side; mat.needsUpdate = true; }
      }
    }
    this.dirty = true;
  }

  // Each mesh is cut by the shared plane moved along with its explode offset, so an exploded organ is
  // still cut through the same anatomical place instead of vanishing onto the cut-away side.
  _updateMeshPlanes() {
    for (const m of this.meshes) meshCutPlane(this.clipPlane, m.position, m.userData.clipPlane);
  }

  _applyExplode() {
    for (const m of this.meshes) m.position.copy(m.userData.explode).multiplyScalar(this.explode);
    this._updateMeshPlanes();
    this._applySkin();
    this.dirty = true;
  }

  setView(name, animate = true) {
    const dir = new THREE.Vector3(...(VIEWS[name] || VIEWS.oblique)).normalize();
    const c = this.center ? this.center.clone() : new THREE.Vector3(-0.05, 0.6, 0);
    const dist = this.bounds ? fitDistance(this.bounds, c, dir, this.camera.fov, this.camera.aspect) : 2.4 * 1.55;
    this._flyTo(c, c.clone().addScaledVector(dir, dist), animate);
  }

  // Frame the model as a static "plate" from a direction and distance factor (used by the image renderer too).
  frame(dirArr, factor = 1.55, target = null) {
    const dir = new THREE.Vector3(...dirArr).normalize();
    const c = target || this.center.clone();
    const size = this.bounds.getSize(new THREE.Vector3()).length();
    this._flyTo(c, c.clone().addScaledVector(dir, size * factor), false);
  }

  _flyTo(target, pos, animate = true) {
    this.dirty = true;
    if (!animate || reducedMotion()) { this.flight = null; this.controls.target.copy(target); this.camera.position.copy(pos); this.controls.update(); return; }
    this.flight = { t: 0, fromT: this.controls.target.clone(), toT: target, fromP: this.camera.position.clone(), toP: pos };
  }

  boxOf(id) {
    const box = new THREE.Box3();
    this.byId.get(id)?.forEach((m) => box.expandByObject(m));
    return box;
  }

  focusOn(id, { animate = true, dir = null, factor = 1.9 } = {}) {
    if (!this.byId.has(id)) return;
    const box = this.boxOf(id);
    const c = box.getCenter(new THREE.Vector3());
    const r = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 0.08);
    const d = dir ? new THREE.Vector3(...dir).normalize() : this.camera.position.clone().sub(this.controls.target).normalize();
    const dist = focusDistance(r, this.camera.fov, this.camera.aspect, factor, { max: this.controls.maxDistance });
    this._flyTo(c, c.clone().addScaledVector(d, dist), animate);
  }

  select(id, { fly = false, point = null, mesh = null, silent = false } = {}) {
    this.selected = id && this.byId.has(id) ? id : null;
    this._setAnchor(point, mesh);
    this._applyVisibility();
    this._applyFocus();
    if (fly && this.selected) this.focusOn(this.selected);
    if (!silent) this.emit('select', this.selected);
  }

  _setAnchor(point = null, mesh = null) {
    this.anchor = null;
    if (!this.selected) return;
    const ms = this.byId.get(this.selected);
    if (point && mesh && ms.includes(mesh)) { this.anchor = { mesh, local: mesh.worldToLocal(point.clone()) }; return; }
    let best = ms[0];
    ms.forEach((m) => { if (m.userData.radius > best.userData.radius) best = m; });
    this.anchor = { mesh: best, local: this._surfaceAnchor(best) };
  }

  _surfaceAnchor(mesh) {
    const p = mesh.geometry.attributes.position;
    const c = mesh.userData.center;
    mesh.updateMatrixWorld(true);
    const camLocal = mesh.worldToLocal(this.camera.position.clone());
    const dir = camLocal.sub(c).normalize();
    let best = 0, bestD = -Infinity;
    const v = new THREE.Vector3();
    const step = Math.max(1, Math.floor(p.count / 1500));
    for (let i = 0; i < p.count; i += step) {
      v.fromBufferAttribute(p, i).sub(c);
      const d = v.dot(dir) - v.length() * 0.35;
      if (d > bestD) { bestD = d; best = i; }
    }
    return v.fromBufferAttribute(p, best).clone();
  }

  setFocusMode(on) { this.focusMode = on; this._applyFocus(); }

  _isDim(ud) { return !!this.selected && this.focusMode && ud.id !== this.selected; }

  _applySkin() {
    for (const m of this.meshes) if (m.userData.kind === 'skin') {
      m.material.uniforms.opacity.value = skinAlpha(this.skinOpacity, this._isDim(m.userData), this.explode);
    }
  }

  _applyFocus() {
    for (const m of this.meshes) {
      const mat = m.material, ud = m.userData;
      if (ud.kind === 'skin') continue;
      const dim = this._isDim(ud);
      const wantT = dim ? true : ud.baseTransparent;
      if (mat.transparent !== wantT) { mat.transparent = wantT; mat.needsUpdate = true; }
      mat.opacity = dim ? DIM_OPACITY : ud.baseOpacity;
      mat.depthWrite = !wantT;
      const hot = ud.id === this.selected ? 1 : ud.id === this.hovered ? 0.6 : 0;
      if (mat.emissive) { mat.emissive.setScalar(hot ? 1 : 0); mat.emissiveIntensity = hot * 0.13; }
    }
    this._applySkin();
    this.dirty = true;
  }

  // ---- interaction ----
  _bindEvents() {
    const el = this.renderer.domElement;
    // Taps select; drags, pinches and right/middle-button pans only move the camera.
    const taps = new TapTracker();
    el.addEventListener('pointerdown', (e) => {
      if (!this.interactive) return;
      taps.down(e);
      if (this.controls.autoRotate) this.setAutoRotate(false);
    });
    el.addEventListener('pointerup', (e) => {
      if (!taps.up(e) || !this.interactive) return;
      const hit = this._pick(e);
      if (hit) this.select(hit.object.userData.id, { point: hit.point, mesh: hit.object });
      else this.select(null);
    });
    el.addEventListener('pointercancel', (e) => taps.cancel(e));
    el.addEventListener('pointermove', (e) => {
      taps.move(e);
      if (!this.interactive || e.pointerType !== 'mouse' || e.buttons) return;
      this._pendingHover = e;
      if (!this._hoverRaf) this._hoverRaf = requestAnimationFrame(() => { this._hoverRaf = 0; this._doHover(this._pendingHover); });
    });
    el.addEventListener('pointerleave', () => { this._setHover(null); });
    this.controls.addEventListener('change', () => { this.dirty = true; });
  }

  _pick(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(this.pointer, this.camera);
    const kept = (hits) => (this.clip.mode === 'none' ? hits : hits.filter((h) => h.object.userData.clipPlane.distanceToPoint(h.point) >= 0));
    // When focusing on a structure, faded neighbours must not steal the click; a faded-out skin takes none.
    const lists = pickCandidates(this.meshes, { focusing: !!this.selected && this.focusMode, isDim: (ud) => this._isDim(ud) });
    for (const list of lists) {
      if (!list.length) continue;
      const hit = kept(this.ray.intersectObjects(list, false))[0];
      if (hit) return hit;
    }
    return null;
  }

  _doHover(e) {
    const hit = this._pick(e);
    this._setHover(hit ? hit.object.userData.id : null, e);
  }

  _setHover(id, e) {
    if (id !== this.hovered) { this.hovered = id; this._applyFocus(); this.emit('hover', id); }
    if (!this.tipEl) return;
    if (id && e && this.container) {
      const rect = this.container.getBoundingClientRect();
      this.tipEl.hidden = false;
      this.tipEl.textContent = this.nameOf(id);
      this.tipEl.style.transform = `translate(${e.clientX - rect.left + 14}px, ${e.clientY - rect.top + 14}px)`;
      this.renderer.domElement.style.cursor = 'pointer';
    } else {
      this.tipEl.hidden = true;
      this.renderer.domElement.style.cursor = '';
    }
  }

  // The selected structure, when the cut has removed all of it (its label would point at nothing).
  _selectedCutAway() {
    if (this.clip.mode === 'none') return false;
    const c = new THREE.Vector3();
    return this.byId.get(this.selected).every((m) => cutAway(m.userData.clipPlane, c.copy(m.userData.center).add(m.position), m.userData.radius));
  }

  _updateLabel() {
    if (!this.labelEl) return;
    if (!this.selected || !this.anchor || !this.container || this._selectedCutAway()) { this.labelEl.hidden = true; this.leadEl.style.display = 'none'; return; }
    const w = this.container.clientWidth, h = this.container.clientHeight;
    const p = this.anchor.mesh.localToWorld(this.anchor.local.clone()).project(this.camera);
    if (p.z > 1 || Math.abs(p.x) > 1.2 || Math.abs(p.y) > 1.2) { this.labelEl.hidden = true; this.leadEl.style.display = 'none'; return; }
    const x = (p.x * 0.5 + 0.5) * w, y = (-p.y * 0.5 + 0.5) * h;
    const name = this.nameOf(this.selected);
    if (this.labelEl.textContent !== name) { this.labelEl.textContent = name; this._labelW = 0; }
    this.labelEl.hidden = false;
    this._labelW ||= this.labelEl.offsetWidth;
    const lw = this._labelW;
    const lx = x + (x > w * 0.62 ? -lw - 60 : 60), ly = Math.max(64, y - 74);
    const tx = Math.min(Math.max(lx, 8), w - lw - 8);
    this.labelEl.style.transform = `translate(${tx}px, ${ly}px)`;
    this.leadEl.style.display = '';
    const line = this.leadEl.querySelector('line'), dot = this.leadEl.querySelector('circle');
    const ex = tx + (tx > x ? 0 : lw), ey = ly + 16;
    line.setAttribute('x1', x); line.setAttribute('y1', y); line.setAttribute('x2', ex); line.setAttribute('y2', ey);
    dot.setAttribute('cx', x); dot.setAttribute('cy', y);
  }

  // The six axis ends are built once; each rendered frame only moves them (and reorders them when
  // their depth order changes), instead of rebuilding the SVG on every frame of an orbit.
  _updateCompass() {
    if (!this.compassEl) return;
    if (!this._compass) {
      this.compassEl.innerHTML = AXES.flatMap((a) => [a.pos, a.neg].map((label, i) => `<g class="${i ? 'neg' : 'pos'}" data-k="${label}"><line x1="0" y1="0"/><text>${label}</text></g>`)).join('');
      this._compass = new Map([...this.compassEl.children].map((g) => [g.dataset.k, { g, line: g.firstElementChild, text: g.lastElementChild }]));
      this._compassOrder = '';
    }
    const inv = this.camera.matrixWorldInverse;
    const items = [];
    for (const a of AXES) {
      const d = a.v.clone().transformDirection(inv);
      items.push({ x: d.x, y: -d.y, z: d.z, label: a.pos }, { x: -d.x, y: d.y, z: -d.z, label: a.neg });
    }
    items.sort((p, q) => p.z - q.z);
    for (const it of items) {
      const { g, line, text } = this._compass.get(it.label);
      g.setAttribute('opacity', (0.35 + 0.65 * Math.min(1, Math.hypot(it.x, it.y))).toFixed(2));
      line.setAttribute('x2', (it.x * 30).toFixed(1)); line.setAttribute('y2', (it.y * 30).toFixed(1));
      text.setAttribute('x', (it.x * 41).toFixed(1)); text.setAttribute('y', (it.y * 41 + 3.5).toFixed(1));
    }
    const order = items.map((it) => it.label).join('');
    if (order !== this._compassOrder) { this._compassOrder = order; for (const it of items) this.compassEl.appendChild(this._compass.get(it.label).g); }
  }

  // Compiles every material's shaders without drawing, so the first frame after a model switch doesn't
  // stall with the loading cover already gone. Resolves at once where the browser can't compile in parallel.
  // Never waits more than 2 s (a lost context can keep shaders from ever reporting ready).
  async warm() {
    const cap = new Promise((r) => setTimeout(r, 2000));
    try { await Promise.race([this.renderer.compileAsync(this.scene, this.camera), cap]); } catch { /* the first render compiles instead */ }
  }

  _loop(now) {
    if (!this._running) return;
    this._raf = requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, (now - (this._last || now)) / 1000);
    this._last = now;
    if (!this.container || document.hidden) return;
    let active = false;
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / 0.75);
      const e = easeOut(f.t);
      this.controls.target.lerpVectors(f.fromT, f.toT, e);
      this.camera.position.lerpVectors(f.fromP, f.toP, e);
      if (f.t >= 1) this.flight = null;
      active = true;
    }
    if (this.explode !== this.explodeTarget) {
      this.explode = stepExplode(this.explode, this.explodeTarget, dt, reducedMotion());
      this._applyExplode();
      active = true;
    }
    const moved = this.controls.update(dt);
    if (!(active || moved || this.dirty || this.controls.autoRotate)) return;
    this.dirty = false;
    this.renderer.render(this.scene, this.camera);
    this._updateLabel();
    this._updateCompass();
  }

  // Synchronous render to an image (used by the build-time image renderer).
  capture(type = 'image/webp', quality = 0.86) {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL(type, quality);
  }
}
