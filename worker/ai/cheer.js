// The owner's search note (src/search-notes.js → POST /api/ai/cheer): two paragraphs written fresh by
// Qwen on every search.
//   1. Encouragement and praise, around a random theme and tone.
//   2. Chosen at random by the server: a classic line from a real book (the model writes the line, the
//      author and the book; it may only use lines it is sure of, and known misattributions are refused),
//      or the model's own short review of a real book, labelled 书评.
// Whatever breaks the rules is replaced by a checked line from src/quotes.js, never passed on.
// Only “你” is used: the name searched for is never sent to the provider.
import { PROVIDERS } from './models.js';
import { streamChat, AiError } from './stream.js';
import { QUOTES, formatQuote, formatReview } from '../../src/quotes.js';

export const CHEER_MODEL = 'qwen3.7-plus'; // writes better than flash at a similar speed; CHEER_MODEL in env overrides it

// The first paragraph starts from an everyday scene (concrete, so it doesn't drift into empty praise) and
// takes one of several forms (so the sentences don't all come out the same shape).
export const SCENES = ['周一早上不想起床', '挤地铁或公交的通勤路上', '加班到很晚才下班', '下班后一个人吃晚饭', '一个想法被否定了', '第一次独立做成一件事', '拖了很久的事终于收尾', '做了很多却没被看见', '想换工作又有点犹豫', '对未来有点迷茫', '周末睡到自然醒', '下雨天出门', '突然降温的早晨', '天气很好的傍晚', '睡前舍不得放下手机', '给自己好好做了一顿饭', '把房间收拾干净以后', '有点不舒服还在上班', '和家里人打完电话', '被朋友需要的时候', '偶尔想偷个懒', '开始学一样新东西', '犯了一个小错', '在等一个结果', '一个人去散步', '换季整理衣柜', '发出去的消息还没人回', '深夜还亮着的台灯', '早起看到的天空', '喝到一杯好喝的热饮', '通勤耳机里循环的一首歌', '下班路上看到的晚霞', '被别人夸了一句', '忙到忘了喝水', '鼓起勇气拒绝了别人', '坚持了一个小习惯', '开始期待周末', '周日晚上有点焦虑', '把一件难事拆成了小步', '对着镜子觉得今天状态不错'];
export const FORMS = ['像朋友在微信里发来的一条消息', '像写在便利贴上、贴在她桌角的一句话', '先写一个很小的生活画面，再落到夸她', '用一个贴切的比喻（全段只用这一个）', '像一则温柔的“今日天气预报”', '先承认今天可能不太顺，再说为什么她已经很好了', '像一句睡前的晚安', '用“如果……就……”的句式', '平实的大白话，不加修饰'];
// How the paragraph ends, drawn at random (left to itself the model ends almost every one with
// “如果今天觉得累，就……”).
export const ENDINGS = ['用一个很小、今晚就能做到的建议收尾', '用一句真诚、具体的夸奖收尾', '用一句关于明天的、轻轻的话收尾', '不给建议，用一个画面收尾', '用一句像老朋友开玩笑的话收尾'];
const BANNED = '笃定、从容、静水流深、深潭、底色、喧嚣、光芒、闪闪发光、温柔以待、本身就、不必刻意、岁月静好、未来可期、加油、愿你、你值得';
const MAX_RECENT = 6;

// Where the classic line or the reviewed book comes from, so the second paragraph varies too.
const QUOTE_FIELDS = ['中国古典诗词', '中国古代经典（如《论语》《庄子》《史记》）', '中国现当代文学（小说、散文、诗歌）', '外国经典小说', '外国诗歌或散文'];
const REVIEW_FIELDS = ['中国现当代小说', '中国散文或随笔', '外国经典小说', '外国当代小说', '传记或非虚构', '诗集'];
// Lines that circulate under a famous name but are not in the book. Refused even if the model writes them.
// Add a line here when one turns up (a short distinctive part of it is enough).
const FAKES = [
  '六便士，他却抬头', '我用尽了全力，过着平凡的一生', '我们曾如此渴望命运的波澜', '生命中曾经有过的所有灿烂',
  '摆脱他人的期待，找到真正的自己', '你若安好便是晴天', '岁月静好',
  '在乌云周围寻索着浪漫的微光', // attributed to 村上春树《海边的卡夫卡》; no source (2026-10-21)
];
const at = (list, random) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

const SYSTEM = '你是一个说话真诚、细腻、有生活感的朋友，文字功底很好，擅长从具体的小事里说出暖心的话，最讨厌空话和鸡汤。你也读过很多书，对名句的出处非常严谨。你只按要求输出一个 JSON 对象，不解释，不加别的文字。';

const PART_ONE = (scene, form, ending, recent) => `一、text：写一段给她的话，夸她，也给她打打气。
她是一个在上班的年轻女生，工作常常很累，对未来偶尔会迷茫；她努力、善良，但你不知道她具体经历过什么。
- 这次的切入点：${scene}。
- 这次的写法：${form}。
- 用“你”称呼她，不出现任何名字。
- 要具体：至少写到一个生活里看得见、摸得着的细节（一个时间、一个地方、一样东西或一个动作，例如下班路上、周一早上、一杯热水、关掉闹钟），让人一读就有画面；写成一般的情境，不要假装知道她做过什么（不要写“上次看你……”“那天你……”）。开头不要用“当你”。
- 要有一句真正的观察，说到心里去，而不是堆形容词。
- 结尾：${ending}；不要用“如果今天觉得累，就……”这种句式。
- 2 到 4 句，60 到 110 个字，口语一点，像朋友会说的话；简体中文。
- 不要用这些空泛或用滥的词：${BANNED}；“力量”最多出现一次，比喻最多一个；不用排比，不连用感叹号。
- 不肉麻、不表白、不说教；不提 AI；不加标题、引号和表情符号。${recent.length ? `
- 下面是她最近已经看过的几段，这次的意思、开头、句式、比喻和结尾都要明显不同，也不要复用里面的任何短语：
${recent.map((r) => `  · ${r.text}`).join('\n')}` : ''}`;

// What she saw recently, for the second paragraph: don't pick these books and lines again.
const avoidExtras = (recent) => (recent.some((r) => r.extra) ? `
- 最近已经用过下面这些书和句子，这次换别的：
${recent.filter((r) => r.extra).map((r) => `  · ${r.extra}`).join('\n')}` : '');

// random → { mode: 'quote' | 'review', messages }. recent: [{ text, extra }] she saw lately (newest first).
export function planCheer(random = Math.random, recent = []) {
  recent = recent.slice(0, MAX_RECENT);
  const scene = at(SCENES, random), form = at(FORMS, random);
  const partOne = () => PART_ONE(scene, form, at(ENDINGS, random), recent);
  const mode = random() < 0.5 ? 'quote' : 'review';
  if (mode === 'quote') {
    const field = at(QUOTE_FIELDS, random), one = partOne();
    const user = `请完成两件事，只输出一个 JSON 对象：{"text": "……", "quote": "……", "author": "……", "book": "……"}

${one}

二、quote：写一句与上面那段话呼应的经典语句，这次从${field}里找。
- 必须是书中（或诗文中）真实存在的原句，并且是广为流传、你非常确定原文和出处的；不要改写，不要拼接，不要自己创作。
- author 写作者（古代经典如《论语》可以留空），book 写书名或篇名，不加书名号。原句、作者、书名必须真实对应。
- 原句、作者、书名都用中文：外国作品用通行的中文译文和中文译名，不写外文。
- 不要用流传很广但并非出自原书的伪名言，例如“满地都是六便士，他却抬头看见了月亮”“我用尽了全力，过着平凡的一生”，以及网上署名杨绛、三毛、张爱玲但查无出处的句子。
- 如果没有非常确定的句子，就选你最有把握的那句最著名的原句。
- quote 字段只写原句本身，不加引号。${avoidExtras(recent)}`;
    return { mode, recent, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] };
  }
  const field = at(REVIEW_FIELDS, random), one = partOne();
  const user = `请完成两件事，只输出一个 JSON 对象：{"text": "……", "review": "……", "author": "……", "book": "……"}

${one}

二、review：从${field}里挑一本真实存在、广为人知的书，写一句书评，最好与上面那段话呼应。
- author 写作者，book 写书名，不加书名号；书名和作者必须真实对应。
- 书评 1 到 2 句，30 到 60 个字，写这本书带给读者的东西：只写读后的感受和这本书想告诉人的道理，不复述情节，不写人物名字和具体细节，不引用、也不编造书中的句子。
- 不加引号，不写“书评”二字，不重复书名，也不写作者名（前面会标出“作者《书名》”），直接从这本书带给人的东西说起。${avoidExtras(recent)}`;
  return { mode, recent, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] };
}

// The first paragraph, without quotes, headings or list marks.
export const cleanCheer = (s) => (String(s ?? '').replace(/[“”"「」『』]/g, '').replace(/^\s*(?:#+|[-*•])\s*/gm, '')
  .split(/\n+/).map((x) => x.trim()).find(Boolean) ?? '').slice(0, 200);

const QUOTE_MARKS = /[“”"「」『』]/;
const LATIN = /[A-Za-z]{2,}/, CJK = /\p{Script=Han}/u;
const bare = (v, max) => { const t = String(v ?? '').trim().replace(/^[《“"「]+|[》”"」]+$/g, '').trim(); return t && t.length <= max ? t : ''; };
// A classic line: the line, the book, and no known misattribution.
function quoteOf(o) {
  const line = String(o?.quote ?? '').trim().replace(/^[“"「『]+|[”"」』]+$/g, '').trim();
  const book = bare(o?.book, 40), author = bare(o?.author, 30);
  if (!book || line.length < 6 || line.length > 120 || line.includes('\n') || FAKES.some((f) => line.includes(f))) return null;
  // Chinese only: a line in another language is where misquotes slip in (“It is not in the stars…”).
  if (LATIN.test(line) || !CJK.test(book) || (author && !CJK.test(author))) return null;
  const ended = /[。！？；…”’」』]$/.test(line) ? line : `${line}。`;
  return formatQuote({ text: ended, by: `${author}《${book}》` });
}
// A review is the model's own words about a named book: one that quotes, or is too short or long, is not used.
function reviewOf(o) {
  const r = String(o?.review ?? '').trim().replace(/^书评[:：]\s*/, '').replace(/^[^：:《]{0,30}《[^》]+》[：:]\s*/, '');
  const book = bare(o?.book, 40), author = bare(o?.author, 30);
  if (!book || !author || QUOTE_MARKS.test(r) || r.length < 12 || r.length > 120 || r.includes('\n')) return null;
  return formatReview({ title: book, author }, r);
}

// The model's output → { text, extra }. A second paragraph that breaks the rules is replaced by a
// checked line from the library.
export function parseCheer(raw, plan, random = Math.random) {
  let obj = null;
  const json = String(raw ?? '').match(/\{[\s\S]*\}/);
  if (json) { try { obj = JSON.parse(json[0]); } catch { obj = null; } }
  const text = cleanCheer(obj ? obj.text : raw);
  if (!text) throw new AiError('empty');
  const seen = (plan.recent ?? []).map((r) => r.extra).filter(Boolean);
  let extra = obj ? (plan.mode === 'quote' ? quoteOf(obj) : reviewOf(obj)) : null;
  const book = extra?.match(/《[^》]+》/)?.[0], line = extra?.match(/^“(.{0,12})/)?.[1];
  if (extra && seen.some((x) => (plan.mode === 'review' && x.includes(book)) || (line && x.includes(line)))) extra = null;
  const unused = QUOTES.map(formatQuote).filter((q) => !seen.includes(q));
  return { text, extra: extra ?? at(unused.length ? unused : QUOTES.map(formatQuote), random) };
}

// One request to Qwen → { text, extra }.
async function once(env, plan, { fetchImpl, random, signal }) {
  const p = PROVIDERS.dashscope;
  let raw = '';
  const events = streamChat({
    baseUrl: env[p.baseVar] || p.base, key: env[p.keyVar], model: env.CHEER_MODEL || CHEER_MODEL,
    messages: plan.messages, extra: { ...p.body(false), max_tokens: 500, temperature: 0.95, presence_penalty: 0.6 }, fetchImpl, signal,
  });
  for await (const ev of events) if (ev.type === 'delta') raw += ev.text;
  return parseCheer(raw, plan, random);
}

// From Cloudflare's edge, a request to DashScope now and then stalls for tens of seconds. So: if the
// first request hasn't answered after hedgeMs (or has already failed), a second identical one is sent;
// the first answer wins and the other is cancelled. After capMs everything is cancelled and the page
// shows its own paragraphs.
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

// From Cloudflare's edge, a request to DashScope now and then stalls for tens of seconds. So: if the
// first request hasn't answered after hedgeMs (or has already failed, or repeats a recent paragraph),
// a second one is sent; the first good answer wins and the other is cancelled. A repeat is still used
// if nothing better comes. After capMs everything is cancelled and the page shows its own paragraphs.
export function writeCheer(env, { fetchImpl = fetch, random = Math.random, signal, recent = [], hedgeMs = 7000, capMs = 20000 } = {}) {
  const plan = planCheer(random, recent);
  const ctls = [];
  return new Promise((resolve, reject) => {
    let settled = false, running = 0, started = 0, lastError = null, backup = null;
    const finish = (fn, v) => { if (settled) return; settled = true; clearTimeout(hedge); clearTimeout(cap); ctls.forEach((c) => c.abort()); fn(v); };
    const giveUp = () => (backup ? finish(resolve, backup) : finish(reject, lastError ?? new AiError('upstream', 'timeout')));
    const start = () => {
      if (settled || started >= 2) return;
      started++; running++;
      const ctl = new AbortController();
      ctls.push(ctl);
      signal?.addEventListener('abort', () => ctl.abort());
      once(env, plan, { fetchImpl, random, signal: ctl.signal }).then((r) => {
        running--;
        if (!repeats(r.text, plan.recent)) return finish(resolve, r);
        backup ??= r;
        if (started < 2) start(); else if (!running) giveUp();
      }, (e) => {
        running--; lastError = e;
        if (started < 2) start(); else if (!running) giveUp();
      });
    };
    const hedge = setTimeout(start, hedgeMs);
    const cap = setTimeout(() => { lastError ??= new AiError('upstream', 'timeout'); giveUp(); }, capMs);
    start();
  });
}
