// 最近看过 on 今天: the entries the visitor opened, newest first, each once, at most 20.
const KEY = 'va-recent', MAX = 20;
export function recordVisit(list, { id, type, name }, now = Date.now()) {
  return [{ id, type, name, at: now }, ...list.filter((x) => x.id !== id)].slice(0, MAX);
}
export const loadRecent = (storage) => { try { const v = JSON.parse(storage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
export const saveRecent = (storage, list) => { try { storage.setItem(KEY, JSON.stringify(list)); } catch { /* memory only */ } };
