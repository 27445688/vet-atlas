// Builds a schematic, topographically faithful dog or cat as a list of named parts.
// Every part carries a structure id that matches content/structures/<id>.yaml (checked by npm run check).
import * as THREE from 'three';
import { V, loft, blob, longBone, merge, both, tooth, lerp, clamp, spline1d } from './geo.js';
import { SPECIES } from './species.js';
import { addDetail } from './detail.js';

const Z = new THREE.Vector3(0, 0, 1);
const j3 = (a, s = 1) => V(a[0], a[1], s * a[2]);
const add3 = (p, x, y, z = 0) => p.clone().add(V(x, y, z));
const mix = (a, b, t) => a.clone().lerp(b, t);

export const COLORS = {
  bone: 0xe8dfcb, cart: 0xc9d6dc, skin: 0xb9a48f,
  heart: 0xb8322e, artery: 0xc73a33, vein: 0x3c5aa8,
  lung: 0xe3a1a4, trachea: 0xd9c6bd, diaphragm: 0xa44a3f,
  liver: 0x7b2f25, gall: 0x5f8a3a, stomach: 0xd8968a, intestine: 0xe0a98f, colon: 0xc98f78,
  pancreas: 0xe7c48e, spleen: 0x6e3156, kidney: 0x8e3a2f, adrenal: 0xd9a443,
  bladder: 0xe3cf7b, urethra: 0xd9b56a, repro: 0xd98aa0, gonad: 0xe8c9b0, mammary: 0xf0c7a8,
  brain: 0xe9b7ae, nerve: 0xf0c94a, thyroid: 0xb5543e, lymph: 0x7aa36a, eye: 0x2d2622, earcanal: 0xd8a48b,
  analsac: 0xb7785f, esophagus: 0xd59a8c,
};

export function buildAnimal(speciesKey = 'dog', sex = 'male') {
  const P = SPECIES[speciesKey];
  const isCat = speciesKey === 'cat';
  const k = isCat ? 0.78 : 1; // general organ size factor
  const parts = [];
  const add = (id, sys, geo, color, kind = 'organ') => { if (geo) parts.push({ id, sys, geo, color, kind }); };

  // ---------- Spine ----------
  const spineCurve = new THREE.CatmullRomCurve3(P.spine.map(([x, y]) => V(x, y, 0)), false, 'centripetal');
  const total = spineCurve.getLength();
  const list = [];
  P.vlen.C.forEach((l, i) => list.push(['C', i + 1, l]));
  for (let i = 0; i < P.counts.T; i++) list.push(['T', i + 1, P.vlen.T]);
  for (let i = 0; i < P.counts.L; i++) list.push(['L', i + 1, i === P.counts.L - 1 ? P.vlen.L * 0.85 : P.vlen.L]);
  for (let i = 0; i < P.counts.S; i++) list.push(['S', i + 1, P.vlen.S]);
  for (let i = 0; i < P.counts.Cd; i++) list.push(['Cd', i + 1, lerp(P.vlen.Cd0, P.vlen.Cd1, i / (P.counts.Cd - 1))]);
  const sum = list.reduce((a, b) => a + b[2], 0);
  let acc = 0;
  const verts = list.map(([reg, n, l]) => {
    const u0 = acc / sum; acc += l; const u1 = acc / sum;
    const u = (u0 + u1) / 2;
    const c = spineCurve.getPointAt(u);
    const T = spineCurve.getTangentAt(u).normalize();
    const D = new THREE.Vector3().crossVectors(T, Z).normalize();
    let rb;
    if (reg === 'Cd') rb = lerp(P.body.Cd0, P.body.Cd1, (n - 1) / (P.counts.Cd - 1));
    else rb = P.body[reg];
    return { name: reg + n, reg, n, u0, u1, u, c, T, D, rb, len: l * (total / sum) };
  });
  const V_ = Object.fromEntries(verts.map((v) => [v.name, v]));
  const vAt = (name, f = 0) => {
    const i = verts.findIndex((v) => v.name === name);
    const a = verts[i], b = verts[Math.min(i + 1, verts.length - 1)];
    return a.c.clone().lerp(b.c, f);
  };

  // spineY(x) for the thoraco-lumbo-sacral region
  const tbl = [];
  for (let u = V_.C7.u; u <= V_.S3.u1; u += 0.002) { const p = spineCurve.getPointAt(u); tbl.push([p.x, p.y]); }
  const spineY = (x) => {
    if (x >= tbl[0][0]) return tbl[0][1];
    for (let i = 1; i < tbl.length; i++) {
      if (x >= tbl[i][0]) { const f = (x - tbl[i][0]) / (tbl[i - 1][0] - tbl[i][0]); return lerp(tbl[i][1], tbl[i - 1][1], f); }
    }
    return tbl[tbl.length - 1][1];
  };

  const spineParts = { C: [], T: [], L: [], S: [], Cd: [] };
  for (const v of verts) {
    const g = [];
    const gap = v.len * 0.08;
    const a = spineCurve.getPointAt(Math.max(v.u0, 0) + (gap / total));
    const b = spineCurve.getPointAt(Math.min(v.u1 - gap / total, 1));
    g.push(longBone(a, b, v.rb * 0.86, v.rb, v.rb));
    const canal = v.rb * 0.62;
    if (v.reg !== 'Cd' || v.n <= 4) {
      // vertebral arch
      const tor = new THREE.TorusGeometry(canal + v.rb * 0.18, v.rb * 0.22, 6, 12, Math.PI);
      const X = new THREE.Vector3().crossVectors(v.D, v.T).normalize();
      const m = new THREE.Matrix4().makeBasis(X, v.D, v.T);
      m.setPosition(v.c.clone().addScaledVector(v.D, v.rb * 0.55));
      tor.applyMatrix4(m);
      g.push(tor);
    }
    // spinous process
    let h = 0, tilt = 0;
    if (v.reg === 'C') { h = v.n === 2 ? 0.028 : v.n === 1 ? 0 : v.n === 7 ? 0.03 : 0.012; tilt = v.n === 2 ? -0.6 : 0.2; }
    if (v.reg === 'T') { h = P.spinous[v.n - 1]; tilt = v.n <= 10 ? 0.62 - v.n * 0.06 : v.n === 11 ? 0 : -0.25; }
    if (v.reg === 'L') { h = (isCat ? 0.028 : 0.036) * (v.n === 7 ? 0.7 : 1); tilt = -0.42; }
    if (v.reg === 'S') { h = 0.016; tilt = 0.1; }
    if (v.reg === 'Cd' && v.n <= 3) { h = 0.008; tilt = 0.3; }
    if (h > 0) {
      const base = v.c.clone().addScaledVector(v.D, v.rb * 1.42);
      const dir = v.D.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(v.T, Math.sin(tilt));
      const tip = base.clone().addScaledVector(dir, h);
      g.push(loft([base, tip], { segments: 6, radial: 8, up: Z, rn: (t) => (0.0045 - t * 0.0015) * (isCat ? 0.8 : 1), rb: (t) => Math.min(v.len * 0.32, 0.016) * (1 - t * 0.35) }));
    }
    // transverse processes / atlas wings / sacral wings
    let tp = 0, tpCran = 0, tpVen = 0, tpW = 0.008;
    if (v.reg === 'C') { tp = v.n === 1 ? 0.042 : v.n === 6 ? 0.026 : v.n === 2 ? 0.012 : 0.018; tpVen = 0.008; tpW = v.n === 1 ? 0.016 : 0.007; }
    if (v.reg === 'T') { tp = 0.012; }
    if (v.reg === 'L') { tp = (isCat ? 0.04 : 0.05) * (v.n === 1 ? 0.6 : 1); tpCran = 0.018; tpVen = 0.012; tpW = 0.008; }
    if (v.reg === 'S' && v.n === 1) { tp = 0.045; tpCran = 0.0; tpVen = -0.01; tpW = 0.02; }
    if (v.reg === 'Cd' && v.n <= 5) { tp = 0.016 - v.n * 0.002; }
    if (tp > 0) {
      for (const s of [1, -1]) {
        const base = v.c.clone().addScaledVector(Z, s * v.rb * 0.6);
        const tip = base.clone().addScaledVector(Z, s * tp).addScaledVector(v.T, -tpCran).addScaledVector(v.D, -tpVen);
        g.push(loft([base, tip], { segments: 5, radial: 8, up: v.D, rn: 0.0035 * (isCat ? 0.85 : 1), rb: (t) => tpW * (1 - t * 0.4) }));
      }
    }
    spineParts[v.reg].push(merge(g));
  }
  add('cervical', 'skeletal', merge(spineParts.C), COLORS.bone, 'bone');
  add('thoracic', 'skeletal', merge(spineParts.T), COLORS.bone, 'bone');
  add('lumbar', 'skeletal', merge(spineParts.L), COLORS.bone, 'bone');
  add('sacrum', 'skeletal', merge(spineParts.S), COLORS.bone, 'bone');
  add('caudal', 'skeletal', merge(spineParts.Cd), COLORS.bone, 'bone');

  // ---------- Sternum, ribs ----------
  const M = V(P.sternum.M[0], P.sternum.M[1]), X = V(P.sternum.X[0], P.sternum.X[1]), XT = V(P.sternum.tip[0], P.sternum.tip[1]);
  const beltF = spline1d(P.belly.map((b) => b[1]));
  const bellyY = (x) => {
    const b = P.belly;
    if (x >= b[0][0]) return b[0][1];
    for (let i = 1; i < b.length; i++) if (x >= b[i][0]) return lerp(b[i][1], b[i - 1][1], (x - b[i][0]) / (b[i - 1][0] - b[i][0]));
    return b[b.length - 1][1];
  };
  void beltF;
  const sternY = (x) => (x >= X.x ? lerp(X.y, M.y, clamp((x - X.x) / (M.x - X.x), 0, 1)) : bellyY(x));

  const ribBone = [], ribCart = [];
  const ribMidX = [];
  const ribInfo = [];
  for (let i = 0; i < 13; i++) {
    const v = V_['T' + (i + 1)];
    const Pd = v.c.clone().addScaledVector(v.D, 0.004);
    let tgt, thEnd, thBone;
    if (i < 9) { tgt = mix(M, X, i / 8); thEnd = Math.PI; thBone = Math.PI * 0.66; }
    else { const k2 = i - 8; tgt = add3(X, -k2 * 0.036, k2 * 0.03); thEnd = Math.PI * [0.9, 0.84, 0.77, 0.58][k2 - 1]; thBone = Math.PI * (i === 12 ? 0.52 : 0.6); }
    const yc = (Pd.y + tgt.y) / 2, bb = (Pd.y - tgt.y) / 2, a = P.ribW[i];
    const bow = (isCat ? 0.018 : 0.024) + i * (isCat ? 0.0035 : 0.0045);
    const pt = (th, s) => V(lerp(Pd.x, tgt.x, (1 - Math.cos(th)) / 2) - bow * Math.pow(Math.sin(th), 1.3), yc + bb * Math.cos(th), s * (0.012 + a * Math.pow(Math.sin(th), 0.78) * (1 + 0.06 * Math.cos(th))));
    ribMidX.push(lerp(Pd.x, tgt.x, 0.5));
    ribInfo.push({ Pd, tgt, a, fn: pt, thBone, thEnd });
    for (const s of [1, -1]) {
      const bonePts = [], cartPts = [];
      for (let j = 0; j <= 14; j++) bonePts.push(pt(lerp(0.06, thBone, j / 14), s));
      for (let j = 0; j <= 6; j++) cartPts.push(pt(lerp(thBone, thEnd, j / 6), s));
      const rr = (isCat ? 0.0058 : 0.0068);
      ribBone.push(loft(bonePts, { segments: 24, radial: 7, up: Z, rn: rr, rb: rr * 1.35, caps: true }));
      ribCart.push(loft(cartPts, { segments: 10, radial: 6, up: Z, r: rr * 0.8 }));
    }
  }
  add('ribs', 'skeletal', merge(ribBone), COLORS.bone, 'bone');
  add('ribs', 'skeletal', merge(ribCart), COLORS.cart, 'cart');
  const ster = [];
  const Mfront = add3(M, 0.035, 0.012);
  for (let i = 0; i < 8; i++) {
    const a = i === 0 ? Mfront : mix(M, X, (i - 0.5) / 8 + 0.0);
    const b = mix(M, X, (i + 0.5) / 8);
    ster.push(longBone(add3(a, -0.003, 0), add3(b, 0.003, 0), (isCat ? 0.0075 : 0.0095), 0.012 * k, 0.012 * k));
  }
  add('sternum', 'skeletal', merge(ster), COLORS.bone, 'bone');
  add('sternum', 'skeletal', loft([X, XT], { segments: 6, radial: 8, up: V(0, 1, 0), rn: 0.003, rb: (t) => 0.012 * (1 - t * 0.3) * k }), COLORS.cart, 'cart');

  const halfW = (x) => {
    if (x >= ribMidX[0]) return P.ribW[0] * 0.9;
    for (let i = 1; i < 13; i++) if (x >= ribMidX[i]) return lerp(P.ribW[i], P.ribW[i - 1], (x - ribMidX[i]) / (ribMidX[i - 1] - ribMidX[i]));
    return P.ribW[12] * (1 - clamp((ribMidX[12] - x) * 0.6, 0, 0.25));
  };
  const thoraxZmax = (x, y) => {
    const top = spineY(x) - 0.02, bot = sternY(x) + 0.008;
    const yc = (top + bot) / 2, b = (top - bot) / 2;
    const q = (y - yc) / b;
    return halfW(x) * 0.92 * Math.sqrt(Math.max(0, 1 - q * q * 0.85));
  };

  // ---------- Diaphragm ----------
  const xT13 = V_.T13.c.x;
  const dTop = spineY(xT13) - 0.028, dBot = X.y + 0.006;
  const yA = lerp(dBot, dTop, 0.46);
  const xA = ribMidX[isCat ? 7 : 6];
  const aD = P.ribW[10] * 0.9;
  const xRim = (y) => lerp(X.x - 0.005, xT13 - 0.02, clamp((y - dBot) / (dTop - dBot), 0, 1));
  const xDia = (y, z) => {
    const dy = (y - yA) / (y > yA ? dTop - yA : yA - dBot), dz = z / aD;
    const s = Math.min(1, Math.hypot(dy, dz));
    return lerp(xA, xRim(y), Math.pow(s, 1.7));
  };
  {
    const pos = [], idx = [];
    const NS = 22, NT = 48;
    for (let i = 0; i <= NS; i++) {
      const s = i / NS;
      for (let j = 0; j <= NT; j++) {
        const th = (j / NT) * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
        const y = yA + s * c * (c > 0 ? dTop - yA : yA - dBot), z = s * aD * sn;
        pos.push(xDia(y, z), y, z);
      }
    }
    for (let i = 0; i < NS; i++) for (let j = 0; j < NT; j++) {
      const a = i * (NT + 1) + j, b = a + NT + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.setIndex(idx); g.computeVertexNormals();
    add('diaphragm', 'respiratory', g, COLORS.diaphragm, 'membrane');
  }

  // ---------- Head ----------
  const H = P.head;
  const atlas = V_.C1.c;
  const Hd = V(Math.cos(H.pitch), Math.sin(H.pitch), 0), Hv = V(-Math.sin(H.pitch), Math.cos(H.pitch), 0);
  const O = atlas.clone().addScaledVector(Hd, isCat ? 0.025 : 0.03).addScaledVector(Hv, 0.012);
  const hp = (u, v, w = 0) => O.clone().addScaledVector(Hd, u).addScaledVector(Hv, v).addScaledVector(Z, w);
  const rotBlob = (c, r, deform, seg) => { const g = blob(V(0, 0, 0), r, deform, seg); g.rotateZ(H.pitch); g.translate(c.x, c.y, c.z); return g; };

  {
    const g = [];
    const cr = H.cranium;
    g.push(rotBlob(hp(cr.u, cr.v), cr.r, (u, out) => { if (u.y < -0.2) out.y *= 0.85; if (u.x < -0.6 && !isCat) out.y *= 0.95; }));
    if (!isCat) g.push(loft([hp(cr.u - cr.r[0] * 0.95, cr.v + 0.03), hp(cr.u - 0.02, cr.v + cr.r[1] + 0.004), hp(cr.u + 0.05, cr.v + cr.r[1] - 0.005)], { segments: 12, radial: 6, rn: 0.006, rb: 0.003, up: Hv }));
    // muzzle
    const mz = H.muzzle;
    g.push(loft(mz.map((m) => hp(m[0], m[1])), { segments: 18, radial: 14, up: Hv, rn: spline1d(mz.map((m) => m[2])), rb: spline1d(mz.map((m) => m[3])), uniform: true }));
    // zygomatic arches
    for (const s of [1, -1]) {
      g.push(loft([hp(0.06 * (isCat ? 0.8 : 1), -0.03, s * (H.zyg - 0.02)), hp(cr.u + 0.03, -0.022, s * H.zyg), hp(H.eye.u + 0.01, -0.008, s * (H.zyg - 0.022))], { segments: 12, radial: 7, up: Hv, rn: 0.009 * k, rb: 0.005 }));
    }
    add('skull', 'skeletal', merge(g), COLORS.bone, 'bone');

    // mandible
    const J = H.jaw;
    const mand = both((s) => merge([
      loft([hp(J.angle[0], J.angle[1], s * J.tmj[2]), hp(lerp(J.angle[0], J.tip[0], 0.4), J.tip[1] - 0.006, s * lerp(J.tmj[2], J.tip[2], 0.38)), hp(J.tip[0], J.tip[1], s * J.tip[2])], { segments: 18, radial: 8, up: Hv, rn: (t) => lerp(0.017, 0.012, t) * k, rb: 0.0065 * k }),
      loft([hp(J.angle[0], J.angle[1], s * J.tmj[2]), hp(J.tmj[0], J.tmj[1], s * J.tmj[2]), hp(J.coronoid[0], J.coronoid[1], s * (J.tmj[2] - 0.004))], { segments: 10, radial: 7, up: Z, rn: 0.005, rb: 0.012 * k }),
    ]));
    add('mandible', 'skeletal', mand, COLORS.bone, 'bone');

    // teeth
    const tg = [];
    const front = mz[mz.length - 1][0] + 0.004;
    const back = isCat ? 0.11 : 0.19;
    const wBack = isCat ? 0.036 : 0.044;
    const upV = mz[mz.length - 1][1] - mz[mz.length - 1][2] * 0.8;
    const loV = J.tip[1] + 0.008;
    const place = (types, up) => {
      const nCheek = types.filter((t) => !['I', 'C'].includes(t)).length;
      let ci = 0;
      types.forEach((t, i) => {
        let u, w;
        if (t === 'I') { u = front - i * 0.004 - (up ? 0 : 0.006); w = 0.006 + i * 0.0075; }
        else if (t === 'C') { u = front - (isCat ? 0.018 : 0.03); w = isCat ? 0.02 : 0.025; }
        else { const f = (ci + 0.5) / nCheek; ci++; u = lerp(front - (isCat ? 0.04 : 0.065), back, f); w = lerp(isCat ? 0.024 : 0.027, wBack, f); }
        const len = { I: 0.011, C: isCat ? 0.026 : 0.032, P: 0.012, P4: 0.016, M1: 0.015, M: 0.01 }[t] * (isCat ? 0.85 : 1);
        const r = { I: 0.003, C: isCat ? 0.0048 : 0.0062, P: 0.0048, P4: 0.0072, M1: 0.0072, M: 0.0058 }[t] * (isCat ? 0.85 : 1);
        for (const s of [1, -1]) {
          const vBase = up ? upV + lerp(0.0, 0.02, clamp((front - u) / (front - back), 0, 1)) * (isCat ? 0.4 : 1) : loV + lerp(0, 0.008, clamp((front - u) / (front - back), 0, 1));
          const base = hp(u, vBase, s * w);
          const dir = up ? Hv.clone().negate().addScaledVector(Z, s * 0.15).normalize() : Hv.clone().addScaledVector(Z, s * 0.1).normalize();
          tg.push(tooth(base, dir, len, r));
        }
      });
    };
    place(H.teeth.upper, true);
    place(H.teeth.lower, false);
    add('teeth', 'digestive', merge(tg), 0xf3eee2, 'bone');

    // brain
    const brain = [];
    brain.push(rotBlob(hp(cr.u - 0.004, cr.v + 0.006), [cr.r[0] * 0.8, cr.r[1] * 0.78, cr.r[2] * 0.8], (u, out) => {
      const n = Math.sin(u.x * 23) * Math.sin(u.y * 19 + 1.3) * Math.sin(u.z * 21 + 0.4);
      out.multiplyScalar(1 + n * 0.035);
      if (u.y < -0.3) out.y *= 0.9;
    }, { w: 56, h: 40 }));
    brain.push(rotBlob(hp(cr.u - cr.r[0] * 0.7, cr.v - 0.006), [cr.r[0] * 0.26, cr.r[1] * 0.42, cr.r[2] * 0.5], (u, out) => out.multiplyScalar(1 + 0.04 * Math.sin(u.y * 40))));
    brain.push(loft([hp(cr.u - cr.r[0] * 0.55, cr.v - cr.r[1] * 0.45), hp(-0.005, 0.0), atlas.clone().addScaledVector(V_.C1.D, V_.C1.rb + 0.008)], { segments: 10, radial: 10, r: (t) => lerp(0.016, 0.0085, t) * k }));
    add('cerebrum', 'nervous', brain[0], COLORS.brain);
    add('cerebellum', 'nervous', brain[1], 0xd9a097);
    add('brainstem', 'nervous', brain[2], 0xe2c2a8);
    add('pituitary', 'endocrine', rotBlob(hp(cr.u + 0.004, cr.v - cr.r[1] * 0.66), [0.009 * k, 0.006 * k, 0.008 * k]), 0xc77b4a);

    // eyes
    add('eye', 'sensory', both((s) => blob(hp(H.eye.u, H.eye.v, s * H.eye.w), [H.eye.r, H.eye.r, H.eye.r])), COLORS.eye);

    // external ear canal (vertical + horizontal canal)
    const E = H.ear.base;
    add('earCanal', 'sensory', both((s) => loft([
      hp(E[0] + 0.004, E[1] - 0.006, s * (E[2] + 0.004)),
      hp(E[0] + 0.007, E[1] * 0.45, s * (E[2] + 0.012)),
      hp(E[0] + 0.012, -0.012, s * (E[2] + 0.006)),
      hp(E[0] + 0.016, -0.02, s * (E[2] - 0.012)),
      hp(E[0] + 0.017, -0.022, s * (E[2] - 0.026)),
    ], { segments: 24, radial: 10, r: (t) => lerp(0.013, 0.0055, Math.pow(t, 0.7)) * k })), COLORS.earcanal);

    // mandibular lymph nodes (collected below)
    parts._mandLN = both((s) => blob(hp(J.angle[0] + 0.035, J.angle[1] - 0.03, s * (J.tmj[2] - 0.006)), [0.012 * k, 0.008 * k, 0.008 * k]));
  }

  // ---------- Neck: larynx, trachea, oesophagus, thyroid ----------
  const C2 = V_.C2, C6 = V_.C6;
  const larynx = C2.c.clone().addScaledVector(C2.D, isCat ? -0.058 : -0.072).add(V(0.012, 0, 0));
  add('larynx', 'respiratory', merge([
    blob(larynx, [0.028 * k, 0.02 * k, 0.019 * k], (u, out) => { if (u.y > 0.5) out.y *= 0.8; }),
    loft([add3(larynx, 0.02 * k, 0.015 * k), add3(larynx, 0.035 * k, 0.03 * k)], { segments: 4, radial: 8, up: Z, rn: 0.003, rb: 0.009 * k }),
  ]), COLORS.trachea);

  const carina = V(lerp(V_.T4.c.x, V_.T5.c.x, 0.6), 0, 0);
  carina.y = lerp(spineY(carina.x), sternY(carina.x), 0.36);
  const tracheaPts = [add3(larynx, -0.02 * k, -0.004)];
  for (const name of ['C3', 'C4', 'C5', 'C6', 'C7']) { const v = V_[name]; tracheaPts.push(v.c.clone().addScaledVector(v.D, -(isCat ? 0.062 : 0.078))); }
  tracheaPts.push(V(V_.T1.c.x - 0.01, lerp(V_.T1.c.y, M.y, 0.52), 0));
  tracheaPts.push(V(lerp(V_.T2.c.x, carina.x, 0.5), lerp(V_.T3.c.y - 0.06, carina.y, 0.6), 0));
  tracheaPts.push(carina);
  const trR = (isCat ? 0.011 : 0.0155);
  const trachea = loft(tracheaPts, { segments: 120, radial: 12, r: (t) => trR * (1 + 0.07 * Math.sin(t * Math.PI * 2 * 36)) });
  const bronchi = both((s) => loft([carina, add3(carina, -0.03, -0.006, s * 0.022), add3(carina, -0.075, -0.012, s * 0.045)], { segments: 10, radial: 8, r: (t) => trR * lerp(0.72, 0.45, t) }));
  add('trachea', 'respiratory', merge([trachea, bronchi]), COLORS.trachea);
  const trCurve = new THREE.CatmullRomCurve3(tracheaPts, false, 'centripetal');
  {
    const tA = trCurve.getPointAt(0.1), tB = trCurve.getPointAt(0.18);
    add('thyroid', 'endocrine', both((s) => loft([add3(tA, 0, 0, s * trR * 1.25), add3(tB, 0, 0, s * trR * 1.25)], { segments: 8, radial: 10, r: (t) => 0.0065 * k * Math.pow(Math.sin(Math.PI * t), 0.6) + 0.0005 })), COLORS.thyroid);
  }

  // ---------- Heart & great vessels ----------
  const HP = P.heart;
  const hx = lerp(ribMidX[2], ribMidX[5], 0.52);
  const Hc = V(hx, lerp(sternY(hx), spineY(hx) - 0.03, isCat ? 0.4 : 0.37), -0.012);
  const hRot = new THREE.Matrix4().makeRotationY(HP.yaw).multiply(new THREE.Matrix4().makeRotationZ(HP.tilt));
  const hLocal = (x, y, z) => V(x, y, z).applyMatrix4(hRot).add(Hc);
  {
    const g = blob(V(0, 0, 0), [HP.short, HP.long, HP.width], (u, out) => {
      if (u.y < 0) { const kk = 1 + 0.45 * u.y; out.x *= kk; out.z *= kk; }
      if (u.y > 0.55) out.y *= 0.92;
    }, { w: 48, h: 32 });
    g.applyMatrix4(hRot); g.translate(Hc.x, Hc.y, Hc.z);
    add('heart', 'cardiovascular', g, COLORS.heart);
    // atria and auricles (darker), base of the heart
    const atria = merge([
      blob(V(HP.short * 0.28, HP.long * 0.66, HP.width * 0.5), [HP.short * 0.46, HP.long * 0.27, HP.width * 0.42]),
      blob(V(-HP.short * 0.36, HP.long * 0.64, -HP.width * 0.28), [HP.short * 0.46, HP.long * 0.27, HP.width * 0.44]),
      blob(V(HP.short * 0.78, HP.long * 0.58, HP.width * 0.38), [HP.short * 0.3, HP.long * 0.17, HP.width * 0.28], (u, out) => { out.multiplyScalar(1 + 0.08 * Math.sin(u.x * 18)); }),
      blob(V(HP.short * 0.12, HP.long * 0.56, -HP.width * 0.86), [HP.short * 0.34, HP.long * 0.17, HP.width * 0.24], (u, out) => { out.multiplyScalar(1 + 0.08 * Math.sin(u.y * 18)); }),
    ]);
    atria.applyMatrix4(hRot); atria.translate(Hc.x, Hc.y, Hc.z);
    add('heart', 'cardiovascular', atria, 0x9b2a29);
  }
  const hBase = hLocal(0, HP.long * 0.82, 0);
  const xL6 = V_.L6.c.x, xL7 = V_.L7.c.x;
  const A_ = j3(P.hind.A, 1), S_ = j3(P.hind.S, 1), Hk = j3(P.hind.H, 1);
  {
    const pts = [hBase, add3(hBase, 0.015, 0.04, -0.004), V(hBase.x - 0.012, spineY(hBase.x) - 0.035, -0.014), V(hBase.x - 0.07, spineY(hBase.x - 0.07) - 0.03, -0.01)];
    for (const x of [V_.T10.c.x, V_.L1.c.x, V_.L3.c.x, V_.L5.c.x]) pts.push(V(x, spineY(x) - V_.L3.rb - 0.014, -0.007));
    const bif = V(xL6, spineY(xL6) - V_.L6.rb - 0.014, 0);
    pts.push(bif);
    const aR = isCat ? 0.0085 : 0.0125;
    const g = [loft(pts, { segments: 90, radial: 10, r: (t) => aR * lerp(1.15, 0.72, t) })];
    g.push(both((s) => loft([bif, add3(bif, -0.04, -0.03, s * 0.03), V(A_.x + 0.02, A_.y - 0.05, s * 0.052)], { segments: 16, radial: 8, r: aR * 0.55 })));
    // internal iliac arteries into the pelvis
    g.push(both((s) => loft([add3(bif, -0.01, 0, 0), add3(bif, -0.05, -0.006, s * 0.016), V(A_.x - 0.02, A_.y + 0.0, s * 0.03)], { segments: 12, radial: 6, r: aR * 0.32 })));
    add('aorta', 'cardiovascular', merge(g), COLORS.artery);
  }
  {
    const ra = hLocal(HP.short * 0.25, HP.long * 0.35, HP.width * 0.7);
    const yv = lerp(dBot, dTop, 0.56);
    const dPt = V(xDia(yv, 0.02), yv, 0.02);
    const pts = [ra, add3(ra, -0.05, 0.01, 0.01), add3(dPt, 0.03, 0, 0), dPt, add3(dPt, -0.06, 0.02, 0.002)];
    for (const x of [V_.L1.c.x, V_.L3.c.x, V_.L5.c.x]) pts.push(V(x, spineY(x) - V_.L3.rb - 0.018, 0.016));
    const bif = V(xL7, spineY(xL7) - V_.L7.rb - 0.018, 0.008);
    pts.push(bif);
    const vR = isCat ? 0.009 : 0.0135;
    const g = [loft(pts, { segments: 80, radial: 10, r: vR })];
    g.push(both((s) => loft([bif, add3(bif, -0.04, -0.035, s * 0.03), V(A_.x + 0.015, A_.y - 0.06, s * 0.058)], { segments: 16, radial: 8, r: vR * 0.6 })));
    // hepatic veins entering the caudal vena cava just behind the diaphragm
    g.push(merge([-0.05, 0.0, 0.05].map((dz) => loft([add3(dPt, -0.02, 0.0, 0), add3(dPt, -0.05, -0.03 - Math.abs(dz) * 0.3, dz)], { segments: 8, radial: 6, r: vR * 0.45 }))));
    // cranial vena cava
    const inlet = V(M.x + 0.02, lerp(M.y, V_.T1.c.y, 0.38), 0.01);
    g.push(loft([ra, add3(ra, 0.04, 0.02, 0.0), add3(hBase, 0.07, 0.01, 0.012), inlet], { segments: 20, radial: 9, r: vR * 0.9 }));
    add('venaCava', 'cardiovascular', merge(g), COLORS.vein);
    // jugulars
    const J = H.jaw;
    add('jugular', 'cardiovascular', both((s) => {
      const pts2 = [add3(inlet, 0, 0, s * 0.012), add3(inlet, 0.04, 0.03, s * 0.04)];
      for (const name of ['C6', 'C5', 'C4', 'C3']) { const v = V_[name]; pts2.push(v.c.clone().addScaledVector(v.D, -(isCat ? 0.065 : 0.085)).add(V(0, 0, s * (isCat ? 0.045 : 0.058)))); }
      pts2.push(hp(J.angle[0] + 0.02, J.angle[1] - 0.012, s * (J.tmj[2] - 0.006)));
      pts2.push(hp(J.angle[0] + 0.075, J.angle[1] - 0.018, s * (J.tmj[2] - 0.018)));
      return loft(pts2, { segments: 40, radial: 8, r: (isCat ? 0.0052 : 0.0072) });
    }), COLORS.vein);
  }

  // ---------- Lungs ----------
  const heartLocalInv = new THREE.Matrix4().copy(hRot).invert();
  const thX0 = M.x - 0.01, thX1 = xT13;
  const conformLung = (s) => (u, out) => {
    // out is local; caller adds center later -> we work in world after translation, so use closure
  };
  void conformLung;
  const makeLobe = (s, fx, fy, rxF, ryF, rzF, zF = 0.55) => {
    const x = lerp(thX0, thX1, fx);
    const top = spineY(x) - 0.024, bot = sternY(x) + 0.01;
    const c = V(x, lerp(top, bot, fy), s * zF * halfW(x));
    const rx = rxF * (thX0 - thX1), ry = ryF * (top - bot), rz = rzF * halfW(x);
    const g = blob(c, [rx, ry, rz], null, { w: 40, h: 28 });
    const p = g.attributes.position, w = new THREE.Vector3(), lh = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      w.fromBufferAttribute(p, i);
      // heart avoidance
      lh.copy(w).sub(Hc).applyMatrix4(heartLocalInv);
      const q = Math.hypot(lh.x / HP.short, lh.y / HP.long, lh.z / HP.width);
      if (q < 1.1) { lh.multiplyScalar(1.1 / Math.max(q, 1e-3)); w.copy(lh.applyMatrix4(hRot).add(Hc)); }
      // diaphragm
      const xd = xDia(w.y, w.z) + 0.006;
      if (w.x < xd) w.x = xd;
      // vertical bounds
      w.y = clamp(w.y, sternY(w.x) + 0.008, spineY(w.x) - 0.022);
      // ribcage & mediastinum
      const zm = thoraxZmax(w.x, w.y) - 0.004;
      if (s > 0) w.z = clamp(w.z, 0.007, Math.max(zm, 0.008)); else w.z = clamp(w.z, -Math.max(zm, 0.008), -0.007);
      if (w.x > M.x + 0.04) w.x = M.x + 0.04;
      p.setXYZ(i, w.x, w.y, w.z);
    }
    g.computeVertexNormals();
    return g;
  };
  add('lungs', 'respiratory', merge([
    makeLobe(1, 0.16, 0.5, 0.15, 0.4, 0.62), makeLobe(1, 0.42, 0.68, 0.11, 0.28, 0.6), makeLobe(1, 0.7, 0.36, 0.3, 0.42, 0.68),
    makeLobe(1, 0.74, 0.66, 0.11, 0.2, 0.3, 0.12),
    makeLobe(-1, 0.16, 0.5, 0.15, 0.4, 0.62), makeLobe(-1, 0.4, 0.66, 0.11, 0.3, 0.6), makeLobe(-1, 0.7, 0.36, 0.3, 0.42, 0.68),
  ]), COLORS.lung);

  // ---------- Oesophagus ----------
  const cardiaY = lerp(dBot, dTop, 0.7);
  const cardia = V(xDia(cardiaY, -0.03) - 0.03 * k, cardiaY - 0.01, -0.03);
  {
    const pts = [add3(larynx, -0.005, 0.022 * k)];
    for (const name of ['C3', 'C5', 'C7']) { const v = V_[name]; pts.push(v.c.clone().addScaledVector(v.D, -(isCat ? 0.04 : 0.05)).add(V(0, 0, name === 'C7' ? -0.012 : -0.006))); }
    pts.push(V(V_.T2.c.x, spineY(V_.T2.c.x) - 0.045, -0.006));
    pts.push(V(carina.x, carina.y + trR * 1.7, -0.004));
    pts.push(V(lerp(carina.x, xA, 0.6), lerp(carina.y, cardiaY, 0.5) + 0.012, -0.006));
    pts.push(V(xDia(cardiaY + 0.004, -0.018) + 0.01, cardiaY + 0.004, -0.018));
    pts.push(cardia);
    add('esophagus', 'digestive', loft(pts, { segments: 100, radial: 10, up: V(0, 1, 0), rn: 0.0075 * k, rb: 0.0115 * k }), COLORS.esophagus);
  }

  // ---------- Abdomen ----------
  const xPel = A_.x + 0.075;
  const aw = (x) => (x > xT13 ? thoraxZmax(x, lerp(sternY(x), spineY(x), 0.5)) : lerp(halfW(xT13) * 0.92, P.ribW[12] * 0.82, clamp((xT13 - x) / (xT13 - xPel), 0, 1)));
  const yMid = (x, f = 0.5) => lerp(bellyY(x) + 0.012, spineY(x) - 0.04, f);
  const clampAbd = (w, margin = 0.008) => {
    w.y = clamp(w.y, bellyY(w.x) + margin, spineY(w.x) - 0.034);
    const zm = aw(w.x) - margin;
    w.z = clamp(w.z, -zm, zm);
  };

  // liver lobes
  {
    const lobes = isCat
      ? [[0.55, -0.62, 0.04, 0.1, 0.07], [0.42, -0.28, 0.038, 0.085, 0.05], [0.26, 0.02, 0.036, 0.075, 0.045], [0.4, 0.3, 0.038, 0.085, 0.05], [0.58, 0.58, 0.038, 0.085, 0.055], [0.8, 0.45, 0.05, 0.045, 0.035, 0.05]]
      : [[0.55, -0.62, 0.05, 0.11, 0.075], [0.42, -0.28, 0.046, 0.09, 0.055], [0.25, 0.02, 0.045, 0.08, 0.05], [0.38, 0.3, 0.046, 0.09, 0.055], [0.58, 0.58, 0.046, 0.09, 0.06], [0.8, 0.46, 0.06, 0.05, 0.04, 0.06]];
    const g = lobes.map(([fy, fz, rx, ry, rz, extra = 0]) => {
      const y = lerp(dBot, dTop, fy), z = fz * aD;
      const c = V(xDia(y, z) - rx * 0.85 - extra, y, z);
      const geo = blob(c, [rx, ry, rz], null, { w: 32, h: 22 });
      const p = geo.attributes.position, w = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        w.fromBufferAttribute(p, i);
        const xd = xDia(w.y, w.z) - 0.006;
        if (w.x > xd) w.x = xd;
        w.y = clamp(w.y, sternY(w.x) + 0.006, spineY(w.x) - 0.04);
        const zm = (w.x > xT13 ? thoraxZmax(w.x, w.y) : aw(w.x)) - 0.006;
        w.z = clamp(w.z, -zm, zm);
        p.setXYZ(i, w.x, w.y, w.z);
      }
      geo.computeVertexNormals();
      return geo;
    });
    add('liver', 'digestive', merge(g), COLORS.liver);
    const gy = lerp(dBot, dTop, 0.3), gz = 0.14 * aD;
    add('gallbladder', 'digestive', blob(V(xDia(gy, gz) - 0.05 * k, gy, gz), [0.022 * k, 0.016 * k, 0.015 * k], (u, out) => { if (u.x > 0) out.x *= 0.7; }), COLORS.gall);
  }

  const jejPts = [], spleenPts = [];
  // stomach
  const AW = aw(cardia.x - 0.06);
  const stomachPts = [
    cardia,
    V(cardia.x - 0.012, cardia.y + 0.012, -0.5 * AW),
    V(cardia.x - 0.055 * k, cardia.y - 0.06 * k, -0.6 * AW),
    V(cardia.x - 0.085 * k, bellyY(cardia.x - 0.085) + 0.075 * k, -0.3 * AW),
    V(cardia.x - 0.09 * k, bellyY(cardia.x - 0.09) + 0.065 * k, 0.12 * AW),
    V(cardia.x - 0.068 * k, bellyY(cardia.x - 0.07) + 0.09 * k, 0.45 * AW),
    V(cardia.x - 0.035 * k, cardia.y - 0.07 * k, 0.55 * AW),
  ];
  const pylorus = stomachPts[stomachPts.length - 1];
  {
    const r = spline1d([0.022, 0.058, 0.064, 0.058, 0.048, 0.034, 0.018].map((x) => x * k));
    const g = loft(stomachPts, { segments: 70, radial: 18, r, uniform: true });
    const fundus = blob(V(cardia.x - 0.018, cardia.y + 0.0, -0.52 * AW), [0.045 * k, 0.05 * k, 0.05 * k]);
    const geo = merge([g, fundus]);
    const p = geo.attributes.position, w = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { w.fromBufferAttribute(p, i); const xd = xDia(w.y, w.z) - 0.006; if (w.x > xd) w.x = xd; clampAbd(w); p.setXYZ(i, w.x, w.y, w.z); }
    geo.computeVertexNormals();
    add('stomach', 'digestive', geo, COLORS.stomach);
  }

  // spleen
  {
    const sk = P.spleen;
    const pts = spleenPts;
    pts.push(V(cardia.x - 0.03, cardia.y + 0.005, -0.8 * AW), V(cardia.x - 0.085, yMid(cardia.x - 0.085, 0.55), -0.9 * AW), V(cardia.x - 0.115, bellyY(cardia.x - 0.115) + 0.05, -0.62 * AW));
    if (sk > 0.8) pts.push(V(cardia.x - 0.12, bellyY(cardia.x - 0.12) + 0.03, -0.18 * AW));
    const g = loft(pts, { segments: 40, radial: 14, up: (t) => V(0, -t, -(1 - t)).normalize(), rn: 0.009 * k, rb: (t) => 0.028 * k * Math.pow(Math.sin(Math.PI * clamp(t * 0.95 + 0.03, 0, 1)), 0.45) });
    add('spleen', 'lymphatic', g, COLORS.spleen);
  }

  // duodenum + jejunum + ileum = small intestine
  const icj = V(V_.L2.c.x - 0.01, yMid(V_.L2.c.x, 0.5), 0.28 * aw(V_.L2.c.x));
  {
    const xs = (n) => V_[n].c.x;
    const duo = [pylorus, V(pylorus.x - 0.005, pylorus.y + 0.012, 0.75 * aw(pylorus.x)),
      V(xs('L1'), yMid(xs('L1'), 0.55), 0.78 * aw(xs('L1'))), V(xs('L4'), yMid(xs('L4'), 0.55), 0.74 * aw(xs('L4'))),
      V(xs('L5') - 0.02, yMid(xs('L5'), 0.5), 0.45 * aw(xs('L5'))), V(xs('L4'), yMid(xs('L4'), 0.62), 0.02),
      V(xs('L2'), yMid(xs('L2'), 0.68), -0.18 * aw(xs('L2')))];
    const dj = duo[duo.length - 1];
    // jejunum coil
    const x0 = xs('L1') + 0.01, x1 = xs('L6') + 0.02;
    const jej = jejPts;
    const NJ = 34;
    for (let i = 1; i < NJ; i++) {
      const t = i / NJ;
      const fx = 0.5 + 0.46 * Math.sin(2 * Math.PI * 2.35 * t + 0.5);
      const x = lerp(x0, x1, fx);
      const fy = 0.5 + 0.45 * Math.sin(2 * Math.PI * 4.6 * t + 1.7);
      const y = bellyY(x) + 0.03 * k + fy * (0.13 * k);
      const z = (0.62 * Math.sin(2 * Math.PI * 3.3 * t + 0.2)) * aw(x);
      jej.push(V(x, y, z));
    }
    const pts = [...duo, ...jej, add3(icj, -0.03, -0.02, -0.02), icj];
    const g = loft(pts, { segments: 900, radial: 9, r: (t) => (t < 0.12 ? 0.0165 : 0.0145) * k, curveType: 'catmullrom' });
    const p = g.attributes.position, w = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { w.fromBufferAttribute(p, i); clampAbd(w, 0.006); p.setXYZ(i, w.x, w.y, w.z); }
    add('smallIntestine', 'digestive', g, COLORS.intestine);
    void dj;
  }
  // caecum
  {
    const s = isCat ? 0.55 : 1;
    add('cecum', 'digestive', loft([icj, add3(icj, -0.025 * s, -0.018 * s, 0.02 * s), add3(icj, -0.045 * s, 0.004 * s, 0.035 * s), add3(icj, -0.03 * s, 0.026 * s, 0.022 * s), add3(icj, -0.012 * s, 0.018 * s, 0.01 * s)], { segments: 30, radial: 10, r: (t) => lerp(0.015, 0.008, t) * k }), COLORS.colon);
  }
  // colon & rectum
  const anus = V(P.hind.A[0] - (isCat ? 0.118 : 0.122), P.hind.A[1] - 0.03, 0);
  {
    const tx = cardia.x - 0.14 * k;
    const pts = [icj, V(icj.x + 0.05, yMid(icj.x + 0.05, 0.62), 0.3 * aw(icj.x)), V(tx, yMid(tx, 0.66), 0.22 * aw(tx)), V(tx - 0.005, yMid(tx, 0.68), -0.3 * aw(tx)),
      V(V_.L3.c.x, yMid(V_.L3.c.x, 0.66), -0.48 * aw(V_.L3.c.x)), V(V_.L6.c.x, yMid(V_.L6.c.x, 0.62), -0.3 * aw(V_.L6.c.x)),
      V(xPel, spineY(xPel) - 0.07, -0.02), V(A_.x - 0.03, A_.y + 0.01, -0.004), add3(anus, 0.03, 0.006), anus];
    add('colon', 'digestive', loft(pts, { segments: 160, radial: 12, r: (t) => (t < 0.85 ? 0.0195 : lerp(0.0195, 0.012, (t - 0.85) / 0.15)) * k }), COLORS.colon);
  }
  add('analSacs', 'digestive', both((s) => blob(add3(anus, 0.014, -0.012, s * 0.02 * k), [0.011 * k, 0.01 * k, 0.01 * k])), COLORS.analsac);

  // pancreas
  {
    const pts = [V(V_.L3.c.x, yMid(V_.L3.c.x, 0.58), 0.55 * aw(V_.L3.c.x)), V(V_.L1.c.x, yMid(V_.L1.c.x, 0.6), 0.58 * aw(V_.L1.c.x)),
      add3(pylorus, -0.025, 0.004, -0.15 * AW), V(cardia.x - 0.1 * k, yMid(cardia.x - 0.1, 0.62), -0.1 * AW), V(cardia.x - 0.085 * k, spineY(cardia.x) - 0.075, -0.55 * AW)];
    add('pancreas', 'digestive', loft(pts, { segments: 60, radial: 10, up: V(0, 1, 0), rn: 0.007 * k, rb: (t) => 0.014 * k * (0.7 + 0.3 * Math.sin(Math.PI * t)) }), COLORS.pancreas);
  }

  // ---------- Urinary ----------
  const kid = {};
  {
    const g = [], ad = [];
    for (const [side, s] of [['right', 1], ['left', -1]]) {
      const [name, f] = P.kidney[side];
      const c0 = vAt(name, f);
      const v = V_[name];
      const c = V(c0.x, spineY(c0.x) - v.rb - (isCat ? 0.04 : 0.05), s * (isCat ? 0.05 : 0.058));
      kid[side] = c;
      const L = P.kidneyLen;
      g.push(blob(c, [L / 2, L * 0.27, L * 0.24], (u, out) => {
        const med = -s * u.z;
        if (med > 0.35) { const d = (med - 0.35) * Math.max(0, 1 - Math.abs(u.x) * 1.6) * Math.max(0, 1 - Math.abs(u.y) * 1.2); out.z += s * d * L * 0.3; }
      }, { w: 40, h: 28 }));
      ad.push(blob(add3(c, L * 0.42, 0.006, -s * 0.028), [0.014 * k, 0.006, 0.006]));
    }
    add('kidneys', 'urinary', merge(g), COLORS.kidney);
    add('adrenals', 'endocrine', merge(ad), COLORS.adrenal);
  }
  const BN = V(xPel + 0.02, bellyY(xPel) + 0.05 * k + 0.01, 0);
  const BC = V(BN.x + 0.085 * k, bellyY(BN.x + 0.085 * k) + 0.06 * k, 0);
  add('bladder', 'urinary', merge([
    blob(BC, [0.068 * k, 0.054 * k, 0.054 * k], (u, out) => { if (u.x < 0) out.x *= 1.15; }, { w: 36, h: 26 }),
    loft([add3(BC, -0.03 * k, -0.004), BN], { segments: 10, radial: 12, r: (t) => lerp(0.034, 0.009, t) * k }),
  ]), COLORS.bladder);
  add('ureters', 'urinary', merge([1, -1].map((s) => {
    const c = s > 0 ? kid.right : kid.left;
    return loft([add3(c, 0, 0, -s * 0.02), V(V_.L5.c.x, spineY(V_.L5.c.x) - 0.06, s * 0.03), V(BN.x + 0.04, BN.y + 0.035, s * 0.016), add3(BN, 0.012, 0.012, s * 0.006)], { segments: 40, radial: 6, r: 0.0028 });
  })), COLORS.bladder);

  // urethra & reproductive
  const ischArch = V(A_.x - 0.1, A_.y - 0.06, 0);
  if (sex === 'male') {
    if (!isCat) {
      const penisRoot = V(A_.x - 0.105, A_.y - 0.115, 0);
      add('urethra', 'urinary', loft([BN, add3(BN, -0.04, 0.0), V(A_.x - 0.03, A_.y - 0.075, 0), ischArch, penisRoot], { segments: 30, radial: 6, r: 0.0042 }), COLORS.urethra);
      const tipX = A_.x + 0.3;
      add('penis', 'reproductive', loft([penisRoot, V(A_.x - 0.07, A_.y - 0.2, 0), V(A_.x + 0.06, bellyY(A_.x + 0.06) - 0.06, 0), V(tipX, bellyY(tipX) - 0.065, 0)], { segments: 40, radial: 10, r: (t) => 0.012 * (t < 0.15 ? lerp(0.6, 1, t / 0.15) : 1) * (t > 0.85 ? lerp(1, 0.6, (t - 0.85) / 0.15) : 1) }), COLORS.repro);
      add('prostate', 'reproductive', blob(add3(BN, -0.03, 0.002), [0.024, 0.021, 0.024]), COLORS.gonad);
      const scr = V(A_.x + 0.035, A_.y - 0.27, 0);
      add('testes', 'reproductive', both((s) => merge([
        blob(add3(scr, 0, 0, s * 0.022), [0.024, 0.017, 0.016]),
        loft([add3(scr, 0.01, 0.015, s * 0.02), V(A_.x + 0.12, bellyY(A_.x + 0.12) + 0.004, s * 0.05), V(BN.x + 0.04, BN.y + 0.04, s * 0.03), add3(BN, -0.02, 0.012, s * 0.006)], { segments: 30, radial: 6, r: 0.003 }),
      ])), COLORS.gonad);
    } else {
      const tip = V(A_.x - 0.13, A_.y - 0.118, 0);
      add('urethra', 'urinary', loft([BN, add3(BN, -0.05, -0.002), V(A_.x - 0.03, A_.y - 0.068, 0), ischArch, add3(tip, 0.012, 0.014)], { segments: 30, radial: 6, r: (t) => lerp(0.0036, 0.0022, t) }), COLORS.urethra);
      add('penis', 'reproductive', loft([add3(tip, 0.016, 0.02), tip], { segments: 8, radial: 8, r: (t) => lerp(0.006, 0.004, t) }), COLORS.repro);
      add('prostate', 'reproductive', blob(V(A_.x + 0.0, A_.y - 0.062, 0), [0.011, 0.008, 0.01]), COLORS.gonad);
      const scr = add3(anus, 0.012, -0.058);
      add('testes', 'reproductive', both((s) => merge([
        blob(add3(scr, 0, 0, s * 0.013), [0.013, 0.01, 0.009]),
        loft([add3(scr, 0.004, 0.008, s * 0.012), V(A_.x + 0.02, A_.y - 0.12, s * 0.035), V(A_.x + 0.12, bellyY(A_.x + 0.12) + 0.006, s * 0.04), add3(BN, 0.01, 0.015, s * 0.005)], { segments: 30, radial: 6, r: 0.0022 }),
      ])), COLORS.gonad);
    }
  } else {
    const vest = V(A_.x - 0.085, A_.y - 0.058, 0);
    add('urethra', 'urinary', loft([BN, add3(BN, -0.04, 0.0), V(A_.x - 0.03, A_.y - 0.07, 0), vest], { segments: 20, radial: 6, r: 0.004 * k }), COLORS.urethra);
    const ovs = [];
    const uterus = [];
    const cervix = V(BN.x + 0.0, BN.y + 0.045 * k, 0);
    const body = V(BN.x + 0.07 * k, BC.y + 0.05 * k, 0);
    for (const [side, s] of [['right', 1], ['left', -1]]) {
      const c = kid[side];
      const ov = V(c.x - P.kidneyLen * 0.62, c.y - 0.008, s * (isCat ? 0.056 : 0.064));
      ovs.push(blob(ov, [0.013 * k, 0.009 * k, 0.009 * k]));
      uterus.push(loft([ov, V(lerp(ov.x, body.x, 0.45), lerp(ov.y, body.y, 0.6) - 0.02, s * 0.06 * k), V(lerp(ov.x, body.x, 0.8), body.y + 0.01, s * 0.03), body], { segments: 40, radial: 9, r: (t) => lerp(0.006, 0.011, t) * k }));
    }
    uterus.push(loft([body, add3(body, -0.04 * k, -0.01), cervix, V(A_.x - 0.03, A_.y - 0.045, 0), add3(anus, 0.016, -0.07 * k)], { segments: 40, radial: 10, r: (t) => (t < 0.4 ? 0.013 : 0.01) * k }));
    add('ovaries', 'reproductive', merge(ovs), COLORS.gonad);
    add('uterus', 'reproductive', merge(uterus), COLORS.repro);
  }

  // ---------- Nervous ----------
  {
    const endName = P.cordEnd;
    const uEnd = V_[endName].u;
    const pts = [];
    for (let i = 0; i <= 50; i++) {
      const u = lerp(V_.C1.u, uEnd, i / 50);
      const c = spineCurve.getPointAt(u), T = spineCurve.getTangentAt(u), D = new THREE.Vector3().crossVectors(T, Z).normalize();
      const v = verts.find((vv) => u >= vv.u0 && u <= vv.u1) || V_.C1;
      pts.push(c.addScaledVector(D, v.rb * 1.08));
    }
    const cordR = isCat ? 0.0062 : 0.0078;
    const uC6 = (V_.C6.u - V_.C1.u) / (uEnd - V_.C1.u), uL5 = (V_.L5.u - V_.C1.u) / (uEnd - V_.C1.u);
    const g = [loft(pts, { segments: 140, radial: 10, r: (t) => cordR * (1 + 0.22 * Math.exp(-(((t - uC6) / 0.05) ** 2)) + 0.18 * Math.exp(-(((t - uL5) / 0.04) ** 2))) * (t > 0.97 ? lerp(1, 0.35, (t - 0.97) / 0.03) : 1) })];
    const last = pts[pts.length - 1];
    for (const dz of [-0.004, 0, 0.004]) {
      const p2 = [last];
      for (const n of ['S2', 'S3', 'Cd2']) { const v = V_[n]; p2.push(v.c.clone().addScaledVector(v.D, v.rb * 1.05).add(V(0, 0, dz))); }
      g.push(loft(p2, { segments: 16, radial: 5, r: 0.0018 }));
    }
    add('spinalCord', 'nervous', merge(g), COLORS.nerve);
  }
  const F = P.fore, Hh = P.hind;
  add('brachialPlexus', 'nervous', both((s) => {
    const G = j3(F.G, s), E = j3(F.E, s), K = j3(F.K, s);
    return loft([V_.C7.c.clone().add(V(0, 0.01, s * 0.022)), add3(V_.T1.c, 0.03, -0.045, s * 0.065), V(G.x - 0.05, G.y - 0.07, s * (Math.abs(G.z) - 0.035)),
      mix(G, E, 0.55).add(V(-0.02, 0, 0)), add3(E, 0.008, 0.015, s * 0.02), mix(E, K, 0.5).add(V(0.018, 0, s * 0.012)), add3(K, 0.012, 0.01, s * 0.008)], { segments: 60, radial: 6, r: 0.0042 * k });
  }), COLORS.nerve);
  add('sciatic', 'nervous', both((s) => {
    const A = j3(Hh.A, s), S = j3(Hh.S, s), Hk2 = j3(Hh.H, s);
    return loft([V_.L7.c.clone().add(V(0, 0.0, s * 0.022)), add3(V_.S1.c, 0, -0.02, s * 0.04), V(A.x + 0.035, A.y + 0.05, s * 0.065), V(A.x - 0.045, A.y + 0.004, s * (Math.abs(A.z) + 0.018)),
      mix(A, S, 0.5).add(V(-0.07, 0, s * 0.012)), add3(S, -0.07, 0.05, 0), mix(S, Hk2, 0.45).add(V(-0.03, 0, 0))], { segments: 60, radial: 6, r: 0.0052 * k });
  }), COLORS.nerve);

  // ---------- Limb skeleton ----------
  const scap = [], hum = [], rau = [], manus = [], pelv = [], fem = [], pat = [], tib = [], pes = [], clav = [];
  const digits = (K, Pp, Tt, s, isHind) => {
    const g = [];
    const legZ = Pp.z;
    [-0.018, -0.006, 0.006, 0.018].forEach((dz, i) => {
      const spread = dz * k;
      const mid = i === 1 || i === 2;
      const a = V(K.x + (isHind ? -0.002 : 0.004), K.y - 0.014, legZ + spread * 0.6);
      const b = V(Pp.x + (mid ? 0.004 : 0), Pp.y, legZ + spread);
      g.push(longBone(a, b, 0.0042 * k, 0.006 * k, 0.0062 * k));
      const dl = mid ? 1 : 0.85;
      const p1 = add3(b, 0.022 * dl * k, -0.016 * k), p2 = add3(p1, 0.016 * dl * k, -0.007 * k), p3 = add3(p2, 0.014 * dl * k, -0.008 * k);
      g.push(longBone(b, p1, 0.0036 * k, 0.005 * k, 0.0048 * k));
      g.push(longBone(p1, p2, 0.0034 * k, 0.0046 * k, 0.0042 * k));
      g.push(loft([p2, p3], { segments: 6, radial: 7, r: (t) => 0.0045 * k * (1 - t * 0.85) }));
    });
    if (!isHind) {
      const a = V(K.x + 0.0, K.y - 0.02, legZ - s * 0.022);
      g.push(longBone(a, add3(a, 0.012, -0.034, -s * 0.004), 0.0032 * k, 0.0045 * k, 0.004 * k));
    }
    return g;
  };
  for (const s of [1, -1]) {
    const D = j3(F.D, s), G = j3(F.G, s), E = j3(F.E, s), K = j3(F.K, s), Pp = j3(F.P, s), Tt = j3(F.T, s);
    const G2 = add3(G, -0.012, 0.03);
    scap.push(loft([G2, mix(G2, D, 0.35), D], { segments: 20, radial: 12, up: Z, rn: 0.005 * k, rb: (t) => lerp(0.018, isCat ? 0.05 : 0.06, Math.pow(t, 0.9)) * (t > 0.9 ? lerp(1, 0.55, (t - 0.9) / 0.1) : 1) }));
    scap.push(loft([add3(G, 0.006, 0.022, s * 0.012), mix(G2, D, 0.5).add(V(0, 0, s * 0.012)), add3(D, -0.005, -0.01, s * 0.006)], { segments: 16, radial: 6, up: Z, rn: 0.009 * k, rb: 0.0025 }));
    scap.push(blob(add3(G, -0.004, 0.006), [0.017 * k, 0.017 * k, 0.015 * k]));
    hum.push(longBone(add3(G, -0.012, 0.0), add3(E, 0.002, 0.008), 0.0105 * k, 0.019 * k, 0.016 * k));
    hum.push(blob(add3(G, 0.016, 0.016, s * 0.004), [0.013 * k, 0.016 * k, 0.012 * k]));
    rau.push(longBone(add3(E, 0.008, -0.004, s * 0.003), add3(K, 0.006, 0.01), 0.0085 * k, 0.012 * k, 0.012 * k));
    rau.push(longBone(add3(E, -0.03, 0.036), add3(K, -0.01, 0.012, s * 0.004), 0.0058 * k, 0.012 * k, 0.006 * k));
    manus.push(blob(add3(K, 0, -0.002), [0.016 * k, 0.012 * k, 0.02 * k]));
    manus.push(...digits(K, Pp, Tt, s, false));
    if (isCat) clav.push(loft([V(G.x + 0.035, G.y + 0.03, s * (Math.abs(G.z) - 0.035)), V(G.x + 0.04, G.y + 0.0, s * (Math.abs(G.z) - 0.055))], { segments: 6, radial: 6, r: 0.0028 }));

    const W = j3(Hh.W, s), A = j3(Hh.A, s), S = j3(Hh.S, s), Hk2 = j3(Hh.H, s), Pp2 = j3(Hh.P, s), Tt2 = j3(Hh.T, s);
    const tuber = V(A.x - 0.12 * (isCat ? 0.85 : 1), A.y - 0.004, s * (Math.abs(A.z) - 0.018));
    pelv.push(loft([A, mix(A, W, 0.5).add(V(0, 0.006, -s * 0.004)), W], { segments: 16, radial: 12, up: Z, rn: 0.007 * k, rb: (t) => lerp(0.016, isCat ? 0.03 : 0.038, Math.pow(t, 1.2)) }));
    pelv.push(loft([A, mix(A, tuber, 0.5).add(V(0, -0.012, 0)), tuber], { segments: 14, radial: 9, up: V(0, 1, 0), rn: 0.007 * k, rb: 0.012 * k }));
    pelv.push(loft([add3(A, -0.004, -0.01), V(A.x - 0.035, A.y - 0.052, s * 0.012), V(A.x - 0.09, A.y - 0.048, s * 0.01), add3(tuber, 0.0, -0.01, -s * 0.006)], { segments: 18, radial: 8, r: 0.0065 * k }));
    pelv.push(blob(A, [0.02 * k, 0.02 * k, 0.012 * k]));
    fem.push(longBone(add3(A, 0.002, -0.004, s * 0.012), add3(S, 0.0, 0.012), 0.0105 * k, 0.017 * k, 0.017 * k));
    fem.push(blob(V(A.x - 0.006, A.y + 0.01, s * (Math.abs(A.z) + 0.022)), [0.014 * k, 0.016 * k, 0.012 * k]));
    pat.push(blob(add3(S, 0.026, 0.022), [0.01 * k, 0.016 * k, 0.01 * k]));
    tib.push(longBone(add3(S, 0.006, -0.006), add3(Hk2, 0.006, 0.01), 0.0098 * k, 0.017 * k, 0.012 * k));
    tib.push(longBone(add3(S, -0.012, -0.012, s * 0.012), add3(Hk2, -0.004, 0.006, s * 0.01), 0.0036 * k, 0.006 * k, 0.006 * k));
    pes.push(loft([add3(Hk2, 0.004, -0.004), add3(Hk2, -0.03, 0.022), add3(Hk2, -0.046, 0.034)], { segments: 10, radial: 8, r: (t) => lerp(0.012, 0.0095, t) * k }));
    pes.push(blob(add3(Hk2, 0.004, -0.008), [0.016 * k, 0.014 * k, 0.018 * k]));
    pes.push(...digits(add3(Hk2, 0.0, -0.01), Pp2, Tt2, s, true));
  }
  add('scapula', 'skeletal', merge(scap), COLORS.bone, 'bone');
  add('humerus', 'skeletal', merge(hum), COLORS.bone, 'bone');
  add('radiusUlna', 'skeletal', merge(rau), COLORS.bone, 'bone');
  add('manus', 'skeletal', merge(manus), COLORS.bone, 'bone');
  if (clav.length) add('clavicle', 'skeletal', merge(clav), COLORS.bone, 'bone');
  {
    // pubic symphysis bar across the midline
    const A = A_;
    pelv.push(loft([V(A.x - 0.035, A.y - 0.052, 0.012), V(A.x - 0.035, A.y - 0.054, -0.012)], { segments: 4, radial: 8, r: 0.007 * k }));
    pelv.push(loft([V(A.x - 0.09, A.y - 0.048, 0.01), V(A.x - 0.09, A.y - 0.05, -0.01)], { segments: 4, radial: 8, r: 0.007 * k }));
  }
  add('pelvis', 'skeletal', merge(pelv), COLORS.bone, 'bone');
  add('femur', 'skeletal', merge(fem), COLORS.bone, 'bone');
  add('patella', 'skeletal', merge(pat), COLORS.bone, 'bone');
  add('tibiaFibula', 'skeletal', merge(tib), COLORS.bone, 'bone');
  add('pes', 'skeletal', merge(pes), COLORS.bone, 'bone');

  // ---------- Superficial veins ----------
  add('cephalic', 'cardiovascular', both((s) => {
    const G = j3(F.G, s), E = j3(F.E, s), K = j3(F.K, s), Pp = j3(F.P, s);
    const o = s * 0.004;
    return loft([add3(Pp, -0.008, 0.026, o), add3(K, 0.026, 0.004, o), mix(K, E, 0.5).add(V(0.03, 0, o)), add3(E, 0.032, 0.012, s * 0.016), mix(E, G, 0.5).add(V(0.012, 0, s * 0.034)), add3(G, 0.03, 0.04, s * 0.01)], { segments: 50, radial: 6, r: 0.0042 * k });
  }), COLORS.vein);
  add('saphenous', 'cardiovascular', both((s) => {
    const A = j3(Hh.A, s), S = j3(Hh.S, s), Hk2 = j3(Hh.H, s);
    if (!isCat) return loft([add3(Hk2, 0.004, 0.016, s * 0.022), mix(Hk2, S, 0.42).add(V(-0.026, 0, s * 0.028)), add3(S, -0.06, 0.02, s * 0.022)], { segments: 30, radial: 6, r: 0.0042 });
    return loft([add3(Hk2, 0.01, 0.024, -s * 0.02), mix(Hk2, S, 0.5).add(V(0.0, 0, -s * 0.032)), mix(S, A, 0.45).add(V(0.02, 0, -s * 0.05)), add3(A, 0.04, -0.07, -s * 0.03)], { segments: 30, radial: 6, r: 0.0034 });
  }), COLORS.vein);

  // ---------- Lymph nodes ----------
  add('lymphNodes', 'lymphatic', merge([
    parts._mandLN,
    both((s) => { const G = j3(F.G, s); return blob(add3(G, 0.035, 0.085, s * 0.022), [0.014 * k, 0.01 * k, 0.009 * k]); }),
    both((s) => { const S = j3(Hh.S, s); return blob(add3(S, -0.07, 0.04, 0), [0.012 * k, 0.009 * k, 0.008 * k]); }),
    both((s) => blob(V(A_.x + 0.14, bellyY(A_.x + 0.14) - 0.02, s * 0.055), [0.012 * k, 0.006, 0.008 * k])),
  ]), COLORS.lymph);
  delete parts._mandLN;

  // ---------- Mammary glands ----------
  const trunkStations = P.trunk;
  const trunkBottom = (x) => {
    const t = trunkStations;
    if (x >= t[0][0]) return t[0][2];
    for (let i = 1; i < t.length; i++) if (x >= t[i][0]) return lerp(t[i][2], t[i - 1][2], (x - t[i][0]) / (t[i - 1][0] - t[i][0]));
    return t[t.length - 1][2];
  };
  if (sex === 'female') {
    const n = P.mammaryPairs;
    const x0 = ribMidX[isCat ? 4 : 3], x1 = A_.x + (isCat ? 0.16 : 0.13);
    const g = [];
    for (let i = 0; i < n; i++) {
      const x = lerp(x0, x1, i / (n - 1));
      for (const s of [1, -1]) {
        const c = V(x, trunkBottom(x) + 0.012, s * 0.05 * (isCat ? 0.9 : 1));
        g.push(blob(c, [0.03 * k, 0.008, 0.026 * k]));
        g.push(blob(add3(c, 0, -0.009, 0), [0.004, 0.006, 0.004]));
      }
    }
    add('mammary', 'reproductive', merge(g), COLORS.mammary);
  }

  // ---------- Detailed vessels, nerves, muscles, head organs ----------
  addDetail({
    P, isCat, k, sex, add, COLORS, V_, verts, spineCurve, spineY, sternY, bellyY, halfW, aw, yMid, thoraxZmax,
    M, X, xT13, xDia, dTop, dBot, yA, aD, hp, H, Hd, Hv, atlas, larynx, tracheaPts, trCurve, carina, trR,
    Hc, hRot, HP, hBase, hLocal, ribInfo, ribMidX, cardia, stomachPts, pylorus, AW, jejPts, spleenPts, icj, kid,
    BN, BC, A_, S_, anus, xPel, F, Hh, j3, add3, mix, trunkBottom,
  });

  // ---------- Skin (ghost shell) ----------
  {
    const g = [];
    const ts = trunkStations;
    g.push(loft(ts.map(([x, top, bot]) => V(x, (top + bot) / 2, 0)), { segments: 90, radial: 28, uniform: true, rn: spline1d(ts.map((t) => (t[1] - t[2]) / 2)), rb: spline1d(ts.map((t) => t[3])) }));
    // neck
    const neck = [];
    for (const n of ['T2', 'C7', 'C5', 'C3', 'C1']) { const v = V_[n]; neck.push(v.c.clone().addScaledVector(v.D, -(isCat ? 0.03 : 0.04))); }
    neck.push(hp(0.02, -0.035));
    g.push(loft(neck, { segments: 30, radial: 24, uniform: true, rn: spline1d((isCat ? [0.13, 0.108, 0.092, 0.084, 0.078, 0.072] : [0.165, 0.138, 0.118, 0.108, 0.1, 0.09])), rb: spline1d(isCat ? [0.12, 0.085, 0.07, 0.066, 0.064, 0.064] : [0.14, 0.095, 0.08, 0.075, 0.072, 0.07]) }));
    // head
    const hs = H.skin;
    g.push(loft(hs.map((h) => hp(h[0], h[3])), { segments: 40, radial: 28, uniform: true, up: Hv, rn: spline1d(hs.map((h) => h[1])), rb: spline1d(hs.map((h) => h[2])) }));
    // tail
    const tailPts = [];
    for (let i = 0; i <= 24; i++) tailPts.push(spineCurve.getPointAt(lerp(V_.Cd1.u0 - 0.01, 1, i / 24)));
    g.push(loft(tailPts, { segments: 60, radial: 14, r: (t) => lerp(P.tail[0], P.tail[1], Math.pow(t, 0.8)) * (t > 0.96 ? lerp(1, 0.3, (t - 0.96) / 0.04) : 1) }));
    // legs
    for (const s of [1, -1]) {
      const G = j3(F.G, s), E = j3(F.E, s), K = j3(F.K, s), Pp = j3(F.P, s), Tt = j3(F.T, s);
      const fl = [add3(G, -0.03, 0.07), add3(G, 0.005, -0.01), add3(E, 0.0, 0.0), mix(E, K, 0.5), add3(K, 0.0, 0.01), mix(K, Pp, 0.5), add3(Pp, 0.008, 0.012), add3(Tt, -0.002, 0.012)];
      const fk = isCat ? 0.82 : 1;
      g.push(loft(fl, { segments: 60, radial: 18, up: Z, uniform: true, rn: spline1d([0.075, 0.068, 0.05, 0.036, 0.025, 0.023, 0.034, 0.014].map((x) => x * fk)), rb: spline1d([0.1, 0.085, 0.058, 0.04, 0.028, 0.025, 0.024, 0.012].map((x) => x * fk)) }));
      const A = j3(Hh.A, s), S = j3(Hh.S, s), Hk2 = j3(Hh.H, s), Pp2 = j3(Hh.P, s), Tt2 = j3(Hh.T, s);
      const hl = [add3(A, 0.06, 0.08), add3(A, -0.005, -0.02), mix(A, S, 0.55).add(V(-0.025, 0, 0)), add3(S, -0.012, 0.0), mix(S, Hk2, 0.5).add(V(-0.012, 0, 0)), add3(Hk2, -0.01, 0.012), mix(Hk2, Pp2, 0.5), add3(Pp2, 0.008, 0.012), add3(Tt2, -0.002, 0.012)];
      g.push(loft(hl, { segments: 70, radial: 18, up: Z, uniform: true, rn: spline1d([0.1, 0.095, 0.075, 0.048, 0.034, 0.026, 0.022, 0.033, 0.014].map((x) => x * fk)), rb: spline1d([0.13, 0.125, 0.092, 0.055, 0.04, 0.03, 0.024, 0.024, 0.012].map((x) => x * fk)) }));
      // ears
      const ear = H.ear;
      const base = hp(ear.base[0], ear.base[1], s * ear.base[2]);
      const tip = hp(ear.tip[0], ear.tip[1], s * ear.tip[2]);
      const mid = ear.mid ? hp(ear.mid[0], ear.mid[1], s * ear.mid[2]) : hp(lerp(ear.base[0], ear.tip[0], 0.5) - 0.01, lerp(ear.base[1], ear.tip[1], 0.62), s * lerp(ear.base[2], ear.tip[2], 0.5));
      const earUp = ear.drop ? Z.clone().multiplyScalar(s) : Hd.clone().multiplyScalar(0.75).addScaledVector(Z, s * 0.65).normalize();
      g.push(loft([base, mid, tip], { segments: 20, radial: 12, up: earUp, rn: (t) => 0.007 * (1 - t * 0.6), rb: (t) => ear.width * (ear.drop ? Math.pow(Math.sin(Math.PI * Math.min(0.15 + t * 0.85, 1)), 0.5) * 0.95 + 0.004 : Math.pow(1 - t, 0.75) + 0.002 / ear.width) }));
    }
    // nose
    const tipU = hs[hs.length - 1][0];
    g.push(blob(hp(tipU - 0.01, hs[hs.length - 2][3] + 0.004), [0.018 * k, 0.016 * k, 0.02 * k]));
    add('skin', 'integument', merge(g), COLORS.skin, 'skin');
  }

  return parts;
}
