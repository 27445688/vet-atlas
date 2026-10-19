import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildAnimal } from './animal.js';
import { fitDistance } from './fit.js';

export const SYSTEMS = ['integument', 'skeletal', 'muscular', 'nervous', 'respiratory', 'cardiovascular', 'digestive', 'lymphatic', 'urinary', 'reproductive', 'endocrine', 'sensory'];
export const DEFAULT_HIDDEN = ['muscular'];

// Exploded view: hand-placed offsets so organs are pulled out toward the default (left-oblique) camera.
const EXPLODE_ID = {
  cerebrum: [0.1, 0.42, 0], cerebellum: [0.02, 0.48, 0], brainstem: [0.06, 0.34, 0], pituitary: [0.12, 0.3, 0],
  coronary: [0.14, -0.44, -0.58], pulmonaryArteries: [0.07, 0.0, -0.52], pulmonaryVeins: [0.07, 0.0, -0.52], ductus: [0.1, -0.2, -0.55],
  carotid: [0, 0, -0.16], forelimbVessels: [0, 0, -0.16], intercostal: [0, 0, -0.08], femoralVessels: [0, 0, -0.16], azygos: [0, 0, -0.1],
  celiac: [-0.04, -0.18, -0.82], mesenteric: [-0.14, -0.4, -0.6], portalVein: [-0.08, -0.3, -0.7], renalVessels: [-0.1, 0.42, -0.32],
  thoracicDuct: [0, 0.12, -0.2], deepLymphNodes: [0, -0.12, -0.3], thymus: [0.16, -0.12, -0.5], tonsils: [0.05, -0.1, -0.1],
  vagus: [0, 0, -0.25], recurrentLaryngeal: [0, 0, -0.25], phrenic: [0, 0, -0.25], sympatheticTrunk: [0, 0, -0.25], femoralNerve: [0, 0, -0.22], opticNerve: [0.1, 0.2, 0], facialNerve: [0.05, 0, -0.12],
  tongue: [0.06, -0.2, 0], softPalate: [0.04, -0.12, 0], nasalCavity: [0.2, 0.12, 0], salivaryGlands: [0.0, -0.1, -0.12], hyoid: [0.02, -0.18, 0], tympanicBulla: [-0.02, 0.15, -0.08], eye: [0.2, 0.08, -0.05], earCanal: [-0.02, 0.24, -0.05], teeth: [0.04, -0.14, 0],
  larynx: [0.14, -0.16, -0.2], thyroid: [0.06, -0.28, -0.34], trachea: [0.05, 0.05, -0.22], esophagus: [0, 0.2, -0.1],
  lungs: [0.0, 0.44, -0.46], heart: [0.14, -0.44, -0.58], aorta: [0, 0.02, -0.08], venaCava: [0, -0.06, -0.14], diaphragm: [-0.06, 0.05, -0.32],
  liver: [0.06, -0.16, -0.78], gallbladder: [0.02, -0.32, -0.98], stomach: [-0.08, 0.22, -0.88], spleen: [-0.04, -0.4, -0.98],
  pancreas: [-0.16, -0.06, -1.04], smallIntestine: [-0.16, -0.48, -0.62], cecum: [-0.16, -0.38, -0.92], colon: [-0.26, 0.06, -0.72],
  analSacs: [-0.26, -0.06, -0.24], kidneys: [-0.1, 0.42, -0.32], adrenals: [0.0, 0.55, -0.46], ureters: [-0.1, 0.26, -0.26],
  bladder: [-0.22, -0.36, -0.46], urethra: [-0.22, -0.22, -0.3], prostate: [-0.3, -0.3, -0.5], testes: [-0.3, -0.42, -0.3],
  penis: [-0.2, -0.5, -0.3], ovaries: [-0.2, 0.3, -0.55], uterus: [-0.3, -0.12, -0.6], mammary: [0, -0.26, 0],
  spinalCord: [0, 0.3, 0], brachialPlexus: [0, 0, -0.22], sciatic: [0, 0, -0.22], jugular: [0, 0, -0.16], cephalic: [0, 0, -0.16],
  saphenous: [0, 0, -0.16], lymphNodes: [0, -0.1, -0.22],
};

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
  constructor({ nameOf = (id) => id } = {}) {
    this.nameOf = nameOf;
    this.listeners = { select: [], hover: [], load: [], autorotate: [] };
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
    const pmrem = new THREE.PMREMGenerator(r);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environmentIntensity = 0.55;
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
    this.visible = new Set(SYSTEMS.filter((s) => !DEFAULT_HIDDEN.includes(s)));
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
    this.resize();
    if (!this._running) { this._running = true; requestAnimationFrame(this._loop); }
  }

  unmount() {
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
        explode: new THREE.Vector3(...(EXPLODE_ID[p.id] || [0, 0, 0])).multiplyScalar(species === 'cat' ? 0.9 : 1),
      };
      mesh.renderOrder = p.kind === 'skin' ? 10 : p.kind === 'membrane' ? 5 : 0;
      mesh.position.copy(mesh.userData.explode).multiplyScalar(this.explode);
      this.root.add(mesh);
      this.meshes.push(mesh);
      if (!this.byId.has(p.id)) this.byId.set(p.id, []);
      this.byId.get(p.id).push(mesh);
    }
    const box = new THREE.Box3();
    this.root.updateMatrixWorld(true);
    for (const m of this.meshes) if (m.userData.kind !== 'skin') box.expandByObject(m);
    this.bounds = box;
    this.center = box.getCenter(new THREE.Vector3());
    this.hovered = null;
    this._applyVisibility();
    this._applyClip();
    if (!keepCam) this.setView('oblique', false);
    // Silent: the page decides what to select in the new model (often the structure that caused the switch).
    if (this.selected && !this.byId.has(this.selected)) this.select(null, { silent: true });
    else if (this.selected) { this._setAnchor(); this._applyFocus(); }
    this.dirty = true;
    this.emit('load', species, sex);
    return true;
  }

  ids() { return [...this.byId.keys()]; }
  has(id) { return this.byId.has(id); }
  systemOf(id) { return this.byId.get(id)?.[0].userData.sys; }

  setSystemVisible(sys, on) { if (on) this.visible.add(sys); else this.visible.delete(sys); this._applyVisibility(); }
  setOnlySystem(sys) { this.visible = new Set([sys]); this._applyVisibility(); }
  setAllSystems(on = true) { this.visible = on ? new Set(SYSTEMS) : new Set(); this._applyVisibility(); }
  setDefaultSystems() { this.visible = new Set(SYSTEMS.filter((s) => !DEFAULT_HIDDEN.includes(s))); this._applyVisibility(); }
  _applyVisibility() {
    for (const m of this.meshes) m.visible = this.visible.has(m.userData.sys) || (!!this.selected && m.userData.id === this.selected);
    this.dirty = true;
  }

  setExplode(t) { this.explodeTarget = t; this.dirty = true; }
  setSkinOpacity(t) { this.skinOpacity = t; this._applyFocus(); }
  setAutoRotate(on) { if (this.controls.autoRotate !== on) { this.controls.autoRotate = on; this.emit('autorotate', on); } this.dirty = true; }

  setClip(mode, value = 0) { this.clip = { mode, value }; this._applyClip(); }
  _applyClip() {
    const { mode, value } = this.clip;
    const c = this.center || new THREE.Vector3();
    if (mode === 'sagittal') this.clipPlane.set(new THREE.Vector3(0, 0, 1), -(value * 0.32));
    else if (mode === 'transverse') this.clipPlane.set(new THREE.Vector3(-1, 0, 0), c.x + value * 0.9);
    else if (mode === 'dorsal') this.clipPlane.set(new THREE.Vector3(0, -1, 0), c.y + value * 0.4);
    const on = mode !== 'none';
    for (const m of this.meshes) {
      const mat = m.material;
      mat.clippingPlanes = on ? [this.clipPlane] : [];
      // show the inside of cut organs instead of an empty shell
      if (m.userData.kind !== 'skin') {
        const side = on ? THREE.DoubleSide : m.userData.baseSide;
        if (mat.side !== side) { mat.side = side; mat.needsUpdate = true; }
      }
    }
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
    if (!animate) { this.flight = null; this.controls.target.copy(target); this.camera.position.copy(pos); this.controls.update(); return; }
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
    const dist = Math.min(Math.max(r / Math.tan((this.camera.fov * Math.PI) / 360) * factor, 0.75), 5);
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
      m.material.uniforms.opacity.value = this.skinOpacity * (this._isDim(m.userData) ? 0.22 : 1) * (1 - this.explode * 0.85);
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
    let down = null;
    el.addEventListener('pointerdown', (e) => {
      if (!this.interactive) return;
      down = { x: e.clientX, y: e.clientY };
      if (this.controls.autoRotate) this.setAutoRotate(false);
    });
    el.addEventListener('pointerup', (e) => {
      if (!down || !this.interactive) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > 6) return;
      const hit = this._pick(e);
      if (hit) this.select(hit.object.userData.id, { point: hit.point, mesh: hit.object });
      else this.select(null);
    });
    el.addEventListener('pointermove', (e) => {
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
    const kept = (hits) => (this.clip.mode === 'none' ? hits : hits.filter((h) => this.clipPlane.distanceToPoint(h.point) >= 0));
    const solid = this.meshes.filter((m) => m.visible && m.userData.kind !== 'skin');
    // When focusing on a structure, faded neighbours must not steal the click.
    if (this.selected && this.focusMode) {
      const own = kept(this.ray.intersectObjects(solid.filter((m) => !this._isDim(m.userData)), false));
      if (own.length) return own[0];
    }
    const hits = kept(this.ray.intersectObjects(solid, false));
    if (hits.length) return hits[0];
    return kept(this.ray.intersectObjects(this.meshes.filter((m) => m.visible && m.userData.kind === 'skin'), false))[0] || null;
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

  _updateLabel() {
    if (!this.labelEl) return;
    if (!this.selected || !this.anchor || !this.container) { this.labelEl.hidden = true; this.leadEl.style.display = 'none'; return; }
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

  _updateCompass() {
    if (!this.compassEl) return;
    const inv = this.camera.matrixWorldInverse;
    const items = [];
    for (const a of AXES) {
      const d = a.v.clone().transformDirection(inv);
      items.push({ x: d.x, y: -d.y, z: d.z, label: a.pos, main: true }, { x: -d.x, y: d.y, z: -d.z, label: a.neg, main: false });
    }
    items.sort((p, q) => p.z - q.z);
    this.compassEl.innerHTML = items.map((it) => {
      const len = Math.hypot(it.x, it.y);
      const x = it.x * 30, y = it.y * 30, lx = it.x * 41, ly = it.y * 41;
      const op = 0.35 + 0.65 * Math.min(1, len);
      return `<g opacity="${op.toFixed(2)}" class="${it.main ? 'pos' : 'neg'}"><line x1="0" y1="0" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/><text x="${lx.toFixed(1)}" y="${(ly + 3.5).toFixed(1)}">${it.label}</text></g>`;
    }).join('');
  }

  _loop(now) {
    if (!this._running) return;
    requestAnimationFrame(this._loop);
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
    if (Math.abs(this.explode - this.explodeTarget) > 0.0005) {
      const k = 1 - Math.exp(-dt * 9);
      this.explode += (this.explodeTarget - this.explode) * k;
      if (Math.abs(this.explode - this.explodeTarget) <= 0.0005) this.explode = this.explodeTarget;
      for (const m of this.meshes) m.position.copy(m.userData.explode).multiplyScalar(this.explode);
      this._applySkin();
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
