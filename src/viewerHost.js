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
      .then(({ AnatomyViewer }) => new AnatomyViewer({ nameOf: (id) => kb.get(id)?.name || id, systems: kb.systems.map((s) => s.id) })));
    p.catch(() => { if (pending === p) pending = null; });
  }
  return pending;
}

// Checked once per tab (a failure is checked again next time); the test context is released at once,
// so repeated visits don't pile up WebGL contexts.
let glOK = false;
export function webglOK() {
  if (glOK) return true;
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return (glOK = !!gl);
  } catch (e) { return false; }
}

export const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
