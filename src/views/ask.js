// 病例助手: describe a case or ask a question; the site's matching knowledge appears beside an AI
// answer that cites it. The conversation lives only in this browser tab (sessionStorage).
import { icon, esc, spBadge, urgencyBadge, entryHref } from '../util.js';
import { api, ApiError } from '../kb.js';
import { stripMarkup } from '../kb/text.js';
import { aiConfig, ask } from '../ai/client.js';
import { renderAnswer } from '../ai/render.js';
import { pickExamples } from '../ai/examples.js';
import { modelOptions } from '../ai/models.js';
import { footer } from './footer.js';

export const title = () => '病例助手';
export const load = () => aiConfig();

const STORE = 'va-ai', PENDING = 'va-ai-pending', MAX_CHARS = 2000;
const read = () => { try { return JSON.parse(sessionStorage.getItem(STORE)) ?? null; } catch { return null; } };
const write = (s) => { try { sessionStorage.setItem(STORE, JSON.stringify(s)); } catch { /* private mode: keep in memory only */ } };
// A question handed over by site search (main.js) — asked once. A link with ?q= only fills the box,
// so no other page can make the site spend AI calls by linking or framing.
const takePending = () => { try { const q = sessionStorage.getItem(PENDING); sessionStorage.removeItem(PENDING); return q; } catch { return null; } };

let state = null, root = null, ctl = null, cfg = null, paintTimer = 0;

// API messages: every finished question and answer, oldest first, then the new question.
const toMessages = (turns) => turns.flatMap((t) => (t.answer.trim() ? [{ role: 'user', content: t.q }, { role: 'assistant', content: t.answer }] : [{ role: 'user', content: t.q }]));
// A question about cats opens structures on the cat model.
const spOf = (q) => (/猫/.test(q) && !/犬|狗/.test(q) ? 'cat' : undefined);
const refMap = (refs, sp) => new Map((refs ?? []).map((r) => [r.id, { href: entryHref(r, sp), name: r.name }]));
const modelLabel = (id) => cfg?.models?.find((m) => m.id === id)?.label ?? id;

function refCard(r, sp) {
  return `<a class="ask-ref" href="${entryHref(r, sp)}">
    <span class="t">${esc(r.name)}</span>
    <span class="m">${(r.species ?? []).map(spBadge).join('')}${urgencyBadge(r.urgency)}${r.type !== 'disease' ? `<span class="badge">${{ structure: '解剖结构', topic: '临床指引', reference: '临床速查' }[r.type] ?? ''}</span>` : ''}</span>
    ${r.summary ? `<span class="s">${esc(stripMarkup(r.summary))}</span>` : ''}</a>`;
}

// Each turn has stable parts — chips, answer, foot — so streaming can update the answer and foot
// alone, and links and cards elsewhere stay clickable while text arrives.
const chipsHTML = (t) => (t.refs?.length ? `<span>参考了本站 ${t.refs.length} 条知识</span>${t.refs.map((r) => `<a class="chip" href="${entryHref(r, spOf(t.q))}">${esc(r.name)}</a>`).join('')}` : '');
const answerHTML = (t) => (t.answer ? renderAnswer(t.answer, refMap(t.refs, spOf(t.q))) : '');
function footHTML(t, last) {
  if (t.status === 'streaming') return `<div class="ask-status"><span class="spinner sm"></span>${t.answer ? '正在生成…' : t.thinking ? '正在深度思考…' : '正在检索本站知识并生成回答…'}</div>`;
  if (t.status === 'error') return `<div class="ask-status err">${icon('alert')}${esc(t.error)}${last ? ` <button class="linkish" data-retry>${icon('reset')}重试</button>` : ''}</div>`;
  if (t.status === 'stopped') return '<div class="ask-status">已停止</div>';
  return t.model ? `<div class="ask-model">${esc(modelLabel(t.model))}</div>` : '';
}
function turnHTML(t, i, turns) {
  return `<article class="ask-turn" data-turn="${i}">
    <div class="ask-q"><span class="who">问</span><p>${esc(t.q)}</p></div>
    <div class="ask-a"><div class="ask-chips">${chipsHTML(t)}</div><div class="ai-answer" aria-live="polite">${answerHTML(t)}</div><div class="ask-foot">${footHTML(t, i === turns.length - 1)}</div></div>
  </article>`;
}
const refsHTML = (t) => (t?.refs?.length
  ? `<h3>本站相关知识 <span>${t.refs.length}</span></h3>${t.refs.map((x) => refCard(x, spOf(t.q))).join('')}`
  : '<h3>本站相关知识</h3><p class="note">提问后，这里会列出 AI 依据的站内条目：疾病、解剖结构和速查。</p>');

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
}
// While streaming: only the last turn's answer and foot change (at most every 60 ms).
function paintLive() {
  paintTimer = 0;
  const i = state.turns.length - 1, t = state.turns[i], el = root?.querySelector(`[data-turn="${i}"]`);
  if (!el) return;
  el.querySelector('.ai-answer').innerHTML = answerHTML(t);
  el.querySelector('.ask-foot').innerHTML = footHTML(t, true);
}
// A different three starters each visit (and after 新对话), and a fourth as the hint inside the box.
function shuffleExamples() {
  const [hint, ...chips] = pickExamples(4);
  root.querySelector('#ask-q').placeholder = `例：${hint}（Enter 发送，Shift+Enter 换行）`;
  root.querySelector('#ask-examples').innerHTML = chips.map((x) => `<button type="button" class="chip" data-example="${esc(x)}">${esc(x)}</button>`).join('');
}
const paintSoon = () => { if (!paintTimer) paintTimer = setTimeout(paintLive, 60); };
// The knowledge for this answer arrives once (meta): chips and the side column, then they stay put.
function paintRefs() {
  const i = state.turns.length - 1, el = root?.querySelector(`[data-turn="${i}"]`);
  if (el) el.querySelector('.ask-chips').innerHTML = chipsHTML(state.turns[i]);
  root.querySelector('#ask-refs').innerHTML = refsHTML(state.turns[i]);
}

async function submit(q) {
  q = q.trim();
  if (!q || state.turns.at(-1)?.status === 'streaming') return;
  if ([...q].length > MAX_CHARS) { alert(`每条最多 ${MAX_CHARS} 字`); return; }
  const turn = { q, refs: [], answer: '', status: 'streaming', model: state.model };
  state.turns.push(turn);
  root.querySelector('#ask-q').value = '';
  paint();
  root.querySelector(`[data-turn="${state.turns.length - 1}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  if (!cfg.enabled) return related(turn);
  ctl = new AbortController();
  const mine = ctl;
  try {
    await ask({ messages: toMessages(state.turns), model: state.model, think: state.think, signal: mine.signal }, (event, data) => {
      if (mine !== ctl) return; // a newer conversation took over
      if (event === 'meta') { turn.refs = data.refs; turn.model = data.model; paintRefs(); return; }
      if (event === 'thinking') turn.thinking = true;
      else if (event === 'delta') turn.answer += data.t;
      else if (event === 'done') turn.status = 'done';
      else if (event === 'error') { turn.status = 'error'; turn.error = data.message; }
      paintSoon();
    });
    if (turn.status === 'streaming') { turn.status = 'error'; turn.error = '回答中途断开了，可以重试。'; }
  } catch (e) {
    if (e?.name === 'AbortError') turn.status = 'stopped';
    else { turn.status = 'error'; turn.error = e instanceof ApiError && e.status ? e.message : '网络连接失败，请检查网络后重试。'; }
  } finally {
    if (mine === ctl) { ctl = null; clearTimeout(paintTimer); paintTimer = 0; write(state); paint(); }
  }
}

// Without AI the page still answers half the question: the site's own matching knowledge.
async function related(turn) {
  try {
    const j = await api.search(turn.q);
    turn.refs = j.groups.flatMap((g) => g.items).slice(0, 8).map((x) => ({ ...x, summary: x.snippet }));
    turn.answer = turn.refs.length ? 'AI 暂未开通。左侧是本站与这段描述最相关的知识条目。' : 'AI 暂未开通，本站也没有找到相关条目。换个说法，或用更具体的症状试试。';
    turn.status = 'done';
  } catch { turn.status = 'error'; turn.error = '搜索暂时不可用，请稍后再试。'; }
  write(state); paint();
}

export function render(el, r, config) {
  cfg = config;
  const saved = read();
  state = { turns: [], model: cfg.default, think: false, ...saved };
  state.turns = state.turns.map((t) => (t.status === 'streaming' ? { ...t, status: 'stopped' } : t)); // a reload cut it off
  if (!cfg.models?.some((m) => m.id === state.model)) state.model = cfg.default;
  el.innerHTML = `<div class="wrap ask">
    <div class="page-head"><div class="eyebrow" data-reveal>病例助手 · AI</div><h1 data-reveal style="--i:1">描述病例，找到对应的知识</h1><span class="latin" data-reveal style="--i:2">Consilium clinicum</span>
      <p data-reveal style="--i:3">输入病例描述或临床问题。左侧是本站对应的知识条目，右侧是 AI 依据这些条目给出的分析和处理思路：先排除的急症、可能的诊断、建议的检查、还要问主人的问题。<b>不提供药物剂量。</b></p></div>
    <div class="ask-layout">
      <aside class="ask-refs card" id="ask-refs"></aside>
      <section class="ask-main">
        <div id="ask-thread"></div>
        <form class="ask-box card" id="ask-form">
          ${cfg.enabled ? '' : '<p class="ask-off">AI 暂未开通：提问后会先列出本站的相关知识。</p>'}
          <textarea id="ask-q" rows="3" maxlength="${MAX_CHARS}" aria-label="病例描述或问题"></textarea>
          <div class="ask-examples" id="ask-examples"></div>
          <div class="ask-ctrl">
            ${cfg.enabled ? `<label class="ask-sel">模型 <select id="ask-model">${modelOptions(cfg.models, state.model)}</select></label>
            <label class="ask-think" title="更慢，适合复杂病例"><input type="checkbox" id="ask-think"${state.think ? ' checked' : ''}> 深度思考</label>` : ''}
            <button type="button" class="linkish" id="ask-new">${icon('reset')}新对话</button>
            <button type="submit" class="btn primary sm" id="ask-send"></button>
          </div>
          <p class="ask-note">AI 生成，仅供学习参考，不能代替执业兽医诊断；不提供药物剂量。问题会发送给 AI 服务商处理，请不要输入主人姓名、电话等个人信息。</p>
        </form>
      </section>
    </div>
  </div>${footer()}`;
  root = el.querySelector('.ask');
  const qBox = root.querySelector('#ask-q');
  root.querySelector('#ask-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (state.turns.at(-1)?.status === 'streaming') { ctl?.abort(); return; }
    submit(qBox.value);
  });
  qBox.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if (state.turns.at(-1)?.status !== 'streaming') root.querySelector('#ask-form').requestSubmit(); // only the button stops an answer
    }
  });
  root.querySelector('#ask-model')?.addEventListener('change', (e) => { state.model = e.target.value; write(state); });
  root.querySelector('#ask-think')?.addEventListener('change', (e) => { state.think = e.target.checked; write(state); });
  root.querySelector('#ask-new').addEventListener('click', () => { ctl?.abort(); ctl = null; state.turns = []; write(state); shuffleExamples(); paint(); qBox.focus(); });
  root.addEventListener('click', (e) => {
    const ex = e.target.closest('[data-example]');
    if (ex) { qBox.value = ex.dataset.example; qBox.focus(); return; }
    if (e.target.closest('[data-retry]')) { ctl?.abort(); ctl = null; const t = state.turns.pop(); submit(t.q); } // offered on the last turn only
  });
  shuffleExamples();
  paint();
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
    if (state.turns.at(-1)?.status === 'streaming') { const box = root.querySelector('#ask-q'); box.value = pending; box.focus(); } // ask it after this answer
    else submit(pending);
  }
}

export function destroy() { ctl?.abort(); ctl = null; clearTimeout(paintTimer); paintTimer = 0; if (state) write(state); root = null; }
