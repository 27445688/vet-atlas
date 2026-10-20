// The owner's search note (src/search-notes.js → POST /api/ai/cheer): two paragraphs written fresh by
// Qwen on every search.
//   1. Encouragement and praise, around a random theme and tone.
//   2. Either a classic line (the model only chooses one of 8 candidates from src/quotes.js by number;
//      its text and source come from the library, so nothing is made up), or a short review of a
//      real book from the list (the model's own words, labelled 书评; a review that quotes is dropped).
// Only “你” is used: the name searched for is never sent to the provider.
import { PROVIDERS } from './models.js';
import { streamChat, AiError } from './stream.js';
import { QUOTES, BOOKS, formatQuote, formatReview } from '../../src/quotes.js';

export const CHEER_MODEL = 'qwen3.8-flash'; // the fastest Qwen; CHEER_MODEL in env overrides it

const THEMES = ['认真生活', '温柔', '勇气', '坚持', '笑容', '好好休息', '成长', '善良', '自信', '把平凡的日子过得有滋味', '面对困难', '做自己', '小小的进步', '值得被喜欢', '照顾好自己', '对未来的期待', '工作里的努力', '独处时的从容', '真诚待人', '今天也辛苦了'];
const TONES = ['像朋友之间的轻声鼓励', '像一封短信里的一句话', '带一点诗意', '简单直接、真诚', '带一点轻松的幽默'];
const CANDIDATES = 8;
const at = (list, random) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

const SYSTEM = '你是一位文字温暖、克制、有分寸的写作者，读过很多书。你在替一位朋友，给一位正在认真生活的女生写几句话。你只按要求输出一个 JSON 对象，不解释，不加别的文字。';

const PART_ONE = (theme, tone) => `一、text：给她写一段鼓励和夸赞的话。
- 这次围绕“${theme}”，语气${tone}。
- 用“你”称呼她，像一位熟悉她、真心欣赏她的朋友在说话；不出现任何名字。
- 先具体地夸她：写一个品质，或一个日常的小瞬间，用画面说话，不堆形容词；再自然地落到一句鼓励。
- 只写一段，2 到 3 句，50 到 90 个字，简体中文。
- 不用套话和口号：不要“加油”“你值得被温柔以待”“愿你……”“岁月静好”“闪闪发光”“未来可期”这类说法；不用排比，不连用感叹号。
- 不肉麻、不表白、不说教；不提 AI；不加标题、引号和表情符号。`;

// random → { mode: 'quote' | 'review', messages, candidates?, book? }
export function planCheer(random = Math.random) {
  const theme = at(THEMES, random), tone = at(TONES, random);
  const mode = random() < 0.5 ? 'quote' : 'review';
  if (mode === 'quote') {
    const pool = [...QUOTES];
    for (let i = 0; i < CANDIDATES; i++) { const j = i + Math.floor(random() * (pool.length - i)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const candidates = pool.slice(0, CANDIDATES);
    const user = `请完成两件事，只输出一个 JSON 对象：{"text": "……", "quote": "Q编号"}

${PART_ONE(theme, tone)}

二、quote：从下面的候选名句里，选一句与你写的这段话最呼应的，只填它的编号（例如 "Q3"）。不要改写，不要选候选以外的句子，也不要自己写名言。
${candidates.map((q, i) => `Q${i + 1}：${q.text}（${q.by}）`).join('\n')}`;
    return { mode, candidates, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] };
  }
  const book = at(BOOKS, random);
  const user = `请完成两件事，只输出一个 JSON 对象：{"text": "……", "review": "……"}

${PART_ONE(theme, tone)}

二、review：为${book.author}的《${book.title}》写一句书评。
- 1 到 2 句，30 到 60 个字，写这本书带给读者的东西，最好与你上面那段话呼应。
- 只写读后的感受和这本书想告诉人的道理：不复述情节，不写人物名字和具体细节，不引用、也不编造书中的句子。
- 不加引号，不写“书评”二字，不重复书名。`;
  return { mode, book, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] };
}

// The first paragraph, without quotes, headings or list marks.
export const cleanCheer = (s) => (String(s ?? '').replace(/[“”"「」『』]/g, '').replace(/^\s*(?:#+|[-*•])\s*/gm, '')
  .split(/\n+/).map((x) => x.trim()).find(Boolean) ?? '').slice(0, 200);

const QUOTE_MARKS = /[“”"「」『』]/;
// A review is the model's own words: one that quotes (or is too short or long to be one) is not used.
function reviewOf(raw) {
  const r = String(raw ?? '').trim().replace(/^书评[:：]\s*/, '');
  return !QUOTE_MARKS.test(r) && r.length >= 12 && r.length <= 120 && !r.includes('\n') ? r : null;
}

// The model's output → { text, extra }. Anything that doesn't follow the rules is replaced by a line
// from the library, never passed on.
export function parseCheer(raw, plan, random = Math.random) {
  let obj = null;
  const json = String(raw ?? '').match(/\{[\s\S]*\}/);
  if (json) { try { obj = JSON.parse(json[0]); } catch { obj = null; } }
  const text = cleanCheer(obj ? obj.text : raw);
  if (!text) throw new AiError('empty');
  const libraryLine = () => formatQuote(plan.mode === 'quote' ? at(plan.candidates, random) : at(QUOTES, random));
  if (plan.mode === 'quote') {
    const n = Number(String(obj?.quote ?? '').match(/\d+/)?.[0]);
    return { text, extra: plan.candidates[n - 1] ? formatQuote(plan.candidates[n - 1]) : libraryLine() };
  }
  const review = reviewOf(obj?.review);
  return { text, extra: review ? formatReview(plan.book, review) : libraryLine() };
}

export async function writeCheer(env, { fetchImpl = fetch, random = Math.random, signal } = {}) {
  const p = PROVIDERS.dashscope, plan = planCheer(random);
  let raw = '';
  const events = streamChat({
    baseUrl: env[p.baseVar] || p.base, key: env[p.keyVar], model: env.CHEER_MODEL || CHEER_MODEL,
    messages: plan.messages, extra: { ...p.body(false), max_tokens: 400, temperature: 0.9 }, fetchImpl, signal,
  });
  for await (const ev of events) if (ev.type === 'delta') raw += ev.text;
  return parseCheer(raw, plan, random);
}
