// 病例助手's conversation, without a page: asking and streaming, stopping and retrying, the case's
// photos, the model and what is kept in storage. The website's page (views/ask.js) and the iOS app
// draw it; neither has logic of its own beyond drawing.
//
// onChange(kind, detail) tells the page what to redraw:
//   submitted — a question was taken (clear the box, scroll to it);
//   refs      — the knowledge for the current answer arrived (meta);
//   live      — the answer is streaming (throttle your own painting);
//   finished  — the answer ended, in any way (detail: the turn);
//   turns     — the conversation changed otherwise (offline answer, retry, reset);
//   photos / model — those changed.
import { ask } from './client.js';
import { api, ApiError } from '../kb.js';
import { TRUNCATED, toMessages, savedState, persist } from './turn.js';
import { visionDefault } from './models.js';
import { compressPhoto, looksLikePhoto } from './photo.js';
import { MAX_PHOTOS, MAX_PHOTO_BYTES } from './photo-rules.js';
import { CHAT_KEY, chatStorage } from './session.js';

export const MAX_CHARS = 2000;
const SAVE_EVERY = 60; // ms: a streaming answer is saved at most this often

export function createConversation({ config, storage = chatStorage, compress = compressPhoto, askFn = ask, searchFn = (q) => api.search(q), onChange = () => {} }) {
  let cfg = config, ctl = null, saveTimer = 0;
  const read = () => { try { const s = storage(); return (s.getState ? s.getState(CHAT_KEY) : JSON.parse(s.getItem(CHAT_KEY))) ?? null; } catch { return null; } };
  const save = () => { clearTimeout(saveTimer); saveTimer = 0; try { persist(storage(), CHAT_KEY, state); } catch { /* storage unavailable: memory only */ } };
  const saveSoon = () => { if (!saveTimer) saveTimer = setTimeout(save, SAVE_EVERY); };

  const state = { turns: [], model: cfg.default, think: false, photos: [], ...savedState(read()) };
  state.turns = state.turns.map((t) => (t.status === 'streaming' ? { ...t, status: 'stopped' } : t)); // a reload cut it off
  const fitModel = () => { if (!cfg.error && !cfg.models?.some((m) => m.id === state.model)) state.model = cfg.default; }; // unreadable config: keep the choice
  fitModel();

  const streaming = () => state.turns.at(-1)?.status === 'streaming';
  const modelFor = (id) => cfg.models?.find((m) => m.id === id) ?? null;

  // With photos, only a model that can see them may answer: switch to one and say so. Returns the
  // notice to show ('' when nothing changed) or null when no configured model can see photos.
  function useVisionModel() {
    if (!state.photos.length) return '';
    const v = visionDefault(cfg.models ?? [], state.model);
    if (!v) return null;
    if (v === state.model) return '';
    state.model = v; save();
    const notice = `已切换到能看图的模型：${modelFor(v)?.label ?? v}`;
    onChange('model', notice);
    return notice;
  }

  // Without AI the page still answers half the question: the site's own matching knowledge.
  // (offline: this text is the page's, not the model's.)
  async function related(turn) {
    const why = cfg.error ? 'AI 配置暂时无法读取' : 'AI 暂未开通';
    turn.offline = true;
    try {
      const j = await searchFn(turn.q);
      turn.refs = j.groups.flatMap((g) => g.items).slice(0, 8).map((x) => ({ ...x, summary: x.snippet }));
      turn.answer = turn.refs.length ? `${why}。左侧是本站与这段描述最相关的知识条目。` : `${why}，本站也没有找到相关条目。换个说法，或用更具体的症状试试。`;
      turn.status = 'done';
    } catch { turn.status = 'error'; turn.error = '搜索暂时不可用，请稍后再试。'; }
    save(); onChange('turns'); onChange('finished', turn);
  }

  // → null once the question is taken (resolves when the answer ends), or why it wasn't:
  // 'empty' | 'busy' | 'too_long' | 'no_vision'.
  async function submit(text) {
    const q = String(text ?? '').trim();
    if (!q) return 'empty';
    if (streaming()) return 'busy';
    if ([...q].length > MAX_CHARS) return 'too_long';
    if (state.photos.length && useVisionModel() === null) return 'no_vision';
    const turn = { q, refs: [], answer: '', status: 'streaming', model: state.model, photos: state.photos.length };
    state.turns.push(turn);
    save(); onChange('submitted', turn);
    if (!cfg.enabled) { await related(turn); return null; }
    ctl = new AbortController();
    const mine = ctl;
    try {
      await askFn({ messages: toMessages(state.turns), model: state.model, provider: modelFor(state.model)?.provider, think: state.think, signal: mine.signal, images: state.photos }, (event, data) => {
        if (mine !== ctl) return; // a newer conversation took over
        if (event === 'meta') { turn.refs = data.refs ?? []; turn.model = data.model; turn.meta = true; save(); onChange('refs', turn); return; }
        if (event === 'thinking') turn.thinking = true;
        else if (event === 'delta') turn.answer += data.t;
        else if (event === 'done') { turn.status = 'done'; if (TRUNCATED[data?.truncated]) turn.truncated = data.truncated; }
        else if (event === 'error') { turn.status = 'error'; turn.error = data.message; turn.errorCode = data.code; }
        saveSoon(); onChange('live', turn);
      });
      if (turn.status === 'streaming') { turn.status = 'error'; turn.error = '回答中途断开了，可以重试。'; }
    } catch (e) {
      if (e?.name === 'AbortError') turn.status = 'stopped';
      else if (e instanceof ApiError && e.status) { turn.status = 'error'; turn.error = e.message; turn.errorCode = `http_${e.status}`; }
      else { turn.status = 'error'; turn.error = '网络连接失败，请检查网络后重试。'; }
    } finally {
      if (mine === ctl) { ctl = null; save(); onChange('finished', turn); }
    }
    return null;
  }

  const stop = () => { ctl?.abort(); };
  // Offered on the last turn only: ask its question again.
  function retry() {
    ctl?.abort(); ctl = null;
    const t = state.turns.pop();
    save(); onChange('turns');
    return t ? submit(t.q) : Promise.resolve('empty');
  }
  function reset() {
    ctl?.abort(); ctl = null;
    state.turns = []; state.photos = [];
    save(); onChange('turns'); onChange('photos');
  }

  // → { failed, big, over, message }: photos that couldn't be opened, that stayed too big however much
  // they were shrunk, photos past the limit, and what to tell the visitor.
  async function addPhotos(files) {
    const images = [...files].filter(looksLikePhoto);
    let failed = 0, big = 0, over = 0;
    for (const f of images) {
      if (state.photos.length >= MAX_PHOTOS) { over++; continue; }
      try { state.photos.push(await compress(f)); } catch (e) { if (e?.message === 'size') big++; else failed++; }
    }
    save(); onChange('photos');
    const msgs = [];
    if (failed) msgs.push(`${failed} 张照片打不开（这里打不开这种格式，或文件已损坏），可以截图后再选，或换成 JPG。`);
    if (big) msgs.push(`${big} 张照片太大，压缩后仍超过 ${MAX_PHOTO_BYTES / 1024} KB，没有加入。`);
    if (over) msgs.push(`每个病例最多 ${MAX_PHOTOS} 张，另外 ${over} 张没有加入。`);
    if (msgs.length) return { failed, big, over, message: msgs.join('') };
    const v = useVisionModel();
    return { failed, big, over, message: v === null ? '当前没有能看图片的模型，请先删掉照片再提问。' : v };
  }
  function removePhoto(i) { state.photos.splice(i, 1); save(); onChange('photos'); }

  return {
    state, streaming, submit, stop, retry, reset, addPhotos, removePhoto, modelFor,
    useVisionModel: () => useVisionModel() !== null,
    setModel(id) { state.model = id; save(); onChange('model'); },
    setThink(on) { state.think = !!on; save(); },
    // The config changed (read again after a failure; the app's keys changed).
    setConfig(next) { cfg = next; fitModel(); save(); onChange('model'); },
    get config() { return cfg; },
  };
}
