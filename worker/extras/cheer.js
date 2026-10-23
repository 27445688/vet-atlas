// The owner's search note (src/extras/search-notes.js → POST /api/ai/cheer): two paragraphs written fresh by
// Qwen on every search, each by its own request (both sent at once), so neither follows the other.
//   1. Encouragement and praise, from the very first prompt: a random theme and tone, no examples, and
//      (the owner's call) no longer told to say “你”, so not every paragraph opens with it. One that
//      repeats a recent text, or mentions work (never named in the prompt), is written again.
//   2. Chosen at random by the server: a classic line (the model writes the line, the author and the
//      book) or the model's own short review of a book, labelled 书评. Both are always shown; a doubtful
//      classic line is marked “（出处待考）”. A checked line from src/extras/quotes.js is used only when the
//      model gave none, or one she saw lately.
// The name searched for is never sent to the provider. Kept apart from 病例助手: it shares only the
// provider client (ai/models.js, ai/stream.js) and the request helpers (http.js).
import { PROVIDERS } from '../ai/models.js';
import { streamChat, AiError } from '../ai/stream.js';
import { json as jsonOf, NO_STORE, originOk, readCapped, isAppOrigin, userKey } from '../http.js';
import { QUOTES, CHEERS, formatQuote, formatReview } from '../../src/extras/quotes.js';

export const CHEER_MODEL = 'qwen3.7-plus'; // writes better than flash at a similar speed; CHEER_MODEL in env overrides it

// The first prompt's themes and tones (its two about work and a hard day are left out).
export const THEMES = ['认真生活', '温柔', '勇气', '坚持', '笑容', '好好休息', '成长', '善良', '自信', '把平凡的日子过得有滋味', '面对困难', '做自己', '小小的进步', '值得被喜欢', '照顾好自己', '对未来的期待', '独处时的从容', '真诚待人'];
const TONES = ['像朋友之间的轻声鼓励', '像一封短信里的一句话', '带一点诗意', '简单直接、真诚', '带一点轻松的幽默'];
const MAX_RECENT = 6;

// Where the classic line or the reviewed book comes from, so the second paragraph varies too.
const QUOTE_FIELDS = ['中国古典诗词', '中国古代经典（如《论语》《庄子》《史记》）', '中国现当代文学（小说、散文、诗歌）', '外国经典小说', '外国诗歌或散文'];
const REVIEW_FIELDS = ['中国现当代小说', '中国散文或随笔', '外国经典小说', '外国当代小说', '传记或非虚构', '诗集'];
// Lines that circulate under a famous name but are not in the book: shown, but marked “（出处待考）”.
// Add a line here when one turns up (a short distinctive part of it is enough).
const FAKES = [
  '六便士，他却抬头', '我用尽了全力，过着平凡的一生', '我们曾如此渴望命运的波澜', '生命中曾经有过的所有灿烂',
  '摆脱他人的期待，找到真正的自己', '你若安好便是晴天', '岁月静好',
  '在乌云周围寻索着浪漫的微光', // attributed to 村上春树《海边的卡夫卡》; no source (2026-10-21)
];
const at = (list, random) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

const TEXT_SYSTEM = '你是一位温暖、真诚的朋友，擅长写简短的鼓励和夸赞。';
const textPrompt = (theme, tone, recent) => `写一段给一位女生的鼓励和夸赞的话，围绕“${theme}”，语气${tone}。要求：简体中文；只写一段，1 到 3 句，40 到 90 字；真诚、具体、不肉麻；不要标题、引号、表情符号，也不要提到 AI。${recent.length ? `
最近已经写过下面这些，这次的意思和句式都换一换：
${recent.map((r) => `· ${r.text}`).join('\n')}` : ''}`;

const EXTRA_SYSTEM = '你读过很多书，对名句的出处非常严谨。你只按要求输出一个 JSON 对象，不加别的文字。';
const quotePrompt = (field) => `写一句温暖、给人力量的经典语句，这次从${field}里找。只输出一个 JSON 对象：{"quote": "……", "author": "……", "book": "……", "sure": true}
- 必须是书中（或诗文中）真实存在的原句，并且是广为流传、你非常确定原文和出处的；不要改写，不要拼接，不要自己创作。
- quote 只写原句本身，不加引号。author 写作者（古代经典如《论语》可以留空），book 写书名或篇名，不加书名号。原句、作者、书名必须真实对应。
- 原句、作者、书名都用中文：外国作品用通行的中文译文和中文译名，不写外文。
- 不要用流传很广但并非出自原书的伪名言，例如“满地都是六便士，他却抬头看见了月亮”“我用尽了全力，过着平凡的一生”，以及网上署名杨绛、三毛、张爱玲但查无出处的句子。
- 如果没有非常确定的句子，就选你最有把握的那句最著名的原句。
- sure：如果你对这句话的原文或出处没有百分之百把握，填 false（页面会在后面标注“出处待考”），但仍然把它写出来；有把握就填 true。`;
const reviewPrompt = (field) => `从${field}里挑一本真实存在、广为人知的书，写一句书评。只输出一个 JSON 对象：{"review": "……", "author": "……", "book": "……"}
- author 写作者，book 写书名，不加书名号；书名和作者必须真实对应。
- 书评 1 到 2 句，30 到 60 个字，写这本书带给读者的东西：只写读后的感受和这本书想告诉人的道理，不复述情节，不写人物名字和具体细节，不引用、也不编造书中的句子。
- 不加引号，不写“书评”二字，不重复书名，也不写作者名（前面会标出“作者《书名》”），直接从这本书带给人的东西说起。`;
// What she saw recently, for the second paragraph: don't pick these books and lines again.
const avoidExtras = (recent) => (recent.some((r) => r.extra) ? `
- 最近已经用过下面这些书和句子，这次换别的：
${recent.filter((r) => r.extra).map((r) => `  · ${r.extra}`).join('\n')}` : '');

// random, recent ([{ text, extra }] she saw lately, newest first) → { mode: 'quote' | 'review', recent,
// text, extra }: the messages for each paragraph's request.
export function planCheer(random = Math.random, recent = []) {
  recent = recent.slice(0, MAX_RECENT);
  const mode = random() < 0.5 ? 'quote' : 'review';
  const field = at(mode === 'quote' ? QUOTE_FIELDS : REVIEW_FIELDS, random);
  const theme = at(THEMES, random), tone = at(TONES, random);
  const ask = (system, user) => [{ role: 'system', content: system }, { role: 'user', content: user }];
  return {
    mode, recent,
    text: ask(TEXT_SYSTEM, textPrompt(theme, tone, recent)),
    extra: ask(EXTRA_SYSTEM, (mode === 'quote' ? quotePrompt : reviewPrompt)(field) + avoidExtras(recent)),
  };
}

// The first paragraph, without quotes, headings or list marks.
export const cleanCheer = (s) => (String(s ?? '').replace(/[“”"「」『』]/g, '').replace(/^\s*(?:#+|[-*•])\s*/gm, '')
  .split(/\n+/).map((x) => x.trim()).find(Boolean) ?? '').slice(0, 200);

const LATIN = /[A-Za-z]{2,}/, CJK = /\p{Script=Han}/u;
const bare = (v, max) => { const t = String(v ?? '').trim().replace(/^[《“"「]+|[》”"」]+$/g, '').trim(); return t && t.length <= max ? t : ''; };
// A classic line, always shown; marked “（出处待考）” when it is doubtful: a known misattribution, not
// in Chinese, no book, or the model itself wasn't sure. A line that matches the checked library is not.
const DOUBT = '（出处待考）';
const plain = (t) => t.replace(/[。！？；.!?]+$/, '');
function quoteOf(o) {
  const line = String(o?.quote ?? '').trim().replace(/^[“"「『]+|[”"」』]+$/g, '').trim();
  if (line.length < 2) return null;
  const book = bare(o?.book, 60), author = bare(o?.author, 40);
  const ended = /[。！？；…”’」』.!?]$/.test(line) ? line : `${line}。`;
  const by = book ? `${author}《${book}》` : author;
  const shown = by ? `“${ended}”——${by}` : `“${ended}”`;
  const checked = QUOTES.some((q) => plain(q.text) === plain(line));
  const doubtful = !checked && (o?.sure === false || !book || FAKES.some((f) => line.includes(f)) || LATIN.test(line) || !CJK.test(book) || (author && !CJK.test(author)));
  return doubtful ? `${shown}${DOUBT}` : shown;
}
// A review is the model's own words about a book: shown as written (without a repeated “作者《书名》：”).
function reviewOf(o) {
  const r = String(o?.review ?? '').trim().replace(/^书评[:：]\s*/, '').replace(/^[^：:《]{0,30}《[^》]+》[：:]\s*/, '').slice(0, 300);
  if (!r) return null;
  const book = bare(o?.book, 60), author = bare(o?.author, 40);
  return book ? formatReview({ title: book, author }, r) : `书评：${r}`;
}

// The second request's output → the paragraph as shown, or null when there is none, or it is a book or
// line she saw lately.
export function parseExtra(raw, plan) {
  let obj = null;
  const json = String(raw ?? '').match(/\{[\s\S]*\}/);
  if (json) { try { obj = JSON.parse(json[0]); } catch { obj = null; } }
  const extra = obj ? (plan.mode === 'quote' ? quoteOf(obj) : reviewOf(obj)) : null;
  if (!extra) return null;
  const seen = (plan.recent ?? []).map((r) => r.extra).filter(Boolean);
  const book = extra.match(/《[^》]+》/)?.[0], line = extra.match(/^“(.{0,12})/)?.[1];
  return seen.some((x) => (plan.mode === 'review' && book && x.includes(book)) || (line && x.includes(line))) ? null : extra;
}
// A checked line from the library she hasn't seen lately.
function libraryLine(recent, random) {
  const all = QUOTES.map(formatQuote), seen = recent.map((r) => r.extra);
  const unused = all.filter((q) => !seen.includes(q));
  return at(unused.length ? unused : all, random);
}

const TEXT_PARAMS = { max_tokens: 200, temperature: 1, presence_penalty: 0.6 };
const EXTRA_PARAMS = { max_tokens: 300, temperature: 0.95, presence_penalty: 0.6 };
// One request to Qwen → the raw answer.
async function complete(env, messages, params, fetchImpl, signal) {
  const p = PROVIDERS.dashscope;
  let raw = '';
  const events = streamChat({
    baseUrl: env[p.baseVar] || p.base, key: env[p.keyVar], model: env.CHEER_MODEL || CHEER_MODEL,
    messages, extra: { ...p.body(false), ...params }, fetchImpl, signal,
  });
  for await (const ev of events) if (ev.type === 'delta') raw += ev.text;
  return raw;
}

// Longest run of characters two texts share (both are short: ≤ a few hundred characters).
function sharedRun(a, b) {
  let best = 0;
  const prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    let diag = 0;
    for (let j = 1; j <= b.length; j++) {
      const keep = prev[j];
      prev[j] = a[i - 1] === b[j - 1] ? diag + 1 : 0;
      if (prev[j] > best) best = prev[j];
      diag = keep;
    }
  }
  return best;
}
const repeats = (text, recent) => recent.some((r) => sharedRun(text, r.text ?? '') >= 10);
// The owner asked for no work at all in the first paragraph (she is tired of it already).
const WORK = /上班|下班|加班|工作|通勤|写字楼|同事|领导|老板|职场|打卡|开会|地铁|公交/;

// From Cloudflare's edge, a request to DashScope now and then stalls for tens of seconds. So: if the
// first request hasn't answered after hedgeMs (or has already failed, or its answer isn't good), a
// second one is sent; the first good answer wins and the other is cancelled. An answer that isn't good
// is still used if nothing better comes. After capMs, or when signal aborts, everything is cancelled.
// run(signal) → answer; resolves { value, good }.
function hedged(run, good, { signal, hedgeMs, capMs }) {
  const ctls = [];
  return new Promise((resolve, reject) => {
    let settled = false, running = 0, started = 0, lastError = null, backup = null, hedge, cap;
    const finish = (fn, v) => {
      if (settled) return;
      settled = true; clearTimeout(hedge); clearTimeout(cap); signal?.removeEventListener('abort', stop);
      ctls.forEach((c) => c.abort()); fn(v);
    };
    const giveUp = () => (backup !== null
      ? finish(resolve, { value: backup, good: false })
      : finish(reject, lastError ?? new AiError('upstream', 'timeout')));
    const next = () => { if (started < 2) start(); else if (!running) giveUp(); };
    const start = () => {
      if (settled || started >= 2) return;
      started++; running++;
      const ctl = new AbortController();
      ctls.push(ctl);
      run(ctl.signal).then((r) => {
        running--;
        if (good(r)) return finish(resolve, { value: r, good: true });
        backup ??= r;
        next();
      }, (e) => { running--; lastError = e; next(); });
    };
    const stop = () => finish(reject, new AiError('upstream', 'aborted'));
    if (signal?.aborted) return stop();
    signal?.addEventListener('abort', stop);
    hedge = setTimeout(start, hedgeMs);
    cap = setTimeout(() => { lastError ??= new AiError('upstream', 'timeout'); giveUp(); }, capMs);
    start();
  });
}

// → { text, extra }. The two paragraphs are asked for at the same time, each on its own. Without a
// first paragraph the whole note fails (the page shows its own two); without a second, a checked line
// from the library is used.
export async function writeCheer(env, { fetchImpl = fetch, random = Math.random, signal, recent = [], hedgeMs = 7000, capMs = 20000 } = {}) {
  const plan = planCheer(random, recent);
  const all = new AbortController(), stop = () => all.abort();
  if (signal?.aborted) stop();
  signal?.addEventListener('abort', stop);
  const opts = { signal: all.signal, hedgeMs, capMs };
  const text = hedged(async (s) => {
    const t = cleanCheer(await complete(env, plan.text, TEXT_PARAMS, fetchImpl, s));
    if (!t) throw new AiError('empty');
    return t;
  }, (t) => !WORK.test(t) && !repeats(t, plan.recent), opts).then(({ value }) => (WORK.test(value) ? at(CHEERS, random) : value));
  const extra = hedged(async (s) => parseExtra(await complete(env, plan.extra, EXTRA_PARAMS, fetchImpl, s), plan), (x) => x !== null, opts)
    .then(({ value }) => value ?? libraryLine(plan.recent, random), () => libraryLine(plan.recent, random));
  try {
    return { text: await text, extra: await extra };
  } finally {
    stop();
    signal?.removeEventListener('abort', stop);
  }
}

// POST /api/ai/cheer → { text, extra }. Any failure is a 502/503 and the page shows its own two paragraphs.
const json = (body, status = 200) => jsonOf(body, status, NO_STORE);
// The paragraphs the visitor saw lately (sent by the page, so a new one can differ): at most 6, each cut short.
async function recentOf(request) {
  let body = null;
  try { body = JSON.parse((await readCapped(request, 16 * 1024)) ?? 'null'); } catch { return []; }
  if (!Array.isArray(body?.recent)) return [];
  const str = (v) => (typeof v === 'string' ? v.trim().slice(0, 160) : '');
  return body.recent.slice(0, MAX_RECENT).map((r) => ({ text: str(r?.text), extra: str(r?.extra) })).filter((r) => r.text);
}

export async function handleCheer(request, env, deps = {}) {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!originOk(request, env)) return json({ error: 'forbidden_origin' }, 403);
  // The iOS app pays with the visitor's own 百炼 key; without one it shows its local paragraphs.
  const key = userKey(request);
  if (!key && isAppOrigin(request)) return json({ error: 'key_required' }, 401);
  const keyed = key ? { ...env, DASHSCOPE_API_KEY: key } : env;
  const random = deps.random ?? Math.random;
  if (env.AI_MOCK === '1') return json({ text: `本地模拟：你认真生活的样子，本身就很动人（第 ${1 + Math.floor(random() * 99)} 句）。`, extra: formatQuote(at(QUOTES, random)) });
  if (!keyed.DASHSCOPE_API_KEY) return json({ error: 'not_configured' }, 503);
  try {
    return json(await writeCheer(keyed, { fetchImpl: deps.fetchImpl ?? fetch, random, signal: request.signal, recent: await recentOf(request) }));
  } catch (e) {
    console.error('ai_cheer', e instanceof AiError ? e.code : e?.name ?? 'unknown', e?.status || '');
    return json({ error: e instanceof AiError ? e.code : 'upstream' }, 502);
  }
}
