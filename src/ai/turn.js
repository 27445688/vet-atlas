// How one 病例助手 turn is drawn: the knowledge chips, the answer and the line under it.
// Pure string building (no DOM), so it is shared by the page and the tests.
import { icon, esc, entryHref } from '../util.js';
import { kb } from '../kb.js';
import { renderAnswer } from './render.js';
import { hasDose } from '../kb/dose.js';
import { trimHistory } from './history.js';
import { isPhoto, MAX_PHOTOS } from './photo-rules.js';
import { onlySpecies } from '../kb/species.js';

// The server's `done` event may say why an answer ended early; the answer itself still counts as finished.
export const TRUNCATED = { length: '回答到达长度上限被截断，可以追问“继续”。', content_filter: '部分内容被服务商过滤。' };

// API messages: only what the server reads (history.js) — every question of the case (later ones up
// to a limit) and the last two answers — so a long conversation stays far under the request limit.
export const toMessages = (turns) => trimHistory(turns.flatMap((t) => (t.answer.trim()
  ? [{ role: 'user', content: t.q }, { role: 'assistant', content: t.answer }]
  : [{ role: 'user', content: t.q }])));

// The conversation kept in sessionStorage, or null when it isn't one (an older format, an edited
// value): a bad value must not break 病例助手 for the rest of the tab's life.
const isTurn = (t) => !!t && typeof t === 'object' && typeof t.q === 'string' && typeof t.answer === 'string';
// Photos that aren't a list of up to 10 photo data URLs are dropped; the conversation is kept.
export function savedState(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v) || !Array.isArray(v.turns) || !v.turns.every(isTurn)) return null;
  const photos = Array.isArray(v.photos) && v.photos.length <= MAX_PHOTOS && v.photos.every(isPhoto) ? v.photos : [];
  return { ...v, photos, turns: v.turns.map((t) => (Array.isArray(t.refs) ? t : { ...t, refs: [] })) };
}

// Saves the conversation. When storage is full (many photos), it is saved without the photos; if even
// that fails, the saved copy is removed, so a reload never brings back an older conversation. A store
// that takes the state as it is (the app's 病例历史, putState) gets it without a trip through JSON.
export function persist(storage, key, state) {
  if (typeof storage.putState === 'function') { storage.putState(key, state); return; }
  for (const s of [state, { ...state, photos: [] }]) {
    try { storage.setItem(key, JSON.stringify(s)); return; } catch { /* full or unavailable */ }
  }
  try { storage.removeItem(key); } catch { /* storage unavailable: memory only */ }
}

// A question about one species opens structures on that species' model.
export const spOf = (q) => onlySpecies(q) ?? undefined;
const refMap = (refs, sp) => new Map((refs ?? []).map((r) => [r.id, { href: entryHref(r, sp), name: r.name }]));

// The site found nothing for this question, so every word of the answer is the model's own. Known once
// the knowledge (meta) has arrived; turns written by the page itself while AI is off (offline) don't count.
export const modelOnly = (t) => !t.offline && !t.refs?.length && (t.status !== 'streaming' || !!t.meta);

export function chipsHTML(t) {
  if (t.refs?.length) return `<span>参考了本站 ${t.refs.length} 条知识</span>${t.refs.map((r) => `<a class="chip" href="${entryHref(r, spOf(t.q))}">${esc(r.name)}</a>`).join('')}`;
  return modelOnly(t) ? `<span class="ask-norefs">${icon('info')}本站没有检索到相关条目，以下内容来自模型，未经本站核对</span>` : '';
}

// opts.bare: without the 模型补充 box (the line still being streamed; the page places it).
export const answerHTML = (t, text = t.answer, { bare = false, inBox = false } = {}) => (text
  ? renderAnswer(text, refMap(t.refs, spOf(t.q)), { modelOnly: modelOnly(t) || inBox, nameOf: (id) => kb.get(id)?.name, bare })
  : '');

// label(modelId) → the model's display name.
export function footHTML(t, last, label = (id) => id) {
  const retry = last ? ` <button class="linkish" data-retry>${icon('reset')}重试</button>` : '';
  if (t.status === 'streaming') return `<div class="ask-status"><span class="spinner sm"></span>${t.answer ? '正在生成…' : t.thinking ? '正在深度思考…' : '正在检索本站知识并生成回答…'}</div>`;
  if (t.status === 'error') return `<div class="ask-status err">${icon('alert')}${esc(t.error)}${retry}</div>`;
  if (t.status === 'stopped') return `<div class="ask-status">已停止${retry}</div>`;
  const note = TRUNCATED[t.truncated] ? `<div class="ask-status ask-trunc">${icon('info')}${TRUNCATED[t.truncated]}</div>` : '';
  return note + (t.model ? `<div class="ask-model">${esc(label(t.model))}</div>` : '');
}

// Above an answer that gives any drug dose (the page checks, not the model).
export const DOSE_NOTE = '回答中的药物剂量由 AI 给出，仅供参考。用药前请核对最新处方集和药品说明书，并结合动物的体重、年龄、肝肾功能和合并用药。';
export const doseNoteHTML = (t) => (hasDose(t.answer) ? `<div class="ask-dosenote" role="note">${icon('alert')}<span>${DOSE_NOTE}</span></div>` : '');

// While streaming: the finished lines (re-rendered only when a line completes) and the line still being written.
export const splitLive = (s) => { const cut = s.lastIndexOf('\n') + 1; return [s.slice(0, cut), s.slice(cut)]; };
