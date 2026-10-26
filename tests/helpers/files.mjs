// The native CaseFiles plugin (ios/App/App/CaseFilesPlugin.swift) in memory: paths under one root,
// text files and photos (kept as base64) in one map; `ops` records every call.
export function memoryFiles(initial = {}) {
  const m = new Map(Object.entries(initial)), ops = [];
  const under = (dir) => [...m.keys()].filter((p) => p.startsWith(`${dir}/`));
  return {
    m, ops,
    async read(path) { ops.push(['read', path]); return m.has(path) ? m.get(path) : null; },
    async write(path, text) { ops.push(['write', path]); m.set(path, String(text)); },
    async readPhoto(path) { ops.push(['readPhoto', path]); return m.has(path) ? m.get(path) : null; },
    async writePhoto(path, b64) { ops.push(['writePhoto', path]); m.set(path, b64); },
    async remove(path) { ops.push(['remove', path]); m.delete(path); under(path).forEach((p) => m.delete(p)); },
    async list(dir) { ops.push(['list', dir]); return [...new Set(under(dir).map((p) => p.slice(dir.length + 1).split('/')[0]))]; },
  };
}

export const memoryPrefs = (initial = {}) => {
  const m = new Map(Object.entries(initial));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
};
