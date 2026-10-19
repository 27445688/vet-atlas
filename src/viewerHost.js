import { kb } from './kb.js';

// One WebGL viewer for the whole site; pages mount/unmount it.
let pending = null;
let loadModule = () => import('./three/viewer.js');

// Tests swap in their own loader for the 3D code.
export function _setLoader(fn) { loadModule = fn; pending = null; }

// Rejects if the 3D code can't be downloaded or the WebGL renderer can't start. A failure is not
// cached: the next call tries again.
export function getViewer() {
  if (!pending) {
    const p = (pending = Promise.resolve()
      .then(() => loadModule())
      .then(({ AnatomyViewer }) => new AnatomyViewer({ nameOf: (id) => kb.get(id)?.name || id })));
    p.catch(() => { if (pending === p) pending = null; });
  }
  return pending;
}

export function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

export const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
