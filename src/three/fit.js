// How far the camera must stand back, along `dir` from `center`, for the whole box to sit inside the
// view. Wide screens keep the familiar framing (1.55 × the box diagonal); narrow portrait screens
// move back until the box fits horizontally too, so the nose and tail aren't cut off.
import { PerspectiveCamera, Vector3 } from 'three';

const BASE = 1.55, MARGIN = 0.92;

export function fitDistance(box, center, dir, fovDeg, aspect) {
  const size = box.getSize(new Vector3()).length();
  const corners = [];
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) corners.push(new Vector3(x, y, z));
  const cam = new PerspectiveCamera(fovDeg, aspect, 0.01, 1000);
  const p = new Vector3();
  const fits = (d) => {
    cam.position.copy(center).addScaledVector(dir, d);
    cam.lookAt(center);
    cam.updateMatrixWorld();
    return corners.every((c) => { p.copy(c).project(cam); return Math.abs(p.x) <= MARGIN && Math.abs(p.y) <= MARGIN; });
  };
  let near = size * BASE;
  if (fits(near)) return near;
  let far = near * 2;
  while (!fits(far) && far < size * 50) far *= 2;
  for (let i = 0; i < 24; i++) { const mid = (near + far) / 2; if (fits(mid)) far = mid; else near = mid; }
  return far;
}

// Camera distance to frame one structure (bounding radius r): the narrower of the two view angles
// decides, so on a portrait phone a long structure isn't cut off at the sides. Landscape framing is
// unchanged; the distance stays within what zooming allows.
export function focusDistance(r, fovDeg, aspect, factor = 1.9, { min = 0.75, max = 9 } = {}) {
  const half = Math.tan((fovDeg * Math.PI) / 360);
  return Math.min(Math.max((r / Math.min(half, half * aspect)) * factor, min), max);
}
