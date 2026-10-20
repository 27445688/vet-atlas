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

export const CHEER_MODEL = 'qwen3.8-flash'; // the fastest Qwen; CHEER_MODEL in env overrides it

const THEMES = ['认真生活', '温柔', '勇气', '坚持', '笑容', '好好休息', '成长', '善良', '自信', '把平凡的日子过得有滋味', '面对困难', '做自己', '小小的进步', '值得被喜欢', '照顾好自己', '对未来的期待', '工作里的努力', '独处时的从容', '真诚待人', '今天也辛苦了'];
const TONES = ['像朋友之间的轻声鼓励', '像一封短信里的一句话', '带一点诗意', '简单直接、真诚', '带一点轻松的幽默'];
// Where the classic line or the reviewed book comes from, so the second paragraph varies too.
const QUOTE_FIELDS = ['中国古典诗词', '中国古代经典（如《论语》《庄子》《史记》）', '中国现当代文学（小说、散文、诗歌）', '外国经典小说', '外国诗歌或散文'];
const REVIEW_FIELDS = ['中国现当代小说', '中国散文或随笔', '外国经典小说', '外国当代小说', '传记或非虚构', '诗集'];
// Lines that circulate under a famous name but are not in the book. Refused even if the model writes them.
const FAKES = ['六便士，他却抬头', '我用尽了全力，过着平凡的一生', '我们曾如此渴望命运的波澜', '生命中曾经有过的所有灿烂', '摆脱他人的期待，找到真正的自己', '你若安好便是晴天', '岁月静好'];
const at = (list, random) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

const SYSTEM = '你是一位文字温暖、克制、有分寸的写作者，读过很多书，对名句的出处非常严谨。你在替一位朋友，给一位正在认真生活的女生写几句话。你只按要求输出一个 JSON 对象，不解释，不加别的文字。';

const PART_ONE = (theme, tone) => `一、text：给她写一段鼓励和夸赞的话。
- 这次围绕“${theme}”，语气${tone}。
- 用“你”称呼她，像一位真心欣赏她的朋友在说话；不出现任何名字。
- 先夸她的一个品质，用画面说话，不堆形容词；再自然地落到一句鼓励。
- 你并不知道她具体经历过什么：不要编造发生过的具体事情（例如“上次看你……”“那天你……”），也不要写宠物、植物、工作内容等具体细节；用“你……的时候”“像你这样……的人”这类不指向具体事件的写法。
- 只写一段，2 到 3 句，50 到 90 个字，简体中文。
- 不用套话和口号：不要“加油”“你值得被温柔以待”“愿你……”“岁月静好”“闪闪发光”“未来可期”这类说法；不用排比，不连用感叹号。
- 不肉麻、不表白、不说教；不提 AI；不加标题、引号和表情符号。`;

// random → { mode: 'quote' | 'review', messages }
export function planCheer(random = Math.random) {
  const theme = at(THEMES, random), tone = at(TONES, random);
  const mode = random() < 0.5 ? 'quote' : 'review';
  if (mode === 'quote') {
    const field = at(QUOTE_FIELDS, random);
    const user = `请完成两件事，只输出一个 JSON 对象：{"text": "……", "quote": "……", "author": "……", "book": "……"}

${PART_ONE(theme, tone)}

二、quote：写一句与上面那段话呼应的经典语句，这次从${field}里找。
- 必须是书中（或诗文中）真实存在的原句，并且是广为流传、你非常确定原文和出处的；不要改写，不要拼接，不要自己创作。
- author 写作者（古代经典如《论语》可以留空），book 写书名或篇名，不加书名号。原句、作者、书名必须真实对应。
- 原句、作者、书名都用中文：外国作品用通行的中文译文和中文译名，不写外文。
- 不要用流传很广但并非出自原书的伪名言，例如“满地都是六便士，他却抬头看见了月亮”“我用尽了全力，过着平凡的一生”，以及网上署名杨绛、三毛、张爱玲但查无出处的句子。
- 如果没有非常确定的句子，就选你最有把握的那句最著名的原句。
- quote 字段只写原句本身，不加引号。`;
    return { mode, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] };
  }
  const field = at(REVIEW_FIELDS, random);
  const user = `请完成两件事，只输出一个 JSON 对象：{"text": "……", "review": "……", "author": "……", "book": "……"}

${PART_ONE(theme, tone)}

二、review：从${field}里挑一本真实存在、广为人知的书，写一句书评，最好与上面那段话呼应。
- author 写作者，book 写书名，不加书名号；书名和作者必须真实对应。
- 书评 1 到 2 句，30 到 60 个字，写这本书带给读者的东西：只写读后的感受和这本书想告诉人的道理，不复述情节，不写人物名字和具体细节，不引用、也不编造书中的句子。
- 不加引号，不写“书评”二字，不重复书名。`;
  return { mode, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] };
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
  const r = String(o?.review ?? '').trim().replace(/^书评[:：]\s*/, '');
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
  const extra = obj ? (plan.mode === 'quote' ? quoteOf(obj) : reviewOf(obj)) : null;
  return { text, extra: extra ?? formatQuote(at(QUOTES, random)) };
}

// One request to Qwen → { text, extra }.
async function once(env, plan, { fetchImpl, random, signal }) {
  const p = PROVIDERS.dashscope;
  let raw = '';
  const events = streamChat({
    baseUrl: env[p.baseVar] || p.base, key: env[p.keyVar], model: env.CHEER_MODEL || CHEER_MODEL,
    messages: plan.messages, extra: { ...p.body(false), max_tokens: 400, temperature: 0.85 }, fetchImpl, signal,
  });
  for await (const ev of events) if (ev.type === 'delta') raw += ev.text;
  return parseCheer(raw, plan, random);
}

// From Cloudflare's edge, a request to DashScope now and then stalls for tens of seconds. So: if the
// first request hasn't answered after hedgeMs (or has already failed), a second identical one is sent;
// the first answer wins and the other is cancelled. After capMs everything is cancelled and the page
// shows its own paragraphs.
export function writeCheer(env, { fetchImpl = fetch, random = Math.random, signal, hedgeMs = 7000, capMs = 20000 } = {}) {
  const plan = planCheer(random);
  const ctls = [];
  return new Promise((resolve, reject) => {
    let settled = false, running = 0, started = 0, lastError = null;
    const finish = (fn, v) => { if (settled) return; settled = true; clearTimeout(hedge); clearTimeout(cap); ctls.forEach((c) => c.abort()); fn(v); };
    const start = () => {
      if (settled || started >= 2) return;
      started++; running++;
      const ctl = new AbortController();
      ctls.push(ctl);
      signal?.addEventListener('abort', () => ctl.abort());
      once(env, plan, { fetchImpl, random, signal: ctl.signal }).then((r) => finish(resolve, r), (e) => {
        running--; lastError = e;
        if (started < 2) start(); // failed fast: try once more now
        else if (!running) finish(reject, lastError);
      });
    };
    const hedge = setTimeout(start, hedgeMs);
    const cap = setTimeout(() => finish(reject, new AiError('upstream', 'timeout')), capMs);
    start();
  });
}
