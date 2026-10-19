// Procedural geometry helpers for the schematic anatomy models.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const val = (f, t) => (typeof f === 'function' ? f(t) : f);
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Sweep an elliptical cross-section along a smooth curve.
 * rn: radius along the "normal" (roughly the up direction), rb: radius along the binormal.
 * off: offset of the ellipse centre along the normal. All may be functions of t∈[0,1].
 */
export function loft(points, opts = {}) {
  const {
    segments = 48, radial = 14, r = 0.02, rn, rb, off = 0,
    up = UP, caps = true, curveType = 'centripetal', uniform = false,
  } = opts;
  const curve = points.length === 2
    ? new THREE.LineCurve3(points[0], points[1])
    : new THREE.CatmullRomCurve3(points, false, curveType);
  const rN = rn ?? r, rB = rb ?? r;
  const pos = [], nor = [], uv = [], idx = [];
  let prevB = null;
  const centers = [], tangents = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const c = uniform ? curve.getPoint(t) : curve.getPointAt(t);
    const T = (uniform ? curve.getTangent(t) : curve.getTangentAt(t)).normalize();
    let B = new THREE.Vector3().crossVectors(T, val(up, t));
    if (B.lengthSq() < 1e-8) B = prevB ? prevB.clone() : new THREE.Vector3(0, 0, 1);
    B.normalize();
    if (prevB && B.dot(prevB) < 0) B.negate();
    prevB = B.clone();
    const N = new THREE.Vector3().crossVectors(B, T).normalize();
    const a = Math.max(val(rN, t), 1e-5), b = Math.max(val(rB, t), 1e-5), o = val(off, t);
    centers.push(c.clone().addScaledVector(N, o));
    tangents.push(T);
    for (let j = 0; j <= radial; j++) {
      const th = (j / radial) * Math.PI * 2;
      const cs = Math.cos(th), sn = Math.sin(th);
      const p = c.clone().addScaledVector(N, o + a * cs).addScaledVector(B, b * sn);
      pos.push(p.x, p.y, p.z);
      const n = N.clone().multiplyScalar(cs * b).addScaledVector(B, sn * a).normalize();
      nor.push(n.x, n.y, n.z);
      uv.push(j / radial, t);
    }
  }
  const row = radial + 1;
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * row + j, b = a + row;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  if (caps) {
    for (const [ring, sign] of [[0, -1], [segments, 1]]) {
      const c = centers[ring], T = tangents[ring];
      const ci = pos.length / 3;
      pos.push(c.x, c.y, c.z);
      nor.push(T.x * sign, T.y * sign, T.z * sign);
      uv.push(0.5, ring ? 1 : 0);
      for (let j = 0; j < radial; j++) {
        const a = ring * row + j;
        if (sign > 0) idx.push(ci, a, a + 1); else idx.push(ci, a + 1, a);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Deformed sphere. deform(unitVec, out) writes the final position into out. */
export function blob(center, radii, deform, seg) {
  const rmax = Math.max(...radii);
  const auto = rmax < 0.008 ? [10, 7] : rmax < 0.016 ? [16, 11] : rmax < 0.035 ? [26, 18] : [36, 24];
  const w = seg?.w ?? auto[0], h = seg?.h ?? auto[1];
  const g = new THREE.SphereGeometry(1, w, h);
  const p = g.attributes.position;
  const u = new THREE.Vector3(), out = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    u.fromBufferAttribute(p, i);
    out.set(u.x * radii[0], u.y * radii[1], u.z * radii[2]);
    if (deform) deform(u, out);
    out.add(center);
    p.setXYZ(i, out.x, out.y, out.z);
  }
  g.deleteAttribute('normal');
  g.computeVertexNormals();
  return g;
}

/** Long bone between a and b with rounded epiphyses. */
export function longBone(a, b, shaft, e1 = shaft * 1.8, e2 = shaft * 1.7, opts = {}) {
  const bump = (s) => Math.exp(-((s / 0.11) ** 2));
  return loft([a, b], {
    segments: 28, radial: 12, ...opts,
    r: (t) => {
      const close = Math.pow(Math.max(Math.sin(Math.PI * t), 0), 0.32);
      return (shaft + (e1 - shaft) * bump(t) + (e2 - shaft) * bump(1 - t)) * close;
    },
  });
}

export function merge(geoms) {
  const list = geoms.filter(Boolean).map((g) => (g.index ? g : g));
  // Normalise attribute sets so mergeGeometries does not reject them.
  for (const g of list) {
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  }
  return mergeGeometries(list, false);
}

export function mirrorZ(g) {
  const m = g.clone();
  m.scale(1, 1, -1);
  // Flip winding after the mirror so faces stay outward.
  const idx = m.index.array;
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  m.index.needsUpdate = true;
  m.computeVertexNormals();
  return m;
}

export function both(fn) { return merge([fn(1), fn(-1)]); }

/** Cone-like tooth pointing along dir from base. */
export function tooth(base, dir, len, r) {
  return loft([base, base.clone().addScaledVector(dir, len)], {
    segments: 6, radial: 8, r: (t) => r * (1 - t * 0.85) * Math.pow(Math.sin(Math.PI * Math.min(t * 0.5 + 0.5, 1) ), 0.1),
  });
}

/** Points along a quadratic-ish arc in a given plane, handy for ribs and arches. */
export function arcPoints(fn, n = 12) {
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push(fn(i / n));
  return pts;
}

/** Catmull-Rom interpolation of evenly spaced scalar knots, t∈[0,1]. */
export function spline1d(vals) {
  const n = vals.length;
  return (t) => {
    const x = clamp(t, 0, 1) * (n - 1);
    const i = Math.min(Math.floor(x), n - 2), f = x - i;
    const p0 = vals[Math.max(i - 1, 0)], p1 = vals[i], p2 = vals[i + 1], p3 = vals[Math.min(i + 2, n - 1)];
    return 0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f);
  };
}

export const lerp = THREE.MathUtils.lerp;
export const clamp = THREE.MathUtils.clamp;
export const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
