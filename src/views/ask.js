// 病例助手: describe a case or ask a question; the site's matching knowledge appears beside an AI
// answer that cites it. The conversation lives only in this browser tab (sessionStorage).
// An answer keeps streaming while the visitor follows a knowledge chip or card elsewhere on the site:
// the conversation and the request belong to this module, not to the view, and coming back to
// 病例助手 attaches to the running answer again.
import { icon, esc, spBadge, urgencyBadge, entryHref } from '../util.js';
import { api, ApiError } from '../kb.js';
import { stripMarkup } from '../kb/text.js';
import { aiConfig, ask } from '../ai/client.js';
import { TRUNCATED, spOf, modelOnly, chipsHTML, answerHTML, footHTML, splitLive, toMessages, savedState, doseNoteHTML } from '../ai/turn.js';
import { pickExamples } from '../ai/examples.js';
import { modelOptions, visionDefault } from '../ai/models.js';
import { compressPhoto, MAX_PHOTOS } from '../ai/photo.js';
import { enhance } from '../motion.js';
import { footer } from './footer.js';

export const title = () => '病例助手';
export const load = () => aiConfig();

const STORE = 'va-ai', PENDING = 'va-ai-pending', MAX_CHARS = 2000;
const NOTE = 'AI 生成，仅供学习参考，不能代替执业兽医诊断；回答中的药物剂量仅供参考。照片和文字会发送给 AI 服务商处理，请不要拍到或输入主人的面部、姓名、电话等个人信息。';
const read = () => { try { return JSON.parse(sessionStorage.getItem(STORE)) ?? null; } catch { return null; } };
const write = (s) => { try { sessionStorage.setItem(STORE, JSON.stringify(s)); } catch { /* private mode: keep in memory only */ } };
// A question handed over by site search (main.js) — asked once. A link with ?q= only fills the box,
// so no other page can make the site spend AI calls by linking or framing.
const takePending = () => { try { const q = sessionStorage.getItem(PENDING); sessionStorage.removeItem(PENDING); return q; } catch { return null; } };

// state (the conversation), ctl (the running request) and the paint timer outlive the view; root and
// host are the view on screen (null while the visitor is on another page).
let state = null, root = null, host = null, ctl = null, cfg = null, paintTimer = 0;

const modelLabel = (id) => cfg?.models?.find((m) => m.id === id)?.label ?? id;
// Photos are offered only when some configured model can see them.
const canSee = () => !!cfg?.enabled && !!cfg.models?.some((m) => m.vision);
const streaming = () => state?.turns.at(-1)?.status === 'streaming';

function refCard(r, sp) {
  return `<a class="ask-ref" href="${entryHref(r, sp)}">
    <span class="t">${esc(r.name)}</span>
    <span class="m">${(r.species ?? []).map(spBadge).join('')}${urgencyBadge(r.urgency)}${r.type !== 'disease' ? `<span class="badge">${{ structure: '解剖结构', topic: '临床指引', reference: '临床速查' }[r.type] ?? ''}</span>` : ''}</span>
    ${r.summary ? `<span class="s">${esc(stripMarkup(r.summary))}</span>` : ''}</a>`;
}

// Each turn has stable parts — chips, answer, foot — so streaming can update the answer and foot
// alone, and links and cards elsewhere stay clickable while text arrives. A streaming answer is
// filled by paintLive and marked busy, so screen readers don't read half-written text.
function turnHTML(t, i, turns) {
  const live = t.status === 'streaming';
  return `<article class="ask-turn" data-turn="${i}">
    <div class="ask-q"><span class="who">问</span><p>${esc(t.q)}${t.photos ? `<span class="ask-q-photos">${icon('image')}附照片 ${t.photos} 张</span>` : ''}</p></div>
    <div class="ask-a"><div class="ask-chips">${chipsHTML(t)}</div><div class="ask-dose">${doseNoteHTML(t)}</div><div class="ai-answer"${live ? ' aria-busy="true"' : ''}>${live ? '' : answerHTML(t)}</div><div class="ask-foot">${footHTML(t, i === turns.length - 1, modelLabel)}</div></div>
  </article>`;
}
const refsHTML = (t) => (t?.refs?.length
  ? `<h3>本站相关知识 <span>${t.refs.length}</span></h3>${t.refs.map((x) => refCard(x, spOf(t.q))).join('')}`
  : `<h3>本站相关知识</h3><p class="note">${t && modelOnly(t) ? '本站没有检索到与这个问题相关的条目；这次的回答全部来自模型，未经本站核对。' : '提问后，这里会列出 AI 依据的站内条目：疾病、解剖结构和速查。'}</p>`);

function paint() {
  if (!root) return;
  const turns = state.turns, last = turns.at(-1), busy = last?.status === 'streaming';
  root.querySelector('#ask-thread').innerHTML = turns.map(turnHTML).join('');
  root.querySelector('#ask-refs').innerHTML = refsHTML(last);
  root.querySelector('#ask-send').innerHTML = busy ? `${icon('close')}停止` : `提问${icon('arrow', 'go')}`;
  root.querySelector('#ask-send').classList.toggle('stop', busy);
  root.querySelector('#ask-new').hidden = !turns.length;
  root.querySelector('#ask-examples').hidden = !!turns.length;
  root.classList.toggle('has-turns', !!turns.length);
  if (busy) paintLive();
}
// While streaming (at most every 60 ms): the finished lines are rendered only when another line
// completes, and only the line still being written is redrawn on every tick, so links already on
// screen stay put. The unfinished line sits inside the 模型补充 box when the answer has reached it.
function paintLive() {
  const i = state.turns.length - 1, t = state.turns[i], el = root?.querySelector(`[data-turn="${i}"]`);
  if (!el) return;
  const ans = el.querySelector('.ai-answer'), [done, tail] = splitLive(t.answer);
  const key = `${done.length}|${modelOnly(t)}`;
  if (ans.dataset.key !== key) {
    ans.dataset.key = key;
    ans.innerHTML = answerHTML(t, done);
    const last = ans.lastElementChild;
    (last?.classList.contains('ai-extra') ? last : ans).insertAdjacentHTML('beforeend', '<div class="ai-tail"></div>');
  }
  const tailEl = ans.querySelector('.ai-tail'), inBox = tailEl.parentElement !== ans;
  tailEl.innerHTML = answerHTML(t, tail, { bare: inBox, inBox });
  const dose = el.querySelector('.ask-dose'), note = doseNoteHTML(t);
  if (dose.vaHTML !== note) { dose.vaHTML = note; dose.innerHTML = note; }
  const foot = el.querySelector('.ask-foot'), html = footHTML(t, true, modelLabel);
  if (foot.vaHTML !== html) { foot.vaHTML = html; foot.innerHTML = html; } // unchanged: the spinner keeps turning
}
// A different three starters each visit (and after 新对话), and a fourth as the hint inside the box.
function shuffleExamples() {
  const [hint, ...chips] = pickExamples(4);
  root.querySelector('#ask-q').placeholder = `例：${hint}（Enter 发送，Shift+Enter 换行）`;
  root.querySelector('#ask-examples').innerHTML = chips.map((x) => `<button type="button" class="chip" data-example="${esc(x)}">${esc(x)}</button>`).join('');
}
// Each tick saves the conversation (so it survives leaving the page) and paints, if the page is open.
function tick() { paintTimer = 0; write(state); if (streaming()) paintLive(); else paint(); }
const tickSoon = () => { if (!paintTimer) paintTimer = setTimeout(tick, 60); };
// The knowledge for this answer arrives once (meta): chips and the side column, then they stay put.
function paintRefs() {
  if (!root) return;
  const i = state.turns.length - 1, el = root.querySelector(`[data-turn="${i}"]`);
  if (el) el.querySelector('.ask-chips').innerHTML = chipsHTML(state.turns[i]);
  root.querySelector('#ask-refs').innerHTML = refsHTML(state.turns[i]);
}
// Said once by screen readers (a visually hidden status region), instead of reading the stream.
function announce(msg) {
  const live = root?.querySelector('#ask-live');
  if (!live) return;
  live.textContent = '';
  setTimeout(() => { live.textContent = msg; }, 100);
}

async function submit(q) {
  q = q.trim();
  if (!q || streaming()) return;
  if ([...q].length > MAX_CHARS) { alert(`每条最多 ${MAX_CHARS} 字`); return; }
  if (state.photos.length && !useVisionModel()) return; // no model left that can see the photos
  const turn = { q, refs: [], answer: '', status: 'streaming', model: state.model, photos: state.photos.length };
  state.turns.push(turn);
  if (root) root.querySelector('#ask-q').value = '';
  write(state); paint();
  root?.querySelector(`[data-turn="${state.turns.length - 1}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  if (!cfg.enabled) return related(turn);
  ctl = new AbortController();
  const mine = ctl;
  try {
    await ask({ messages: toMessages(state.turns), model: state.model, think: state.think, signal: mine.signal, images: state.photos }, (event, data) => {
      if (mine !== ctl) return; // a newer conversation took over
      if (event === 'meta') { turn.refs = data.refs ?? []; turn.model = data.model; turn.meta = true; write(state); paintRefs(); return; }
      if (event === 'thinking') turn.thinking = true;
      else if (event === 'delta') turn.answer += data.t;
      else if (event === 'done') { turn.status = 'done'; if (TRUNCATED[data?.truncated]) turn.truncated = data.truncated; }
      else if (event === 'error') { turn.status = 'error'; turn.error = data.message; }
      tickSoon();
    });
    if (turn.status === 'streaming') { turn.status = 'error'; turn.error = '回答中途断开了，可以重试。'; }
  } catch (e) {
    if (e?.name === 'AbortError') turn.status = 'stopped';
    else { turn.status = 'error'; turn.error = e instanceof ApiError && e.status ? e.message : '网络连接失败，请检查网络后重试。'; }
  } finally {
    if (mine === ctl) {
      ctl = null; clearTimeout(paintTimer); paintTimer = 0; write(state); paint();
      if (turn.status === 'done') announce('回答已完成'); else if (turn.status === 'error') announce(turn.error);
    }
  }
}

// Without AI the page still answers half the question: the site's own matching knowledge.
// (offline: this text is the page's, not the model's.)
async function related(turn) {
  const why = cfg.error ? 'AI 配置暂时无法读取' : 'AI 暂未开通';
  turn.offline = true;
  try {
    const j = await api.search(turn.q);
    turn.refs = j.groups.flatMap((g) => g.items).slice(0, 8).map((x) => ({ ...x, summary: x.snippet }));
    turn.answer = turn.refs.length ? `${why}。左侧是本站与这段描述最相关的知识条目。` : `${why}，本站也没有找到相关条目。换个说法，或用更具体的症状试试。`;
    turn.status = 'done';
  } catch { turn.status = 'error'; turn.error = '搜索暂时不可用，请稍后再试。'; }
  write(state); paint();
}

// ───────── Photos of the case (sent with every question until 新对话) ─────────
function photoNote(msg) {
  const el = root?.querySelector('#ask-photo-note');
  if (!el) return;
  el.textContent = msg; el.hidden = !msg;
}
// With photos, only models that can see are selectable; switch to one (and say so) when needed.
// Returns false when no configured model can see the photos.
function useVisionModel() {
  if (!state.photos.length) return true;
  const v = visionDefault(cfg.models ?? [], state.model);
  if (!v) { photoNote('当前没有能看图片的模型，请先删掉照片再提问。'); return false; }
  if (v !== state.model) { state.model = v; write(state); paintModels(); photoNote(`已切换到能看图的模型：${modelLabel(v)}`); announce(`已切换到能看图的模型：${modelLabel(v)}`); }
  return true;
}
function paintModels() {
  const sel = root?.querySelector('#ask-model');
  if (sel) sel.innerHTML = modelOptions(cfg.models, state.model, { needVision: state.photos.length > 0 });
}
function paintPhotos() {
  if (!root || !canSee()) return;
  const n = state.photos.length, tray = root.querySelector('#ask-photos'), add = root.querySelector('#ask-add-photo');
  tray.hidden = !n;
  tray.innerHTML = n ? `<span class="lbl">本病例的照片 ${n}/${MAX_PHOTOS}</span>${state.photos.map((src, i) => `<figure class="ask-photo"><img src="${src}" alt="第 ${i + 1} 张照片"><button type="button" data-del-photo="${i}" aria-label="删除第 ${i + 1} 张照片">${icon('close')}</button></figure>`).join('')}` : '';
  add.disabled = n >= MAX_PHOTOS;
  add.title = n >= MAX_PHOTOS ? `每个病例最多 ${MAX_PHOTOS} 张，可以先删掉不需要的` : '拍照或从相册选择；电脑上也可以拖入或粘贴';
  paintModels();
}
async function addPhotos(files) {
  const images = [...files].filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
  if (!images.length) return;
  let failed = 0, over = 0;
  for (const f of images) {
    if (state.photos.length >= MAX_PHOTOS) { over++; continue; }
    try { state.photos.push(await compressPhoto(f)); } catch { failed++; }
  }
  write(state); paintPhotos();
  const msgs = [];
  if (failed) msgs.push(`${failed} 张照片打不开（可能是 HEIC 格式），请换成 JPG 或截图后再试。`);
  if (over) msgs.push(`每个病例最多 ${MAX_PHOTOS} 张，另外 ${over} 张没有加入。`);
  photoNote(msgs.join(''));
  if (!msgs.length) useVisionModel();
}

const offHTML = (again = false) => {
  if (cfg.enabled) return '';
  if (!cfg.error) return '<p class="ask-off">AI 暂未开通：提问后会先列出本站的相关知识。</p>';
  return `<p class="ask-off" id="ask-off">${icon('alert')}<span>AI 配置暂时无法读取${again ? '，请稍后再试' : ''}。现在提问会先列出本站的相关知识。</span><button type="button" class="linkish" id="ask-cfg-retry">${icon('reset')}重试</button></p>`;
};
// 重试 for an unreadable config: read it again and, once it works, draw the page with AI.
async function retryConfig() {
  const btn = root.querySelector('#ask-cfg-retry');
  btn.disabled = true;
  const c = await aiConfig();
  if (!root) return; // left the page meanwhile
  if (c.error) { root.querySelector('#ask-off').outerHTML = offHTML(true); return; }
  const el = host;
  render(el, { params: new URLSearchParams() }, c);
  enhance(el);
  root.querySelector('#ask-q').focus({ preventScroll: true }); // the 重试 button is gone
}

export function render(el, r, config) {
  cfg = config; host = el;
  if (!state) { // first visit since the page loaded: the conversation saved in this tab
    state = { turns: [], model: cfg.default, think: false, photos: [], ...savedState(read()) };
    state.turns = state.turns.map((t) => (t.status === 'streaming' ? { ...t, status: 'stopped' } : t)); // a reload cut it off
  }
  if (!cfg.error && !cfg.models?.some((m) => m.id === state.model)) state.model = cfg.default; // unreadable config: keep the choice
  el.innerHTML = `<div class="wrap ask">
    <div class="page-head"><div class="eyebrow" data-reveal>病例助手 · AI</div><h1 data-reveal style="--i:1">描述病例，找到对应的知识</h1><span class="latin" data-reveal style="--i:2">Consilium clinicum</span>
      <p data-reveal style="--i:3">输入病例描述或临床问题，也可以附上照片。左侧是本站对应的知识条目，右侧是 AI 依据这些条目给出的分析和处理思路：先排除的急症、可能的诊断、建议的检查、处理建议、还要问主人的问题。问完主人后直接按编号回复，助手会更新判断。<b>剂量仅供参考。</b></p>
      <div class="callout info ask-disclaimer" data-reveal style="--i:4">${icon('info')}<span>${NOTE}</span></div></div>
    <div class="ask-layout">
      <aside class="ask-refs card" id="ask-refs"></aside>
      <section class="ask-main">
        <div id="ask-thread"></div>
        <p class="sr-only" role="status" id="ask-live"></p>
        <form class="ask-box card" id="ask-form">
          ${offHTML()}
          ${canSee() ? '<div class="ask-photos" id="ask-photos" hidden></div>' : ''}
          <textarea id="ask-q" rows="3" maxlength="${MAX_CHARS}" aria-label="病例描述或问题"></textarea>
          <div class="ask-examples" id="ask-examples"></div>
          <p class="ask-photo-note" id="ask-photo-note" role="status" hidden></p>
          <div class="ask-ctrl">
            ${canSee() ? `<button type="button" class="linkish" id="ask-add-photo">${icon('image')}添加照片</button><input type="file" id="ask-file" accept="image/*" multiple hidden>` : ''}
            ${cfg.enabled ? `<label class="ask-sel">模型 <select id="ask-model">${modelOptions(cfg.models, state.model)}</select></label>
            <label class="ask-think" title="更慢，适合复杂病例"><input type="checkbox" id="ask-think"${state.think ? ' checked' : ''}> 深度思考</label>` : ''}
            <button type="button" class="linkish" id="ask-new">${icon('reset')}新对话</button>
            <button type="submit" class="btn primary sm" id="ask-send"></button>
          </div>
          <p class="ask-note">${NOTE}</p>
        </form>
      </section>
    </div>
  </div>${footer()}`;
  root = el.querySelector('.ask');
  const qBox = root.querySelector('#ask-q');
  root.querySelector('#ask-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (streaming()) { ctl?.abort(); return; }
    submit(qBox.value);
  });
  qBox.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if (!streaming()) root.querySelector('#ask-form').requestSubmit(); // only the button stops an answer
    }
  });
  root.querySelector('#ask-model')?.addEventListener('change', (e) => { state.model = e.target.value; write(state); });
  root.querySelector('#ask-think')?.addEventListener('change', (e) => { state.think = e.target.checked; write(state); });
  root.querySelector('#ask-new').addEventListener('click', () => { ctl?.abort(); ctl = null; state.turns = []; state.photos = []; write(state); shuffleExamples(); paint(); paintPhotos(); photoNote(''); qBox.focus(); });
  if (canSee()) {
    const file = root.querySelector('#ask-file');
    root.querySelector('#ask-add-photo').addEventListener('click', () => file.click());
    file.addEventListener('change', () => { addPhotos(file.files); file.value = ''; });
    const form = root.querySelector('#ask-form');
    form.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
    form.addEventListener('drop', (e) => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); addPhotos(e.dataTransfer.files); });
    qBox.addEventListener('paste', (e) => { const fs = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/')); if (fs.length) { e.preventDefault(); addPhotos(fs); } });
    root.querySelector('#ask-photos').addEventListener('click', (e) => {
      const b = e.target.closest('[data-del-photo]'); if (!b) return;
      state.photos.splice(Number(b.dataset.delPhoto), 1); write(state); paintPhotos(); photoNote('');
      (root.querySelector('[data-del-photo]') ?? root.querySelector('#ask-add-photo')).focus();
    });
  }
  root.addEventListener('click', (e) => {
    const ex = e.target.closest('[data-example]');
    if (ex) { qBox.value = ex.dataset.example; qBox.focus(); return; }
    if (e.target.closest('#ask-cfg-retry')) { retryConfig(); return; }
    if (e.target.closest('[data-retry]')) { ctl?.abort(); ctl = null; const t = state.turns.pop(); submit(t.q); } // offered on the last turn only
  });
  shuffleExamples();
  paintPhotos();
  paint(); // a running answer (asked before the visitor left) is drawn and keeps updating here
  update(r);
}

export function update(r) {
  if (!root) return;
  const pending = takePending(), q = r.params.get('q');
  if (q) {
    window.history.replaceState(window.history.state, '', '#/ask');
    if (!pending) { const box = root.querySelector('#ask-q'); box.value = q.slice(0, MAX_CHARS); box.focus(); }
  }
  if (pending) {
    if (streaming()) { const box = root.querySelector('#ask-q'); box.value = pending; box.focus(); } // ask it after this answer
    else submit(pending);
  }
}

// Leaving the page only detaches the view: a running answer keeps streaming into the conversation
// (saved on every tick); leaving the site or closing the tab ends it.
export function destroy() { if (state) write(state); root = null; host = null; }
