// What the app has read from the site, kept on the phone so viewed pages open offline and the app
// starts at once. localStorage, at most `max` responses; the least recently used goes first, and when
// storage is full older responses make room (or the new one is simply not kept).
const PREFIX = 'va-cache:', INDEX = 'va-cache:index';

export function createCache(storage, { max = 50 } = {}) {
  let order = [];
  try { order = JSON.parse(storage.getItem(INDEX) ?? '[]'); if (!Array.isArray(order)) order = []; } catch { order = []; }
  const saveOrder = () => { try { storage.setItem(INDEX, JSON.stringify(order)); } catch { /* best effort */ } };
  const touch = (path) => { order = order.filter((p) => p !== path); order.push(path); };
  const evictOldest = () => { const p = order.shift(); if (p !== undefined) { try { storage.removeItem(PREFIX + p); } catch { /* gone */ } } return p !== undefined; };
  return {
    has: (path) => { try { return storage.getItem(PREFIX + path) !== null; } catch { return false; } },
    get(path) {
      let raw = null;
      try { raw = storage.getItem(PREFIX + path); } catch { /* unavailable */ }
      if (raw === null) return undefined;
      touch(path); saveOrder();
      try { return JSON.parse(raw); } catch { return undefined; }
    },
    put(path, value) {
      const text = JSON.stringify(value);
      order = order.filter((p) => p !== path);
      for (;;) {
        try { storage.setItem(PREFIX + path, text); break; } catch { if (!evictOldest()) return; }
      }
      order.push(path);
      while (order.length > max) evictOldest();
      saveOrder();
    },
  };
}
