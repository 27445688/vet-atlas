// Fine detail layered on top of the base model: vascular tree, nerves, lymphatics,
// head/neck organs and the muscular system. All positions derive from the same landmarks.
import * as THREE from 'three';
import { V, loft, blob, merge, lerp, spline1d } from './geo.js';

const deg = THREE.MathUtils.degToRad;

export function addDetail(c) {
  const {
    P, isCat, k, add, COLORS, V_, spineY, sternY, bellyY, aw, yMid, M, X, xDia, dTop, dBot, yA, aD,
    hp, H, atlas, larynx, tracheaPts, trCurve, carina, trR, Hc, hRot, HP, hBase, hLocal, ribInfo,
    cardia, pylorus, AW, jejPts, spleenPts, icj, kid, A_, xPel, F, Hh, j3, add3, mix,
  } = c;
  const ART = COLORS.artery, VEN = COLORS.vein, NRV = COLORS.nerve;
  const PULA = 0x4c5fc0, PULV = 0xcf4f5a, PORTAL = 0x6c4fa3, LYMPH = 0xe5d9a8, BONE = COLORS.bone;
  const MUS = 0xa4463b, TEN = 0xe6dccb;
  const sc = isCat ? 0.74 : 1;
  const tube = (pts, r, seg) => loft(pts, { segments: seg || Math.max(10, pts.length * 9), radial: 7, r });
  const sides = (fn) => merge([fn(1), fn(-1)]);
  const rb3 = V_.L3.rb;
  const xs = (n) => V_[n].c.x;
  const aortaAt = (x) => V(x, spineY(x) - rb3 - 0.014, -0.007);
  const cavaAt = (x) => V(x, spineY(x) - rb3 - 0.018, 0.016);
  const inlet = V(M.x + 0.02, lerp(M.y, V_.T1.c.y, 0.38), 0.01);
  const cr = H.cranium, J = H.jaw, E = H.ear.base, EY = H.eye, mz = H.muzzle;
  const tipU = mz[mz.length - 1][0];
  const hblob = (u, v, w, r, deform) => { const g = blob(V(0, 0, 0), r, deform); g.rotateZ(H.pitch); const p = hp(u, v, w); g.translate(p.x, p.y, p.z); return g; };

  const TS = P.trunk;
  const trunkAt = (x) => {
    if (x >= TS[0][0]) { const a = TS[0]; return { yc: (a[1] + a[2]) / 2, rn: (a[1] - a[2]) / 2, rb: a[3] }; }
    for (let i = 1; i < TS.length; i++) if (x >= TS[i][0]) { const f = (x - TS[i][0]) / (TS[i - 1][0] - TS[i][0]); const a = TS[i], b = TS[i - 1]; return { yc: lerp((a[1] + a[2]) / 2, (b[1] + b[2]) / 2, f), rn: lerp((a[1] - a[2]) / 2, (b[1] - b[2]) / 2, f), rb: lerp(a[3], b[3], f) }; }
    const a = TS[TS.length - 1]; return { yc: (a[1] + a[2]) / 2, rn: (a[1] - a[2]) / 2, rb: a[3] };
  };
  // Sheet lying on the inside of the body wall: x range, angle range per x (θ: -90 ventral, 0 lateral, 90 dorsal).
  const patch = (s, x0, x1, thLo, thHi, scale = 0.9, NX = 36, NT = 16) => {
    const pos = [], idx = [];
    for (let i = 0; i <= NX; i++) {
      const f = i / NX, x = lerp(x0, x1, f), q = trunkAt(x);
      for (let j = 0; j <= NT; j++) {
        const th = deg(lerp(thLo(f), thHi(f), j / NT));
        pos.push(x, q.yc + q.rn * scale * Math.sin(th), s * Math.max(0.004, q.rb * scale * Math.cos(th)));
      }
    }
    for (let i = 0; i < NX; i++) for (let j = 0; j < NT; j++) {
      const a = i * (NT + 1) + j, b = a + NT + 1;
      if (s > 0) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  };

  // ══════════ HEART SURFACE VESSELS ══════════
  const heartSurf = (phiDeg, yN, lift = 1.035) => {
    const phi = deg(phiDeg), r = Math.sqrt(Math.max(0, 1 - yN * yN));
    const d = V(Math.cos(phi) * r, yN, -Math.sin(phi) * r);
    const o = V(d.x * HP.short, d.y * HP.long, d.z * HP.width);
    if (d.y < 0) { const kk = 1 + 0.45 * d.y; o.x *= kk; o.z *= kk; }
    if (d.y > 0.55) o.y *= 0.92;
    return o.multiplyScalar(lift).applyMatrix4(hRot).add(Hc);
  };
  const arc = (p0, p1, y0, y1, n = 16) => { const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push(heartSurf(lerp(p0, p1, t), lerp(y0, y1, t))); } return pts; };
  {
    const rr = 0.0028 * sc;
    add('coronary', 'cardiovascular', merge([
      tube(arc(80, 210, 0.52, 0.42), rr),
      tube(arc(36, 64, 0.46, -0.9), (t) => rr * (1 - t * 0.55)),
      tube(arc(-5, -178, 0.5, 0.42), rr * 0.9),
      tube(arc(208, 186, 0.42, -0.72), (t) => rr * 0.85 * (1 - t * 0.5)),
      tube(arc(140, 150, 0.42, -0.5), (t) => rr * 0.7 * (1 - t * 0.5)),
    ]), ART);
    add('coronary', 'cardiovascular', merge([
      tube(arc(48, 74, 0.42, -0.86), rr * 0.95),
      tube(arc(96, 220, 0.38, 0.36), rr * 0.95),
      tube(arc(-20, -160, 0.36, 0.36), rr * 0.7),
    ]), VEN);
  }

  // ══════════ PULMONARY CIRCULATION ══════════
  const pt0 = heartSurf(28, 0.6, 1.0);
  const bif = V(carina.x - 0.004, carina.y - 0.03 * sc, -0.004);
  {
    const r0 = 0.0105 * sc, r1 = 0.0062 * sc;
    const g = [tube([pt0, add3(pt0, 0.012, 0.03, -0.012), add3(bif, 0.03, -0.002, -0.014), bif], r0)];
    for (const s of [1, -1]) {
      const root = add3(bif, -0.018, -0.002, s * 0.03);
      g.push(tube([bif, root, V(carina.x - 0.08, carina.y - 0.025, s * 0.062), V(carina.x - 0.17, carina.y - 0.045, s * 0.074), V(carina.x - 0.24, carina.y - 0.07, s * 0.07)], (t) => r1 * (1 - t * 0.55)));
      g.push(tube([root, V(carina.x + 0.03, carina.y - 0.035, s * 0.064), V(carina.x + 0.1, carina.y - 0.05, s * 0.068), V(carina.x + 0.15, carina.y - 0.07, s * 0.055)], (t) => r1 * 0.75 * (1 - t * 0.5)));
      g.push(tube([V(carina.x - 0.08, carina.y - 0.025, s * 0.062), V(carina.x - 0.09, carina.y - 0.09, s * 0.08), V(carina.x - 0.1, carina.y - 0.15, s * 0.07)], (t) => r1 * 0.6 * (1 - t * 0.5)));
    }
    add('pulmonaryArteries', 'cardiovascular', merge(g), PULA);
  }
  {
    const LA = hLocal(-HP.short * 0.36, HP.long * 0.72, -HP.width * 0.28);
    const src = [[0.11, -0.065, -0.06], [0.11, -0.065, 0.06], [-0.16, -0.075, -0.07], [-0.15, -0.08, 0.07], [-0.05, -0.115, 0.08], [-0.08, -0.12, -0.07]];
    add('pulmonaryVeins', 'cardiovascular', merge(src.map(([dx, dy, dz]) => {
      const p = V(carina.x + dx, carina.y + dy, dz);
      return tube([p, mix(p, LA, 0.55).add(V(0, 0.012, dz * 0.25)), LA], (t) => 0.0055 * sc * (0.7 + 0.3 * t));
    })), PULV);
  }
  {
    const aortaPt = V(hBase.x - 0.035, spineY(hBase.x - 0.035) - 0.046, -0.012);
    add('ductus', 'cardiovascular', tube([add3(bif, 0.004, 0.006, -0.008), mix(bif, aortaPt, 0.5).add(V(0, 0, -0.006)), aortaPt], 0.0028 * sc), 0xd8c6ae);
  }

  // ══════════ HEAD & NECK ARTERIES ══════════
  const archTop = add3(hBase, 0.012, 0.036, -0.004);
  const btSplit = add3(tracheaPts[6], 0.004, -0.012, 0.0);
  const btMid = V(lerp(hBase.x, inlet.x, 0.5), lerp(hBase.y + 0.04, btSplit.y, 0.55), 0.004);
  {
    const g = [tube([archTop, btMid, btSplit], 0.0062 * sc)];
    for (const s of [1, -1]) {
      const pts = [btSplit];
      for (let i = 5; i >= 1; i--) pts.push(add3(tracheaPts[i], 0, trR * 0.55, s * trR * 1.65));
      const lar = add3(larynx, 0.004, 0.022 * k, s * 0.022 * k);
      pts.push(lar);
      const ang = hp(J.angle[0] + 0.012, J.angle[1] + 0.012, s * (J.tmj[2] - 0.016));
      pts.push(ang, hp(EY.u - 0.035, EY.v - 0.055 * (isCat ? 0.7 : 1), s * (EY.w - 0.01)));
      g.push(tube(pts, (t) => 0.0043 * sc * (1 - t * 0.35)));
      g.push(tube([lar, hp(lerp(J.angle[0], tipU, 0.25), J.tip[1] + 0.012, s * 0.014), hp(lerp(J.angle[0], tipU, 0.55), J.tip[1] + 0.013, s * 0.008)], 0.0022 * sc));
      g.push(tube([ang, hp(J.angle[0] + 0.03, J.angle[1] - 0.012, s * (J.tmj[2] - 0.004)), hp(lerp(J.angle[0], tipU, 0.45), J.tip[1] - 0.012, s * lerp(J.tmj[2], J.tip[2], 0.45)), hp(lerp(J.angle[0], tipU, 0.75), mz[mz.length - 2][1] - 0.01, s * (mz[mz.length - 2][3] + 0.004))], 0.0022 * sc));
      g.push(tube([lar, hp(-0.005, -0.03, s * 0.016)], 0.0018 * sc));
    }
    add('carotid', 'cardiovascular', merge(g), ART);
  }

  // ══════════ FORELIMB VESSELS ══════════
  add('forelimbVessels', 'cardiovascular', sides((s) => {
    const G = j3(F.G, s), E = j3(F.E, s), K = j3(F.K, s), Pp = j3(F.P, s);
    const az = Math.abs(G.z);
    const origin = s > 0 ? btMid.clone() : add3(archTop, -0.01, 0.004, -0.008);
    return tube([origin, V(V_.T1.c.x + 0.05, lerp(M.y, V_.T1.c.y, 0.45), s * 0.035), V(G.x - 0.04, G.y - 0.065, s * (az - 0.04)), mix(G, E, 0.5).add(V(-0.012, 0, -s * 0.016)), add3(E, 0.008, 0.008, -s * 0.02), mix(E, K, 0.5).add(V(0.0, 0, -s * 0.012)), add3(K, 0.0, 0.01, -s * 0.008), add3(Pp, 0.0, 0.012, 0)], (t) => 0.0042 * sc * (1 - t * 0.45));
  }), ART);
  add('forelimbVessels', 'cardiovascular', sides((s) => {
    const G = j3(F.G, s), E = j3(F.E, s), K = j3(F.K, s);
    const az = Math.abs(G.z);
    return tube([add3(K, -0.006, 0.012, -s * 0.004), mix(E, K, 0.5).add(V(-0.007, 0, -s * 0.014)), add3(E, 0.0, 0.006, -s * 0.024), mix(G, E, 0.5).add(V(-0.02, 0, -s * 0.02)), V(G.x - 0.048, G.y - 0.06, s * (az - 0.046)), V(V_.T1.c.x + 0.06, lerp(M.y, V_.T1.c.y, 0.42), s * 0.04), add3(inlet, 0.03, 0.02, s * 0.028)], (t) => 0.0046 * sc * (0.6 + 0.4 * t));
  }), VEN);

  // ══════════ THORACIC WALL: intercostal bundles + internal thoracic ══════════
  {
    const art = [], vein = [], nerve = [];
    for (let i = 1; i < 12; i++) {
      const ri = ribInfo[i];
      for (const s of [1, -1]) {
        const mk = (dx, sz) => { const pts = []; for (let j = 0; j <= 10; j++) { const p = ri.fn(lerp(0.14, ri.thBone * 0.96, j / 10), s); p.x += dx; p.z *= sz; pts.push(p); } return pts; };
        vein.push(tube(mk(-0.0035, 0.962), 0.0013 * sc, 24));
        art.push(tube(mk(-0.0062, 0.958), 0.0013 * sc, 24));
        nerve.push(tube(mk(-0.009, 0.954), 0.0011 * sc, 24));
      }
    }
    for (const s of [1, -1]) {
      const pts = (dz) => [V(M.x + 0.012, M.y + 0.05, s * (0.03 + dz)), add3(M, -0.01, 0.016, s * (0.022 + dz)), add3(mix(M, X, 0.5), 0, 0.015, s * (0.022 + dz)), add3(X, -0.005, 0.016, s * (0.024 + dz)), V(lerp(X.x, xPel, 0.5), bellyY(lerp(X.x, xPel, 0.5)) - 0.004, s * (0.03 + dz)), V(xPel + 0.04, bellyY(xPel + 0.04) - 0.004, s * (0.03 + dz))];
      art.push(tube(pts(0), 0.0022 * sc));
      vein.push(tube(pts(0.006), 0.0026 * sc));
    }
    add('intercostal', 'cardiovascular', merge(art), ART);
    add('intercostal', 'cardiovascular', merge(vein), VEN);
    add('intercostal', 'cardiovascular', merge(nerve), NRV);
  }

  // ══════════ ABDOMINAL VISCERAL ARTERIES ══════════
  const liverHilus = V(xDia(lerp(dBot, dTop, 0.45), 0.02) - 0.078 * k, lerp(dBot, dTop, 0.45), 0.024);
  const spleenHilus = spleenPts[1].clone().add(V(0.012, 0.0, 0.022));
  const celO = aortaAt(xs('T13') - 0.005);
  const celS = add3(celO, 0.0, -0.034 * k, 0.0);
  const lesser = V(cardia.x - 0.045 * k, cardia.y - 0.035 * k, -0.12 * AW);
  {
    const r = 0.0042 * sc;
    const hepMid = V(lerp(celS.x, liverHilus.x, 0.5), lerp(celS.y, liverHilus.y, 0.5) - 0.012, 0.03);
    add('celiac', 'cardiovascular', merge([
      tube([celO, celS], r * 1.15),
      tube([celS, hepMid, liverHilus], r),
      tube([hepMid, mix(hepMid, pylorus, 0.6).add(V(0, -0.01, 0)), add3(pylorus, 0.004, 0.008, 0)], r * 0.6),
      tube([celS, V(celS.x + 0.02, celS.y - 0.004, -0.02), lesser], r * 0.65),
      tube([celS, V(celS.x - 0.012, celS.y - 0.016, -0.045), V(spleenHilus.x + 0.01, spleenHilus.y + 0.01, lerp(-0.045, spleenHilus.z, 0.6)), spleenHilus], r * 0.85),
    ]), ART);
  }
  const R = V(xs('L2'), yMid(xs('L2'), 0.52), 0.0);
  const jejBranches = [];
  for (let i = 2; i < jejPts.length - 2; i += 3) jejBranches.push(jejPts[i]);
  {
    const r = 0.0042 * sc;
    const o = aortaAt(xs('L1') - 0.012);
    const g = [tube([o, add3(o, -0.004, -0.03, 0.002), R], r * 1.1)];
    for (const p of jejBranches) g.push(tube([R, mix(R, p, 0.5).add(V(0, -0.004, 0)), mix(R, p, 0.92)], 0.0021 * sc));
    g.push(tube([R, mix(R, icj, 0.6), add3(icj, 0.01, 0.0, -0.004)], 0.0026 * sc));
    const tc = V(cardia.x - 0.14 * k, yMid(cardia.x - 0.14 * k, 0.67), 0.0);
    g.push(tube([R, V(R.x + 0.04, R.y + 0.03, 0.0), tc], 0.0024 * sc));
    const o2 = aortaAt(xs('L5'));
    g.push(tube([o2, add3(o2, -0.012, -0.03, -0.01), V(xs('L6'), yMid(xs('L6'), 0.62), -0.3 * aw(xs('L6')))], 0.0028 * sc));
    add('mesenteric', 'cardiovascular', merge(g), ART);
  }
  {
    const r = 0.0085 * sc;
    const p1 = V(R.x + 0.06, R.y + 0.032, 0.026);
    const g = [tube([add3(R, 0.006, 0.012, 0.012), p1, V(liverHilus.x - 0.025, liverHilus.y - 0.008, liverHilus.z + 0.006), add3(liverHilus, 0.018, 0.0, 0)], r)];
    g.push(tube([add3(spleenHilus, 0.006, -0.008, 0.006), V(celS.x - 0.02, R.y + 0.026, -0.03), p1], r * 0.55));
    g.push(tube([add3(pylorus, 0.0, -0.006, -0.006), mix(pylorus, p1, 0.5).add(V(0, -0.006, 0)), p1], r * 0.4));
    for (const p of jejBranches) g.push(tube([add3(R, 0, 0.01, 0.012), mix(R, p, 0.5).add(V(0, 0.006, 0.008)), mix(R, p, 0.9).add(V(0, 0.006, 0.004))], 0.0025 * sc));
    add('portalVein', 'cardiovascular', merge(g), PORTAL);
  }
  {
    const art = [], vein = [];
    for (const [side, s] of [['right', 1], ['left', -1]]) {
      const kc = kid[side];
      const hil = V(kc.x, kc.y + 0.002, kc.z - s * P.kidneyLen * 0.2);
      const ao = aortaAt(kc.x + 0.012);
      art.push(tube([ao, mix(ao, hil, 0.5).add(V(0, 0.004, 0)), hil], 0.0035 * sc));
      const ca = cavaAt(kc.x - 0.006);
      vein.push(tube([add3(hil, -0.008, -0.004, 0), mix(hil, ca, 0.5).add(V(-0.006, -0.004, 0)), ca], 0.0046 * sc));
    }
    add('renalVessels', 'cardiovascular', merge(art), ART);
    add('renalVessels', 'cardiovascular', merge(vein), VEN);
  }
  {
    const pts = [V(xs('L2'), spineY(xs('L2')) - rb3 - 0.006, 0.014)];
    for (const n of ['L1', 'T12', 'T9', 'T7']) pts.push(V(xs(n), spineY(xs(n)) - V_[n].rb - 0.008, 0.014));
    pts.push(V(carina.x + 0.004, carina.y + 0.034, 0.022), V(carina.x + 0.03, carina.y + 0.002, 0.026), add3(hLocal(HP.short * 0.4, HP.long * 0.85, HP.width * 0.55), 0.03, 0.02, 0));
    add('azygos', 'cardiovascular', tube(pts, 0.0032 * sc, 60), VEN);
  }
  add('femoralVessels', 'cardiovascular', sides((s) => {
    const A = j3(Hh.A, s), S = j3(Hh.S, s), Hk = j3(Hh.H, s);
    const az = Math.abs(A.z);
    return tube([V(A_.x + 0.02, A_.y - 0.05, s * 0.052), V(A.x + 0.035, A.y - 0.1, s * (az - 0.02)), mix(A, S, 0.5).add(V(0.008, 0, -s * 0.034)), add3(S, -0.035, 0.03, -s * 0.006), mix(S, Hk, 0.5).add(V(-0.015, 0, -s * 0.004)), add3(Hk, 0.012, 0.01, 0)], (t) => 0.0046 * sc * (1 - t * 0.4));
  }), ART);
  add('femoralVessels', 'cardiovascular', sides((s) => {
    const A = j3(Hh.A, s), S = j3(Hh.S, s), Hk = j3(Hh.H, s);
    const az = Math.abs(A.z);
    return tube([V(A_.x + 0.015, A_.y - 0.06, s * 0.058), V(A.x + 0.03, A.y - 0.104, s * (az - 0.026)), mix(A, S, 0.5).add(V(0.002, 0, -s * 0.04)), add3(S, -0.042, 0.03, -s * 0.012), mix(S, Hk, 0.5).add(V(-0.021, 0, -s * 0.008)), add3(Hk, 0.004, 0.012, -s * 0.006)], (t) => 0.0052 * sc * (1 - t * 0.4));
  }), VEN);

  // ══════════ LYMPHATICS ══════════
  {
    const g = [blob(V(xs('L2'), spineY(xs('L2')) - rb3 - 0.004, 0.006), [0.034 * k, 0.0065 * k, 0.0075 * k])];
    const pts = [V(xs('L1'), spineY(xs('L1')) - rb3 - 0.004, 0.006)];
    for (const [n, z] of [['T13', 0.008], ['T10', 0.008], ['T7', 0.004], ['T5', -0.006], ['T3', -0.012]]) pts.push(V(xs(n), spineY(xs(n)) - V_[n].rb - 0.006, z));
    pts.push(V(V_.T1.c.x + 0.02, lerp(M.y, V_.T1.c.y, 0.45), -0.025), V(inlet.x + 0.035, inlet.y + 0.03, -0.035));
    g.push(tube(pts, (t) => 0.0022 * sc * (1 + 0.28 * Math.sin(t * Math.PI * 2 * 38)), 120));
    add('thoracicDuct', 'lymphatic', merge(g), LYMPH);
  }
  add('deepLymphNodes', 'lymphatic', merge([
    blob(V(R.x - 0.012, R.y - 0.016, 0.014), [0.03 * k, 0.006 * k, 0.01 * k]),
    blob(V(R.x - 0.022, R.y - 0.018, -0.012), [0.026 * k, 0.006 * k, 0.009 * k]),
    blob(add3(carina, 0.0, 0.0, 0.022), [0.007 * k, 0.006 * k, 0.006 * k]),
    blob(add3(carina, 0.0, 0.0, -0.022), [0.007 * k, 0.006 * k, 0.006 * k]),
    blob(add3(carina, -0.016, -0.014, 0), [0.008 * k, 0.006 * k, 0.006 * k]),
    blob(V(lerp(M.x, X.x, 0.25), sternY(lerp(M.x, X.x, 0.25)) + 0.018, 0), [0.008 * k, 0.005 * k, 0.006 * k]),
    sides((s) => blob(V(xs('L6') - 0.01, spineY(xs('L6')) - rb3 - 0.022, s * 0.022), [0.016 * k, 0.006 * k, 0.007 * k])),
    sides((s) => blob(add3(atlas, 0.004, -0.045 * k, s * 0.022), [0.018 * k, 0.007 * k, 0.008 * k])),
  ]), COLORS.lymph);
  {
    const x = lerp(M.x, Hc.x, 0.55);
    add('thymus', 'lymphatic', blob(V(x, lerp(sternY(x), carina.y, 0.35), -0.008), [0.065 * k, 0.022 * k, 0.026 * k], (u, out) => out.multiplyScalar(1 + 0.07 * Math.sin(u.x * 14) * Math.sin(u.y * 9))), 0xead1c2);
  }
  add('tonsils', 'lymphatic', sides((s) => hblob(J.angle[0] + 0.03, J.angle[1] + 0.026, s * 0.02 * k, [0.012 * k, 0.004 * k, 0.005 * k])), 0xcf6d74);

  // ══════════ NERVES ══════════
  const vagusAt = (i, s) => add3(tracheaPts[i], 0, trR * 1.2, s * trR * 1.95);
  add('vagus', 'nervous', sides((s) => {
    const pts = [hp(-0.008, -0.035, s * 0.024)];
    for (let i = 1; i <= 6; i++) pts.push(vagusAt(i, s));
    if (s < 0) pts.push(V(hBase.x + 0.004, hBase.y + 0.03, -0.034));
    else pts.push(V(carina.x + 0.025, carina.y + 0.022, 0.028));
    pts.push(V(carina.x - 0.06, carina.y + trR * 1.7 + 0.004 * s, s * 0.013));
    pts.push(V(xDia(cardia.y + 0.01, s * 0.01) + 0.03, cardia.y + 0.012 + (s > 0 ? 0.01 : -0.006), s * 0.01 - 0.01));
    pts.push(add3(cardia, 0.0, s > 0 ? 0.012 : -0.01, 0.0), lesser.clone().add(V(0, 0, s * 0.008)));
    return tube(pts, 0.0021 * sc, 120);
  }), NRV);
  add('recurrentLaryngeal', 'nervous', merge([
    tube([V(hBase.x + 0.004, hBase.y + 0.03, -0.034), V(hBase.x - 0.045, hBase.y + 0.002, -0.026), V(hBase.x - 0.05, hBase.y + 0.05, -0.006), V(carina.x + 0.03, carina.y + trR * 1.1, -trR * 1.2), ...[6, 5, 4, 3, 2, 1].map((i) => add3(tracheaPts[i], 0, trR * 0.5, -trR * 1.15)), add3(larynx, -0.004, 0.0, -0.016 * k)], 0.0014 * sc, 120),
    tube([vagusAt(6, 1), add3(tracheaPts[6], -0.03, -0.02, 0.035), add3(tracheaPts[6], -0.012, -0.004, trR * 1.15), ...[5, 4, 3, 2, 1].map((i) => add3(tracheaPts[i], 0, trR * 0.5, trR * 1.15)), add3(larynx, -0.004, 0.0, 0.016 * k)], 0.0014 * sc, 100),
  ]), NRV);
  add('phrenic', 'nervous', sides((s) => {
    const zEnd = s * 0.55 * aD;
    const end = V(xDia(yA, zEnd) + 0.004, yA, zEnd);
    const g = [tube([V_.C6.c.clone().addScaledVector(V_.C6.D, -0.03).add(V(0, 0, s * 0.03)), add3(inlet, 0.0, 0.0, s * 0.045), V(Hc.x + 0.02, Hc.y + 0.02, Hc.z + s * HP.width * 1.18), V(Hc.x - HP.long * 0.62, Hc.y, s * 0.07), end], 0.0016 * sc, 80)];
    for (const [dy, dz] of [[0.07, 0.15], [-0.06, 0.2], [0.02, 0.42]]) {
      const y2 = yA + dy, z2 = zEnd + s * dz * aD;
      g.push(tube([end, V(xDia(lerp(yA, y2, 0.5), lerp(zEnd, z2, 0.5)) + 0.004, lerp(yA, y2, 0.5), lerp(zEnd, z2, 0.5)), V(xDia(y2, z2) + 0.004, y2, z2)], 0.0011 * sc));
    }
    return merge(g);
  }), NRV);
  add('sympatheticTrunk', 'nervous', sides((s) => {
    const g = [], pts = [];
    const ccg = hp(-0.018, -0.04, s * 0.018);
    g.push(blob(ccg, [0.007 * k, 0.003, 0.003]));
    const cervical = [ccg];
    for (let i = 1; i <= 6; i++) cervical.push(add3(tracheaPts[i], 0, trR * 1.26, s * trR * 2.08));
    for (const n of ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12', 'T13', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'S1', 'S2', 'S3']) {
      const v = V_[n];
      const p = v.c.clone().addScaledVector(v.D, -v.rb * 0.45).add(V(0, 0, s * (v.rb + 0.005)));
      pts.push(p);
      g.push(blob(p, n === 'T1' ? [0.006 * k, 0.004, 0.004] : [0.0026, 0.0022, 0.0022]));
    }
    cervical.push(pts[0]);
    g.push(tube(cervical, 0.0011 * sc, 60), tube(pts, 0.0011 * sc, 120));
    return merge(g);
  }), NRV);
  add('femoralNerve', 'nervous', sides((s) => {
    const A = j3(Hh.A, s), S = j3(Hh.S, s), Hk = j3(Hh.H, s);
    const az = Math.abs(A.z);
    return merge([
      tube([V(xs('L4'), spineY(xs('L4')) - 0.03, s * 0.035), V(xs('L6'), spineY(xs('L6')) - 0.046, s * 0.045), V(A.x + 0.06, A.y - 0.04, s * az), V(A.x + 0.055, A.y - 0.09, s * (az + 0.01)), mix(A, S, 0.35).add(V(0.045, 0, s * 0.012))], 0.0032 * sc),
      tube([V(A.x + 0.055, A.y - 0.09, s * (az + 0.002)), mix(A, S, 0.5).add(V(0.012, 0, -s * 0.03)), add3(S, -0.02, 0.0, -s * 0.012), mix(S, Hk, 0.55).add(V(-0.004, 0, -s * 0.012))], 0.0016 * sc),
    ]);
  }), NRV);
  add('brachialPlexus', 'nervous', sides((s) => {
    const G = j3(F.G, s), E = j3(F.E, s), K = j3(F.K, s);
    const az = Math.abs(G.z);
    const ax = V(G.x - 0.05, G.y - 0.07, s * (az - 0.035));
    return merge([
      tube([ax, mix(G, E, 0.55).add(V(-0.016, 0, -s * 0.02)), add3(E, -0.014, 0.0, -s * 0.022), mix(E, K, 0.5).add(V(-0.02, 0, -s * 0.006)), add3(K, -0.012, 0.006, 0)], 0.0028 * sc),
      tube([mix(G, E, 0.55).add(V(-0.01, 0, -s * 0.02)), add3(E, -0.002, 0.0, -s * 0.024), mix(E, K, 0.5).add(V(0.004, 0, -s * 0.014)), add3(K, 0.004, 0.008, -s * 0.006)], 0.0026 * sc),
    ]);
  }), NRV);
  {
    const chiasm = hp(cr.u + cr.r[0] * 0.35, cr.v - cr.r[1] * 0.6, 0);
    add('opticNerve', 'nervous', merge([
      sides((s) => tube([hp(EY.u - EY.r * 0.9, EY.v - 0.004, s * EY.w * 0.82), hp(EY.u - EY.r * 1.7, EY.v - 0.012, s * EY.w * 0.45), add3(chiasm, 0, 0, s * 0.004)], 0.0032 * k)),
      sides((s) => tube([add3(chiasm, -0.004, 0, s * 0.004), hp(cr.u - 0.01, cr.v - cr.r[1] * 0.42, s * 0.018)], 0.0024 * k)),
    ]), NRV);
  }
  add('facialNerve', 'nervous', sides((s) => {
    const o = hp(E[0] + 0.024, -0.03, s * (E[2] + 0.004));
    const fork = hp(E[0] + 0.05, -0.036, s * (E[2] + 0.012));
    const cheekU = lerp(EY.u, tipU, 0.4);
    return merge([
      tube([o, fork], 0.0019 * sc),
      tube([fork, hp(EY.u - 0.01, -0.038, s * (EY.w + 0.016)), hp(cheekU, mz[2][1] - 0.006, s * (mz[2][3] + 0.004))], 0.0015 * sc),
      tube([fork, hp(lerp(J.angle[0], cheekU, 0.4), J.angle[1] + 0.012, s * (J.tmj[2] + 0.004)), hp(cheekU, J.tip[1] + 0.006, s * (lerp(J.tmj[2], J.tip[2], 0.5) + 0.01))], 0.0015 * sc),
      tube([fork, hp(EY.u - EY.r * 1.2, EY.v + 0.002, s * (EY.w + 0.014)), hp(EY.u + EY.r * 0.4, EY.v + EY.r * 1.15, s * (EY.w + 0.006))], 0.0012 * sc),
    ]);
  }), NRV);

  // ══════════ HEAD & NECK ORGANS ══════════
  {
    const rootU = J.angle[0] + (isCat ? 0.01 : 0.04), tU = tipU - (isCat ? 0.024 : 0.03), vT = J.tip[1] + 0.014;
    const hs = isCat ? 0.72 : 1;
    add('tongue', 'digestive', loft([hp(rootU, vT - 0.004), hp(lerp(rootU, tU, 0.45), vT + 0.002), hp(tU, vT)], {
      segments: 30, radial: 14, up: c.Hv, uniform: true, rn: spline1d([0.016, 0.011, 0.005].map((x) => x * hs)), rb: spline1d([0.022, 0.021, 0.012].map((x) => x * hs)),
    }), 0xd47f86);
  }
  {
    const hpEnd = isCat ? 0.105 : 0.19;
    const start = hp(hpEnd, -0.05 * (isCat ? 0.9 : 1));
    const end = mix(start, add3(larynx, 0.035 * k, 0.03 * k, 0), isCat ? 0.88 : 0.95);
    add('softPalate', 'digestive', loft([start, mix(start, end, 0.5).add(V(0, -0.004, 0)), end], { segments: 16, radial: 12, up: c.Hv, rn: 0.0035, rb: (t) => (isCat ? 0.011 : 0.016) * (1 - t * 0.35) }), 0xd98f93);
  }
  add('nasalCavity', 'respiratory', sides((s) => {
    const a = mz[1], b = mz[mz.length - 1];
    const g = [loft([hp(a[0], a[1] + 0.004, s * 0.012 * k), hp(lerp(a[0], b[0], 0.5), lerp(a[1], b[1], 0.5) + 0.002, s * 0.011 * k), hp(b[0] - 0.02, b[1], s * 0.008 * k)], {
      segments: 60, radial: 10, up: c.Hv, rn: (t) => lerp(a[2] * 0.62, b[2] * 0.55, t) * (1 + 0.16 * Math.sin(t * Math.PI * 2 * 9)), rb: 0.0075 * k,
    })];
    g.push(hblob(cr.u + cr.r[0] * 0.8, cr.v - 0.008, s * 0.012 * k, [0.03 * k, 0.03 * k, 0.01 * k], (u, out) => out.multiplyScalar(1 + 0.1 * Math.sin(u.x * 20) * Math.sin(u.y * 16))));
    return merge(g);
  }), 0xe3a4a2);
  add('salivaryGlands', 'digestive', sides((s) => merge([
    hblob(E[0] + 0.035, -0.014, s * (E[2] + 0.012), [0.022 * k, 0.034 * k, 0.008 * k], (u, out) => { if (u.y < 0) out.x *= 0.6; }),
    hblob(J.angle[0] - 0.012, J.angle[1] - 0.014, s * (J.tmj[2] + 0.004), [0.02 * k, 0.017 * k, 0.012 * k]),
    hblob(EY.u - 0.004, EY.v - EY.r * 1.4, s * (EY.w - 0.004), [0.014 * k, 0.008 * k, 0.01 * k]),
    loft([hp(J.angle[0] - 0.004, J.angle[1] - 0.004, s * (J.tmj[2] - 0.006)), hp(lerp(J.angle[0], J.tip[0], 0.3), J.tip[1] + 0.008, s * 0.024), hp(lerp(J.angle[0], J.tip[0], 0.55), J.tip[1] + 0.008, s * 0.016)], { segments: 18, radial: 6, r: 0.0036 * k }),
  ])), 0xe6b98b);
  add('hyoid', 'skeletal', merge([
    sides((s) => tube([hp(E[0] + 0.02, -0.038, s * (E[2] - 0.022)), hp(J.angle[0] + 0.012, J.angle[1] - 0.004, s * 0.03 * k), add3(larynx, 0.042 * k, 0.012 * k, s * 0.012 * k), add3(larynx, 0.03 * k, 0.006 * k, s * 0.008 * k), add3(larynx, 0.012 * k, 0.012 * k, s * 0.012 * k)], 0.0026 * k)),
    tube([add3(larynx, 0.03 * k, 0.006 * k, 0.009 * k), add3(larynx, 0.03 * k, 0.006 * k, -0.009 * k)], 0.003 * k),
  ]), BONE, 'bone');
  add('tympanicBulla', 'sensory', sides((s) => hblob(E[0] + 0.02, -0.04, s * (E[2] - 0.03), isCat ? [0.02, 0.016, 0.014] : [0.017, 0.013, 0.012])), 0xd9cdb4, 'bone');
  {
    const tA = trCurve.getPointAt(0.1);
    add('thyroid', 'endocrine', sides((s) => merge([blob(add3(tA, 0.002, 0.005, s * (trR * 1.25 + 0.006)), [0.0032, 0.0032, 0.0032]), blob(add3(trCurve.getPointAt(0.17), 0, 0.004, s * (trR * 1.25 + 0.006)), [0.0028, 0.0028, 0.0028])])), 0xd18b5b);
  }

  // ══════════ MUSCULAR SYSTEM ══════════
  const mus = (id, geo, color = MUS) => add(id, 'muscular', geo, color, 'muscle');
  // masticatory muscles
  mus('masticatory', sides((s) => merge([
    hblob(cr.u - 0.004, cr.v + 0.012, s * cr.r[2] * 0.72, [cr.r[0] * 0.86, cr.r[1] * 0.74, cr.r[2] * 0.42]),
    hblob(lerp(J.angle[0], EY.u, 0.5), J.angle[1] + 0.03 * (isCat ? 0.8 : 1), s * (J.tmj[2] + 0.009), [0.05 * (isCat ? 0.6 : 1), 0.032 * (isCat ? 0.75 : 1), 0.012]),
  ])));
  // epaxial muscles
  {
    const names = ['C2', 'C4', 'C6', 'T1', 'T4', 'T8', 'T12', 'L3', 'L6', 'S2', 'Cd2'];
    const rn = [0.02, 0.025, 0.03, 0.035, 0.034, 0.032, 0.035, 0.042, 0.04, 0.024, 0.012].map((x) => x * (isCat ? 0.85 : 1));
    mus('epaxial', sides((s) => loft(names.map((n, i) => { const v = V_[n]; return v.c.clone().addScaledVector(v.D, v.rb + rn[i] * 0.95).add(V(0, 0, s * (0.012 + rn[i] * 0.85))); }), { segments: 80, radial: 14, uniform: true, up: V(0, 1, 0), rn: spline1d(rn), rb: spline1d(rn.map((x) => x * 0.9)) })));
  }
  // shoulder girdle
  mus('shoulderMuscles', sides((s) => {
    const G = j3(F.G, s), E = j3(F.E, s), D = j3(F.D, s);
    const sp = mix(G, D, 0.6).add(V(0, 0, s * 0.016));
    return merge([
      loft([V_.T3.c.clone().addScaledVector(V_.T3.D, 0.1).add(V(0, 0, s * 0.012)), mix(V_.T3.c, sp, 0.6).add(V(0, 0.03, s * 0.01)), sp], { segments: 16, radial: 12, up: Z_(s), rn: 0.004, rb: (t) => lerp(0.07, 0.03, t) * (isCat ? 0.8 : 1) }),
      loft([V_.C2.c.clone().addScaledVector(V_.C2.D, 0.0).add(V(0, 0, s * 0.045)), V_.C5.c.clone().addScaledVector(V_.C5.D, -0.02).add(V(0, 0, s * 0.06)), add3(G, 0.03, 0.03, s * 0.022), mix(G, E, 0.72).add(V(0.026, 0, s * 0.012))], { segments: 40, radial: 12, rn: 0.016 * k, rb: 0.024 * k }),
      patch(s, V_.L1.c.x, G.x - 0.07, (f) => lerp(52, 8, f), (f) => lerp(86, 30, f), 0.93),
      loft([V(G.x - 0.07, trunkAt(G.x - 0.07).yc + trunkAt(G.x - 0.07).rn * 0.3, s * trunkAt(G.x - 0.07).rb * 0.9), mix(G, E, 0.3).add(V(-0.02, 0, s * 0.004))], { segments: 8, radial: 10, up: Z_(s), rn: 0.006, rb: (t) => lerp(0.03, 0.012, t) * k }),
      loft([add3(G, 0.0, 0.03, s * 0.014), mix(G, D, 0.45).add(V(-0.012, 0, s * 0.016)), add3(D, -0.02, -0.03, s * 0.01)], { segments: 18, radial: 12, up: Z_(s), rn: 0.011 * k, rb: (t) => lerp(0.024, 0.036, t) * k }),
      loft([add3(G, 0.026, 0.035, s * 0.008), add3(D, 0.028, -0.01, s * 0.008)], { segments: 14, radial: 10, up: Z_(s), rn: 0.012 * k, rb: 0.017 * k }),
    ]);
  }));
  mus('armMuscles', sides((s) => {
    const G = j3(F.G, s), E = j3(F.E, s), D = j3(F.D, s);
    return merge([
      loft([mix(G, D, 0.45).add(V(-0.045, 0, 0)), mix(G, E, 0.5).add(V(-0.04, 0, s * 0.006)), add3(E, -0.036, 0.036, 0)], { segments: 24, radial: 14, up: Z_(s), uniform: true, rn: spline1d([0.012, 0.028, 0.01].map((x) => x * k)), rb: spline1d([0.02, 0.042, 0.012].map((x) => x * k)) }),
      loft([add3(G, 0.02, 0.0), mix(G, E, 0.5).add(V(0.022, 0, 0)), add3(E, 0.012, -0.012, -s * 0.004)], { segments: 18, radial: 10, uniform: true, r: spline1d([0.005, 0.012, 0.004].map((x) => x * k)) }),
    ]);
  }));
  mus('forearmMuscles', sides((s) => {
    const E = j3(F.E, s), K = j3(F.K, s);
    return merge([
      loft([add3(E, 0.0, 0.01, s * 0.012), mix(E, K, 0.3).add(V(0.018, 0, s * 0.01)), mix(E, K, 0.75).add(V(0.014, 0, s * 0.004)), add3(K, 0.012, 0.01, 0)], { segments: 24, radial: 12, uniform: true, r: spline1d([0.008, 0.017, 0.007, 0.004].map((x) => x * k)) }),
      loft([add3(E, -0.012, 0.0, -s * 0.012), mix(E, K, 0.3).add(V(-0.018, 0, -s * 0.008)), mix(E, K, 0.75).add(V(-0.014, 0, -s * 0.004)), add3(K, -0.015, 0.012, 0)], { segments: 24, radial: 12, uniform: true, r: spline1d([0.008, 0.018, 0.007, 0.004].map((x) => x * k)) }),
    ]);
  }));
  mus('pectorals', sides((s) => {
    const G = j3(F.G, s), E = j3(F.E, s);
    return merge([
      loft([add3(M, 0.01, -0.012, s * 0.012), V(lerp(M.x, G.x, 0.5), lerp(M.y, G.y, 0.3) - 0.03, s * lerp(0.012, Math.abs(G.z), 0.55)), mix(G, E, 0.35).add(V(0.012, 0, -s * 0.004))], { segments: 18, radial: 12, up: V(0, 1, 0), rn: 0.012 * k, rb: (t) => lerp(0.03, 0.016, t) * k }),
      loft([add3(mix(M, X, 0.45), 0.0, -0.014, s * 0.012), V(lerp(mix(M, X, 0.45).x, G.x, 0.5), lerp(M.y, E.y, 0.55), s * lerp(0.012, Math.abs(G.z), 0.5)), mix(G, E, 0.2).add(V(-0.01, 0, -s * 0.01))], { segments: 18, radial: 12, up: V(0, 1, 0), rn: 0.014 * k, rb: (t) => lerp(0.045, 0.018, t) * k }),
    ]);
  }));
  // abdominal wall (external oblique sheet) + linea alba
  {
    const x0 = X.x + 0.02, x1 = A_.x + 0.1;
    mus('abdominalWall', merge([patch(1, x0, x1, () => -90, (f) => lerp(30, 12, f), 0.9, 40, 18), patch(-1, x0, x1, () => -90, (f) => lerp(30, 12, f), 0.9, 40, 18)]));
    const la = [];
    for (let i = 0; i <= 12; i++) { const x = lerp(x0, x1, i / 12), q = trunkAt(x); la.push(V(x, q.yc - q.rn * 0.905, 0)); }
    mus('abdominalWall', tube(la, 0.0035, 60), TEN);
  }
  // pectoral sheet on the ventral thorax
  mus('pectorals', merge([patch(1, X.x + 0.14, M.x + 0.03, () => -90, (f) => lerp(-62, -40, f), 0.91, 20, 8), patch(-1, X.x + 0.14, M.x + 0.03, () => -90, (f) => lerp(-62, -40, f), 0.91, 20, 8)]));
  mus('gluteals', sides((s) => {
    const W = j3(Hh.W, s), A = j3(Hh.A, s);
    return loft([add3(W, 0.01, 0.012, s * 0.012), mix(W, A, 0.5).add(V(0, 0.02, s * 0.03)), add3(A, -0.006, 0.014, s * 0.03)], { segments: 18, radial: 14, up: Z_(s), rn: 0.018 * k, rb: (t) => lerp(0.04, 0.026, t) * k });
  }));
  mus('quadriceps', sides((s) => {
    const A = j3(Hh.A, s), S = j3(Hh.S, s);
    return merge([
      loft([add3(A, 0.028, 0.012, s * 0.004), mix(A, S, 0.5).add(V(0.03, 0, s * 0.006)), add3(S, 0.026, 0.036, 0)], { segments: 24, radial: 14, uniform: true, up: Z_(s), rn: spline1d([0.016, 0.032, 0.012].map((x) => x * k)), rb: spline1d([0.02, 0.036, 0.012].map((x) => x * k)) }),
    ]);
  }));
  mus('quadriceps', sides((s) => { const S = j3(Hh.S, s); return tube([add3(S, 0.03, 0.01, 0), add3(S, 0.024, -0.03, 0)], 0.004 * k); }), TEN);
  mus('hamstrings', sides((s) => {
    const A = j3(Hh.A, s), S = j3(Hh.S, s);
    const tuber = V(A.x - 0.12 * (isCat ? 0.85 : 1), A.y - 0.004, s * (Math.abs(A.z) - 0.012));
    return merge([
      loft([tuber, mix(tuber, S, 0.5).add(V(-0.03, 0, s * 0.022)), add3(S, -0.022, -0.035, s * 0.012)], { segments: 24, radial: 14, uniform: true, up: Z_(s), rn: spline1d([0.012, 0.03, 0.01].map((x) => x * k)), rb: spline1d([0.02, 0.05, 0.014].map((x) => x * k)) }),
      loft([add3(tuber, 0.0, -0.01, -s * 0.012), mix(tuber, S, 0.5).add(V(-0.046, 0, -s * 0.012)), add3(S, -0.03, -0.045, -s * 0.014)], { segments: 24, radial: 12, uniform: true, r: spline1d([0.01, 0.022, 0.008].map((x) => x * k)) }),
    ]);
  }));
  mus('crusMuscles', sides((s) => {
    const S = j3(Hh.S, s), Hk = j3(Hh.H, s);
    const tuber = add3(Hk, -0.046, 0.034);
    return merge([
      loft([add3(S, -0.03, 0.04, 0), mix(S, tuber, 0.3).add(V(-0.02, 0, 0)), mix(S, tuber, 0.62)], { segments: 20, radial: 12, uniform: true, r: spline1d([0.012, 0.024, 0.008].map((x) => x * k)) }),
      loft([add3(S, 0.018, -0.03, 0), mix(S, Hk, 0.45).add(V(0.02, 0, s * 0.004)), add3(Hk, 0.014, 0.0, 0)], { segments: 20, radial: 10, uniform: true, r: spline1d([0.008, 0.014, 0.004].map((x) => x * k)) }),
    ]);
  }));
  mus('crusMuscles', sides((s) => { const S = j3(Hh.S, s), Hk = j3(Hh.H, s); const tuber = add3(Hk, -0.046, 0.034); return tube([mix(S, tuber, 0.6), tuber], 0.0042 * k); }), TEN);
}

function Z_(s) { return V(0, 0, s); }
