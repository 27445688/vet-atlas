// The owner's search note (src/search-notes.js → POST /api/ai/cheer): two paragraphs written fresh by
// Qwen on every search.
//   1. An uplifting short piece in any direction, in the style of the owner's examples. One that copies
//      an example or a recent text, or mentions work (never named in the prompt), is written again.
//   2. Chosen at random by the server: a classic line (the model writes the line, the author and the
//      book) or the model's own short review of a book, labelled 书评. Both are always shown; a doubtful
//      classic line is marked “（出处待考）”. A checked line from src/quotes.js is used only when the
//      model gave none, or one she saw lately.
// Only “你” is used: the name searched for is never sent to the provider.
import { PROVIDERS } from './models.js';
import { streamChat, AiError } from './stream.js';
import { QUOTES, formatQuote, formatReview } from '../../src/quotes.js';
import { CHEERS } from '../../src/search-notes.js';

export const CHEER_MODEL = 'qwen3.7-plus'; // writes better than flash at a similar speed; CHEER_MODEL in env overrides it

// The first paragraph is left to the model: an uplifting short piece in any direction. The owner's own
// examples show the feel (3 at random each time); they are reference only, never shown or used as a
// fallback, and a text that copies one is written again.
export const STYLE_EXAMPLES = [
  '那些看似波澜不惊的日复一日，终会在某一天让你看到坚持的意义。向下扎根的日子没人看见，但向上开花的那一刻，风都会为你鼓掌。',
  '山高路远，看世界，也找自己。哪怕此刻身处低谷，也请记得：接下来无论怎么走，都是在向上。',
  '迷茫的时候，就去做眼前最具体的事。读十页书、跑三公里、睡一个好觉，行动永远是击碎焦虑最好的解药。',
  '人生不是单一的轨道，而是一片辽阔的旷野。允许自己偶尔慢下来，不必在别人的时区里跑得精疲力竭。',
  '昨日之深渊，今日之浅谈。那些没能打垮你的风雨，终将变成你翻山越岭的勋章。',
  '种一棵树最好的时间是十年前，其次是现在。只要出发，就永远不算晚；只要在路上，就没有到不了的远方。',
  '别怕现在的无人问津，所有的惊艳都曾被平庸反复打磨。你在暗处流下的每一滴汗，都在为日后的闪耀攒足底气。',
  '愿你有随时翻篇的能力，也有从头再来的勇气。不迎合冷漠，不辜负热爱，把日子过成自己喜欢的模样。',
  '生活不一定总是鲜花着锦、烈火烹油。在满地鸡毛里依然愿意抬头看月亮的人，本身就是自己的英雄。',
  '哪怕此刻步履蹒跚，也请别熄灭心里的火。漫长黑夜里，正是因为你不肯放弃的微光，才迎来了破晓的黎明。',
];
const pickExamples = (random) => {
  const pool = [...STYLE_EXAMPLES];
  for (let i = 0; i < 3; i++) { const j = i + Math.floor(random() * (pool.length - i)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.slice(0, 3);
};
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

const SYSTEM = '你是一位擅长写励志短文案的作者，文字有哲理、有画面感，治愈而不说教。你也读过很多书，对名句的出处非常严谨。你只按要求输出一个 JSON 对象，不加别的文字。';

const PART_ONE = (examples, recent) => `一、text：写一段励志、夸赞、鼓舞人心的短文案。
- 方向不限：励志、夸赞、称赞、鼓励、人生感悟都可以。
- 两句话左右，40 到 80 个字。可以用一个有画面的比喻、一个人生道理，或化用一句常见的俗语名言，再落到让人振作、被肯定的那一句上。
- 风格参考（只学感觉和结构，不要照抄或改写其中的句子）：
${examples.map((x) => `  · ${x}`).join('\n')}
- 写给所有正在努力生活的人，可以偶尔用泛指的“你”，不出现名字。${recent.length ? `
- 最近已经写过下面这些，这次的意思、比喻和句式都换一换：
${recent.map((r) => `  · ${r.text}`).join('\n')}` : ''}`;

// What she saw recently, for the second paragraph: don't pick these books and lines again.
const avoidExtras = (recent) => (recent.some((r) => r.extra) ? `
- 最近已经用过下面这些书和句子，这次换别的：
${recent.filter((r) => r.extra).map((r) => `  · ${r.extra}`).join('\n')}` : '');

// random → { mode: 'quote' | 'review', messages }. recent: [{ text, extra }] she saw lately (newest first).
export function planCheer(random = Math.random, recent = []) {
  recent = recent.slice(0, MAX_RECENT);
  const partOne = () => PART_ONE(pickExamples(random), recent);
  const mode = random() < 0.5 ? 'quote' : 'review';
  if (mode === 'quote') {
    const field = at(QUOTE_FIELDS, random), one = partOne();
    const user = `请完成两件事，只输出一个 JSON 对象：{"text": "……", "quote": "……", "author": "……", "book": "……", "sure": true}

${one}

二、quote：写一句与上面的文案呼应的经典语句，这次从${field}里找。
- 必须是书中（或诗文中）真实存在的原句，并且是广为流传、你非常确定原文和出处的；不要改写，不要拼接，不要自己创作。
- author 写作者（古代经典如《论语》可以留空），book 写书名或篇名，不加书名号。原句、作者、书名必须真实对应。
- 原句、作者、书名都用中文：外国作品用通行的中文译文和中文译名，不写外文。
- 不要用流传很广但并非出自原书的伪名言，例如“满地都是六便士，他却抬头看见了月亮”“我用尽了全力，过着平凡的一生”，以及网上署名杨绛、三毛、张爱玲但查无出处的句子。
- 如果没有非常确定的句子，就选你最有把握的那句最著名的原句。
- quote 字段只写原句本身，不加引号。
- sure：如果你对这句话的原文或出处没有百分之百把握，填 false（页面会在后面标注“出处待考”），但仍然把它写出来；有把握就填 true。${avoidExtras(recent)}`;
    return { mode, recent, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] };
  }
  const field = at(REVIEW_FIELDS, random), one = partOne();
  const user = `请完成两件事，只输出一个 JSON 对象：{"text": "……", "review": "……", "author": "……", "book": "……"}

${one}

二、review：从${field}里挑一本真实存在、广为人知的书，写一句书评，最好与上面的文案呼应。
- author 写作者，book 写书名，不加书名号；书名和作者必须真实对应。
- 书评 1 到 2 句，30 到 60 个字，写这本书带给读者的东西：只写读后的感受和这本书想告诉人的道理，不复述情节，不写人物名字和具体细节，不引用、也不编造书中的句子。
- 不加引号，不写“书评”二字，不重复书名，也不写作者名（前面会标出“作者《书名》”），直接从这本书带给人的东西说起。${avoidExtras(recent)}`;
  return { mode, recent, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] };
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

// The model's output → { text, extra }. A missing second paragraph, or one she saw lately, is replaced by a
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
  if (extra && seen.some((x) => (plan.mode === 'review' && book && x.includes(book)) || (line && x.includes(line)))) extra = null;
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
const EXAMPLE_TEXTS = STYLE_EXAMPLES.map((text) => ({ text }));
// The owner asked for no work at all in the first paragraph (she is tired of it already).
const WORK = /上班|下班|加班|工作|通勤|写字楼|同事|领导|老板|职场|打卡|开会|地铁|公交/;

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
    const giveUp = () => (backup
      ? finish(resolve, WORK.test(backup.text) ? { ...backup, text: at(CHEERS, random) } : backup)
      : finish(reject, lastError ?? new AiError('upstream', 'timeout')));
    const start = () => {
      if (settled || started >= 2) return;
      started++; running++;
      const ctl = new AbortController();
      ctls.push(ctl);
      signal?.addEventListener('abort', () => ctl.abort());
      once(env, plan, { fetchImpl, random, signal: ctl.signal }).then((r) => {
        running--;
        if (!WORK.test(r.text) && !repeats(r.text, [...plan.recent, ...EXAMPLE_TEXTS])) return finish(resolve, r);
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
