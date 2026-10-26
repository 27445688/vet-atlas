// 病例助手 in the app (/ask, over the tabs, from the ✦ orb): a full-screen chat. Answers name the
// site's knowledge they used (参考了本站 N 条 opens the list); the box stays above the keyboard with
// photos, the model (only the providers whose key is filled in), 深度思考 and send / stop. Without any
// key there is no box, only the way to 设置. The conversation (src/ai/conversation.js) outlives the
// page: an answer keeps streaming while the visitor reads elsewhere, and reopening attaches to it.
// Every conversation is a case in 病例历史 (case-store.js), kept with its photos: /ask?case=<id> opens
// one (from 病例历史, whose button sits right of 新对话), 新对话 starts a new one. An answer still
// streaming when the visitor moves to another case finishes into its own.
import { icon, esc, spBadge, urgencyBadge, entryHref } from '../../util.js';
import { stripMarkup } from '../../kb/text.js';
import { aiConfig } from '../../ai/client.js';
import { spOf, chipsHTML, answerHTML, footHTML, doseNoteHTML } from '../../ai/turn.js';
import { paintLiveTurn } from '../../ai/live.js';
import { pickExamples } from '../../ai/examples.js';
import { MAX_PHOTOS } from '../../ai/photo-rules.js';
import { tapGuard } from '../lens.js';
import { createConversation, MAX_CHARS } from '../../ai/conversation.js';
import { takePending } from '../../ai/session.js';
import { TYPE_LABEL } from '../../kb/labels.js';
import { replaceURL, navigate } from '../../nav.js';
import { myCases } from '../my-cases.js';
import * as keys from '../keys.js';
import { PROVIDERS_UI, modelsForKeys, defaultModel, loadModelPref } from '../settings-model.js';
import { openSheet } from '../sheet.js';

const NOTE = 'AI 生成，仅供学习参考，不能代替执业兽医诊断；回答中的药物剂量仅供参考。照片和文字会发给 AI 服务商处理，请不要拍到或写进主人的面部、姓名、电话等个人信息。';
const KEY_ERRORS = new Set(['auth', 'http_401']);

// The config 病例助手 runs on: the catalog's models whose provider has a key here, the visitor's
// default among them. noKey: nothing filled in yet. error: the server's model list couldn't be read.
export function appConfig(server, filled, pref) {
  const models = modelsForKeys(server.catalog ?? [], filled);
  return { enabled: models.length > 0, error: !!server.error, noKey: filled.size === 0, models, default: defaultModel(pref, models) };
}
// The config, and the case to show: the one ?case= names, else the one already open (at start, the
// case open last time).
export async function load(r) {
  const config = appConfig(await aiConfig(), await keys.filled(), loadModelPref(globalThis.localStorage));
  myCases().useLabels(config.models);
  const want = r?.params?.get('case');
  if (want || !conv) await switchTo(want ?? myCases().currentId(), config);
  return config;
}
export const title = () => '病例助手';

// A question handed over by search is asked once; ?q= only fills the box.
export function takeQuestion(params) {
  const pending = takePending();
  if (pending) return { ask: pending };
  const q = params.get('q');
  return q ? { fill: q.slice(0, MAX_CHARS) } : null;
}

// The model sheet: one group per provider; with photos, models that can't see are greyed out.
export function modelSheetHTML(models, selected, { needVision = false } = {}) {
  return PROVIDERS_UI.map((p) => [p, models.filter((m) => m.provider === p.id)]).filter(([, ms]) => ms.length).map(([p, ms]) => `<h3 class="label sheet-label">${esc(p.name)}</h3><div class="list">${ms.map((m) => {
    const off = needVision && !m.vision, on = m.id === selected;
    return `<button class="row" role="radio" data-model="${esc(m.id)}" aria-checked="${on}"${off ? ' disabled' : ''}><span class="row-main"><b>${esc(m.label)}</b><span class="sub">${off ? '不能看图片' : m.vision ? '能看图片' : '只看文字'}</span></span>${on ? icon('check') : ''}</button>`;
  }).join('')}</div>`).join('');
}

// The line under an answer; a key the provider refused (or none sent) also offers 去设置检查.
export function footFor(t, last, label) {
  if (t.status !== 'error' || !KEY_ERRORS.has(t.errorCode)) return footHTML(t, last, label);
  const text = t.errorCode === 'auth' ? 'key 无效或已过期' : t.error;
  return `<div class="ask-status err">${icon('alert')}<span>${esc(text)}</span><a class="linkish" href="/settings">去设置检查</a>${last ? `<button class="linkish" data-retry>${icon('reset')}重试</button>` : ''}</div>`;
}

const offHTML = (c) => (c.enabled ? '' : `<p class="ask-off">${icon('alert')}<span>${c.error ? 'AI 配置暂时无法读取' : '已填的 key 暂时没有可用的模型'}，现在提问会先列出本站的相关知识。</span>${c.error ? '<button type="button" class="linkish" data-act="retry-config">重试</button>' : ''}</p>`);

// The page around the conversation: no key → the way to 设置 instead of the box.
export function askHTML(c) {
  const intro = `<section class="ask-intro"><h2 class="title-2">描述病例，找到对应的知识</h2><p class="sub">输入病例描述或临床问题，也可以附上照片。助手会依据本站的疾病、解剖和速查条目给出分析：先排除的急症、可能的诊断、建议的检查、处理思路和还要问主人的问题。</p>${c.noKey ? '' : '<div class="ask-examples"></div>'}<p class="ask-note">${NOTE}</p></section>`;
  if (c.noKey) {
    return `${intro}<div class="ask-nokey card">${icon('info')}<div><b>先在设置里填写大模型的 key</b><p class="sub">支持阿里云百炼（通义千问）、Google Gemini 和 DeepSeek。key 只存在本机钥匙串，费用记在你自己的账户上。</p><a class="btn primary" href="/settings">去设置</a></div></div>`;
  }
  const photos = c.models.some((m) => m.vision);
  return `${intro}<div class="ask-thread"></div><p class="sr-only" role="status" data-live></p>
    <form class="composer">
      ${offHTML(c)}
      ${photos ? '<div class="ask-photos" hidden></div>' : ''}
      <p class="ask-photo-note" role="status" hidden></p>
      <div class="composer-box">
        ${photos ? `<label class="comp-btn photo-btn" aria-label="添加照片（拍照或相册）">${icon('image')}<input type="file" accept="image/*" multiple></label>` : ''}
        <textarea rows="1" maxlength="${MAX_CHARS}" placeholder="描述病例或提问" aria-label="病例描述或问题"></textarea>
        <button type="submit" class="send" aria-label="提问">${icon('arrow')}</button>
      </div>
      ${c.enabled ? '<div class="composer-opts"><button type="button" class="pill" data-act="model"></button><button type="button" class="pill" data-act="think" aria-pressed="false">深度思考</button></div>' : ''}
    </form>`;
}

// ───────── the page ─────────
// conv (the case on screen, convId) and the paint timer outlive the page; root is the page on screen
// (null while it is closed); answering: conversations still answering for cases no longer on screen.
let conv = null, convId = null, root = null, paintTimer = 0, sheet = null, watching = false;
const answering = new Map();

// Shows case `id` (null: a new conversation). The one it replaces is kept while it answers, then let go.
async function switchTo(id, config = conv?.config) {
  if (conv && id && id === convId) return;
  const store = myCases();
  if (conv) { if (conv.streaming()) answering.set(convId, conv); else store.release(convId); }
  const a = await store.open(id ?? null);
  let c = answering.get(a.id) ?? null;
  if (c) { answering.delete(a.id); c.setConfig(config); }
  else {
    const mine = () => c;
    c = createConversation({ config, storage: () => a, onChange: (k, d) => {
      if (mine() === conv) onChange(k, d);
      else if (k === 'finished' && answering.get(a.id) === mine()) { answering.delete(a.id); store.release(a.id); }
    } });
  }
  conv = c; convId = a.id;
  if (!watching) {
    watching = true;
    // The case on screen deleted (in 病例历史): 病例助手 starts a new conversation.
    store.subscribe(() => { if (convId && store.lib.cases[convId]?.deletedAt) newCase(); });
  }
}
function repaint() { if (root && !cfg().noKey) { paintOptions(); paintPhotos(); paint(); } }
async function newCase() { await switchTo(null); shuffleExamples(); photoNote(''); repaint(); }
const cfg = () => conv.config;
const label = (id) => conv?.modelFor(id)?.label ?? id;
const streaming = () => !!conv?.streaming();

const refCard = (r, sp) => `<a class="ask-ref" href="${entryHref(r, sp)}"><span class="t">${esc(r.name)}</span><span class="m">${(r.species ?? []).map(spBadge).join('')}${urgencyBadge(r.urgency)}${r.type !== 'disease' ? `<span class="badge">${TYPE_LABEL[r.type] ?? ''}</span>` : ''}</span>${r.summary ? `<span class="s">${esc(stripMarkup(r.summary))}</span>` : ''}</a>`;
const chipsFor = (t, i) => (t.refs?.length
  ? `<button type="button" class="refs-btn" data-refs="${i}">参考了本站 ${t.refs.length} 条${icon('chevron')}</button><div class="chip-row">${t.refs.map((r) => `<a class="chip" href="${entryHref(r, spOf(t.q))}">${esc(r.name)}</a>`).join('')}</div>`
  : chipsHTML(t));

function turnHTML(t, i, turns) {
  const live = t.status === 'streaming', last = i === turns.length - 1;
  return `<article class="ask-turn" data-turn="${i}">
    <div class="ask-q"><p>${esc(t.q)}${t.photos ? `<span class="ask-q-photos">${icon('image')}${t.photos} 张照片</span>` : ''}</p></div>
    <div class="ask-a"><div class="ask-chips">${chipsFor(t, i)}</div><div class="ask-dose">${doseNoteHTML(t)}</div><div class="ai-answer"${live ? ' aria-busy="true"' : ''}>${live ? '' : answerHTML(t)}</div><div class="ask-foot">${footFor(t, last, label)}</div></div>
  </article>`;
}

function paint() {
  if (!root) return;
  const turns = conv.state.turns, busy = streaming();
  root.querySelector('.ask-thread').innerHTML = turns.map(turnHTML).join('');
  root.classList.toggle('has-turns', turns.length > 0);
  const send = root.querySelector('.send');
  send.innerHTML = busy ? icon('close') : icon('arrow');
  send.classList.toggle('stop', busy);
  send.setAttribute('aria-label', busy ? '停止' : '提问');
  newChat();
  if (busy) paintLive();
}
function paintLive() {
  const i = conv.state.turns.length - 1, el = root?.querySelector(`[data-turn="${i}"]`);
  if (el) paintLiveTurn(el, conv.state.turns[i], (t) => footFor(t, true, label));
}
function tick() { paintTimer = 0; if (streaming()) paintLive(); else paint(); }
const tickSoon = () => { if (!paintTimer) paintTimer = setTimeout(tick, 60); };
const newChat = () => { const b = root?.closest('.page')?.querySelector('[data-act="new"]'); if (b) b.hidden = !conv.state.turns.length; };

function paintRefs() {
  const i = conv.state.turns.length - 1, el = root?.querySelector(`[data-turn="${i}"] .ask-chips`);
  if (el) el.innerHTML = chipsFor(conv.state.turns[i], i);
}
function paintOptions() {
  if (!root) return;
  const m = root.querySelector('[data-act="model"]'), th = root.querySelector('[data-act="think"]');
  if (m) m.innerHTML = `${esc(label(conv.state.model) ?? '选择模型')}${icon('chevron', 'down')}`;
  th?.setAttribute('aria-pressed', String(conv.state.think));
}
function paintPhotos() {
  const tray = root?.querySelector('.ask-photos');
  if (!tray) return;
  const photos = conv.state.photos, n = photos.length;
  tray.hidden = !n;
  tray.innerHTML = n ? `<span class="lbl">本病例的照片 ${n}/${MAX_PHOTOS}</span><div class="ask-photo-row">${photos.map((src, i) => `<figure class="ask-photo"><img src="${src}" alt="第 ${i + 1} 张照片"><button type="button" data-del-photo="${i}" aria-label="删除第 ${i + 1} 张照片">${icon('close')}</button></figure>`).join('')}</div>` : '';
  const pick = root.querySelector('.photo-btn input');
  pick.disabled = n >= MAX_PHOTOS;
  pick.parentElement.classList.toggle('off', pick.disabled);
  paintOptions();
}
function photoNote(msg) {
  const el = root?.querySelector('.ask-photo-note');
  if (el) { el.textContent = msg; el.hidden = !msg; }
}
function announce(msg) {
  const live = root?.querySelector('[data-live]');
  if (!live) return;
  live.textContent = '';
  setTimeout(() => { live.textContent = msg; }, 100);
}

function onChange(kind, detail) {
  if (kind === 'submitted') {
    const box = root?.querySelector('textarea');
    if (box) { box.value = ''; grow(box); }
    paint();
    root?.querySelector(`[data-turn="${conv.state.turns.length - 1}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  } else if (kind === 'refs') paintRefs();
  else if (kind === 'live') tickSoon();
  else if (kind === 'finished') {
    clearTimeout(paintTimer); paintTimer = 0; paint();
    if (detail?.status === 'done') announce('回答已完成'); else if (detail?.status === 'error') announce(detail.error);
  } else if (kind === 'turns') paint();
  else if (kind === 'photos') paintPhotos();
  else if (kind === 'model') { paintOptions(); if (detail) { photoNote(detail); announce(detail); } }
}

async function submit(q) {
  const why = await conv.submit(q);
  if (why === 'too_long') photoNote(`每条最多 ${MAX_CHARS} 字。`);
  else if (why === 'no_vision') photoNote('已填 key 的模型都不能看图片，请先删掉照片再提问。');
}
const grow = (box) => { box.style.height = 'auto'; box.style.height = `${Math.min(box.scrollHeight, 132)}px`; };

function openModels() {
  sheet?.close();
  const s = openSheet({ title: '模型', html: modelSheetHTML(cfg().models, conv.state.model, { needVision: conv.state.photos.length > 0 }), onClose: () => { sheet = null; } });
  sheet = s;
  s.el.addEventListener('click', (e) => { const b = e.target.closest('[data-model]'); if (b && !b.disabled) { conv.setModel(b.dataset.model); s.close(); } });
}
function openRefs(i) {
  const t = conv.state.turns[i];
  if (!t?.refs?.length) return;
  sheet?.close();
  sheet = openSheet({ title: `参考了本站 ${t.refs.length} 条`, html: `<div class="ask-refs">${t.refs.map((r) => refCard(r, spOf(t.q))).join('')}</div>`, onClose: () => { sheet = null; } });
}

function shuffleExamples() {
  const box = root?.querySelector('.ask-examples');
  if (box) box.innerHTML = pickExamples(3).map((x) => `<button type="button" class="chip" data-example="${esc(x)}">${esc(x)}</button>`).join('');
}

export function render(el, r, config) {
  conv.setConfig(config);
  el.innerHTML = `<div class="ask-page">${askHTML(config)}</div>`;
  root = el.querySelector('.ask-page');
  // 新对话 and 病例历史 sit in the page's bar, on the right.
  const bar = el.closest('.page')?.querySelector('.page-bar');
  if (bar && !bar.querySelector('[data-act="new"]')) {
    bar.insertAdjacentHTML('beforeend', `<div class="bar-acts"><button class="bar-act linkish" data-act="new" hidden>新对话</button><button class="bar-act round" data-act="history" aria-label="病例历史">${icon('clock')}</button></div>`);
    bar.querySelector('[data-act="new"]').addEventListener('click', () => newCase());
    bar.querySelector('[data-act="history"]').addEventListener('click', () => navigate('/cases'));
  }
  shuffleExamples();
  const oneAtATime = tapGuard(400); // a quick second tap on × would remove the photo that slid into its place
  root.addEventListener('click', (e) => {
    const ex = e.target.closest('[data-example]'), refs = e.target.closest('[data-refs]'), act = e.target.closest('[data-act]');
    if (ex) { const box = root.querySelector('textarea'); if (box) { box.value = ex.dataset.example; grow(box); box.focus(); } return; }
    if (refs) { openRefs(Number(refs.dataset.refs)); return; }
    if (e.target.closest('[data-retry]')) { conv.retry(); return; }
    const del = e.target.closest('[data-del-photo]');
    if (del) { if (oneAtATime(e.timeStamp)) { conv.removePhoto(Number(del.dataset.delPhoto)); photoNote(''); } return; }
    if (!act) return;
    if (act.dataset.act === 'model') openModels();
    if (act.dataset.act === 'think') { conv.setThink(!conv.state.think); paintOptions(); }
    if (act.dataset.act === 'retry-config') { act.disabled = true; load().then((c) => { if (root) { render(el, { params: new URLSearchParams() }, c); } }); }
  });
  if (config.noKey) { root.classList.remove('has-turns'); return; }
  const form = root.querySelector('.composer'), box = root.querySelector('textarea');
  form.addEventListener('submit', (e) => { e.preventDefault(); if (streaming()) conv.stop(); else submit(box.value); });
  box.addEventListener('input', () => grow(box));
  root.querySelector('input[type="file"]')?.addEventListener('change', async (e) => { const r2 = await conv.addPhotos(e.target.files); e.target.value = ''; photoNote(r2.message); });
  // The photo button keeps the focus in the box: with the keyboard up, it stays up and the box with it,
  // and the photo menu opens from the button where it is (taking the focus dropped the keyboard and
  // the box fell to the bottom, leaving the menu hanging where the button had been).
  root.querySelector('.photo-btn')?.addEventListener('mousedown', (e) => e.preventDefault());
  paintOptions(); paintPhotos(); paint();
  update(r);
}

// Opened again while open (search → 问 AI, a case picked in 病例历史), or first drawn: show the case
// asked for; ask the handed-over question once.
export function update(r) {
  const want = r.params.get('case');
  if (want) {
    replaceURL('/ask');
    if (want !== convId) switchTo(want).then(() => { repaint(); root?.closest('.page')?.scrollTo({ top: 0 }); });
    return;
  }
  if (!root || cfg().noKey) return;
  const job = takeQuestion(r.params), box = root.querySelector('textarea');
  if (r.params.get('q')) replaceURL('/ask');
  if (!job) return;
  if (job.fill || streaming()) { box.value = job.fill ?? job.ask; grow(box); box.focus(); return; } // asked after this answer
  submit(job.ask);
}

// Closing only detaches the page: a running answer keeps streaming into the conversation.
export function destroy() { sheet?.close(); root = null; }
