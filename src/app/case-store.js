// 病例历史's files on the phone (the native CaseFiles plugin, case-files.js): the index (cases.js's
// library) in index.json, each case's conversation in c/<id>.json and its photos as c/<id>/<n>.jpg,
// so lists and search read one small file and photos are read only when a case is opened. A case file
// is written before the index, so a case whose index entry was lost is found again at start.
//
// Each conversation of 病例助手 gets its own storage (open), so an answer always lands in its own
// case, even after the visitor has moved on to another one. A new conversation is a draft until its
// first question. Writes are batched (delay) and flushed when the app goes to the background.
import { CHAT_KEY } from '../ai/session.js';
import { savedState } from '../ai/turn.js';
import { emptyLibrary, metaFrom, expired, dropCases, dropFolders } from './cases.js';

const INDEX = 'index.json', DIR = 'c', CURRENT = 'va-case';
const caseFile = (id) => `${DIR}/${id}.json`;
const photoPath = (id, name) => `${DIR}/${id}/${name}`;
const JPEG = 'data:image/jpeg;base64,';
const b64Of = (url) => url.slice(url.indexOf(',') + 1);
const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };
const isLibrary = (v) => v && typeof v === 'object' && v.cases && typeof v.cases === 'object' && Array.isArray(v.folders);
export const newCaseId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

// prefs: localStorage (the open case's id; the conversation kept there before this version).
export function createCaseStore({ files, prefs, now = Date.now, newId = newCaseId, nameOf = () => undefined, delay = 300 }) {
  let lib = emptyLibrary(), current = null;
  const labels = new Map();
  const cache = new Map(); // id → { state, photos: Map(dataURL → file), next, timer, chain }
  const subs = new Set();
  const notify = () => subs.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
  const live = (id) => !!lib.cases[id] && !lib.cases[id].deletedAt;
  const remember = () => { try { if (live(current)) prefs.setItem(CURRENT, current); else prefs.removeItem(CURRENT); } catch { /* private mode */ } };

  // ── the index ──
  let indexTimer = 0, indexChain = Promise.resolve();
  const writeIndex = () => { clearTimeout(indexTimer); indexTimer = 0; const body = JSON.stringify(lib); indexChain = indexChain.then(() => files.write(INDEX, body)).catch((e) => console.error('case index', e)); return indexChain; };
  const indexSoon = () => { if (!indexTimer) indexTimer = setTimeout(writeIndex, delay); };

  // ── one case ──
  const entry = (id) => { if (!cache.has(id)) cache.set(id, { state: null, photos: new Map(), next: 1, timer: 0, chain: Promise.resolve() }); return cache.get(id); };
  async function writeCase(id) {
    const e = cache.get(id), s = e?.state;
    if (!s || (!lib.cases[id] && !s.turns?.length)) return; // a draft with no question yet
    const names = [];
    let bytes = 0;
    for (const url of s.photos ?? []) {
      let name = e.photos.get(url);
      if (!name) { name = `${e.next++}.jpg`; await files.writePhoto(photoPath(id, name), b64Of(url)); e.photos.set(url, name); }
      names.push(name); bytes += Math.round(b64Of(url).length * 0.75);
    }
    for (const [url, name] of e.photos) if (!names.includes(name)) { e.photos.delete(url); await files.remove(photoPath(id, name)); }
    const t = now();
    const body = JSON.stringify({ v: 1, savedAt: t, turns: s.turns, model: s.model, think: s.think, photos: names });
    await files.write(caseFile(id), body);
    const isNew = !lib.cases[id];
    lib.cases[id] = metaFrom(s, { id, now: t, labelOf: (m) => labels.get(m), nameOf, prev: lib.cases[id], bytes: bytes + body.length });
    if (isNew && id === current) remember();
    indexSoon(); notify();
  }
  const queue = (id) => { const e = entry(id); e.timer = 0; e.chain = e.chain.then(() => writeCase(id)).catch((err) => console.error('case write', err)); return e.chain; };
  const saveSoon = (id) => { const e = entry(id); if (!e.timer) e.timer = setTimeout(() => queue(id), delay); };

  async function loadCase(id) {
    const e = entry(id);
    if (e.state) return e;
    const v = parse(await files.read(caseFile(id)));
    const names = Array.isArray(v?.photos) ? v.photos.filter((n) => typeof n === 'string') : [];
    const photos = [];
    for (const name of names) {
      const b64 = await files.readPhoto(photoPath(id, name));
      if (!b64) continue;
      const url = JPEG + b64;
      photos.push(url); e.photos.set(url, name);
      e.next = Math.max(e.next, (parseInt(name, 10) || 0) + 1);
    }
    e.state = savedState({ turns: v?.turns ?? [], model: v?.model, think: !!v?.think, photos }) ?? { turns: [], photos: [] };
    if (e.state.model === undefined) delete e.state.model;
    return e;
  }
  // The conversation's storage for one case: its state goes in and out as an object (turn.js persist).
  const adapter = (id) => ({
    id,
    getState: (key) => (key === CHAT_KEY ? cache.get(id)?.state ?? null : null),
    putState(key, state) { if (key !== CHAT_KEY) return; entry(id).state = state; saveSoon(id); },
    getItem(key) { const s = key === CHAT_KEY ? cache.get(id)?.state : null; return s ? JSON.stringify(s) : null; },
    setItem(key, value) { if (key === CHAT_KEY) this.putState(key, parse(value)); },
    removeItem() {},
  });

  // ── start: the index, cases it lost, the old conversation, the bin's expired cases ──
  async function start() {
    const saved = parse(await files.read(INDEX));
    if (isLibrary(saved)) lib = saved;
    let dirty = false;
    const names = new Set(await files.list(DIR));
    for (const id of Object.keys(lib.cases)) if (!names.has(`${id}.json`)) { delete lib.cases[id]; dirty = true; }
    for (const n of names) {
      const id = n.endsWith('.json') ? n.slice(0, -5) : null;
      if (!id || lib.cases[id]) continue;
      const v = parse(await files.read(caseFile(id)));
      const s = savedState(v);
      if (!s?.turns.length) continue;
      lib.cases[id] = metaFrom(s, { id, now: v.savedAt ?? now(), labelOf: (m) => labels.get(m), nameOf });
      dirty = true;
    }
    const old = savedState(parse(prefs.getItem(CHAT_KEY)));
    if (!isLibrary(saved) && old?.turns.length) {
      const id = newId();
      entry(id).state = old;
      current = id;
      await queue(id);
      dirty = true;
    } else current = prefs.getItem(CURRENT);
    try { prefs.removeItem(CHAT_KEY); } catch { /* private mode */ }
    if (!live(current)) current = null;
    const gone = expired(lib, now());
    if (gone.cases.length || gone.folders.length) { await removeFiles(gone.cases); dropCases(lib, gone.cases); dropFolders(lib, gone.folders); dirty = true; }
    if (dirty) await writeIndex();
    notify();
  }
  const removeFiles = async (ids) => { for (const id of ids) { await files.remove(caseFile(id)); await files.remove(`${DIR}/${id}`); cache.delete(id); } };
  const ready = start().catch((e) => { console.error('case store', e); });

  return {
    ready,
    get lib() { return lib; },
    subscribe(f) { subs.add(f); return () => subs.delete(f); },
    // The case open in 病例助手 (null: a new conversation with no question yet).
    currentId: () => (live(current) ? current : null),
    // The model names kept with each case (the name when it answered, even if the model goes away).
    // A case saved before the names were known (at the upgrade) has the model's id: it gets the name.
    useLabels(models) {
      for (const m of models ?? []) if (m?.id && m.label) labels.set(m.id, m.label);
      let changed = false;
      for (const meta of Object.values(lib.cases)) if (labels.has(meta.model)) { meta.model = labels.get(meta.model); changed = true; }
      if (changed) { indexSoon(); notify(); }
    },
    // → the storage for case `id`, or for a new draft when id is null or not a case any more.
    async open(id) {
      await ready;
      if (id && live(id)) await loadCase(id);
      else { id = newId(); entry(id); }
      current = id; remember(); notify();
      return adapter(id);
    },
    // Forget a case's conversation once nothing shows it (its pending write still runs).
    release(id) { const e = cache.get(id); if (e && id !== current) e.chain.then(() => { if (id !== current && !cache.get(id)?.timer) cache.delete(id); }); },
    // A change made with cases.js (it gets the library, returns its undo) → the undo, saved the same way.
    change(f) {
      const undo = f(lib);
      remember(); indexSoon(); notify();
      return () => { undo?.(); remember(); indexSoon(); notify(); };
    },
    // Deleted for good, with their files; folderIds: deleted folders that go too.
    async drop(ids, folderIds = []) { await removeFiles(ids); dropCases(lib, ids); dropFolders(lib, folderIds); await writeIndex(); notify(); },
    async purge() { const gone = expired(lib, now()); if (gone.cases.length || gone.folders.length) await this.drop(gone.cases, gone.folders); },
    // Everything waiting is written now (the app going to the background).
    async flush() {
      await ready;
      await Promise.all([...cache.keys()].map((id) => (cache.get(id).timer ? (clearTimeout(cache.get(id).timer), queue(id)) : cache.get(id).chain)));
      await writeIndex();
    },
    usage: () => Object.values(lib.cases).reduce((n, m) => n + (m.bytes || 0), 0),
  };
}
