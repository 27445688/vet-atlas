import { STRUCTURES } from './data/structures.js';

// One WebGL viewer for the whole site; pages mount/unmount it.
let pending = null;
export function getViewer() {
  pending ||= import('./three/viewer.js').then(({ AnatomyViewer }) => new AnatomyViewer({ nameOf: (id) => STRUCTURES[id]?.name || id }));
  return pending;
}

export function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

export const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
