import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCheer, parseExtra, writeCheer, THEMES } from '../worker/extras/cheer.js';
import { QUOTES, formatQuote } from '../src/extras/quotes.js';
import { CHEERS } from '../src/extras/quotes.js';

const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };
const user = (messages) => messages.find((m) => m.role === 'user').content;
const library = QUOTES.map(formatQuote);
// planCheer draws: kind of second paragraph, where it comes from, theme, tone.
const QUOTE_PLAN = (recent) => planCheer(seq(0.2, 0.3, 0.5, 0.7), recent);
const REVIEW_PLAN = (recent) => planCheer(seq(0.9, 0.3, 0.5, 0.7), recent);
const WORK = /上班|下班|加班|工作|通勤|写字楼|同事|领导|老板|职场|打卡|开会|地铁|公交|辛苦/;

// ---- first paragraph: the first prompt, asked on its own ----

test('第一段用最早那版提示词：给一位女生写鼓励和夸赞，随机主题和语气；不给示例', () => {
  const plan = QUOTE_PLAN(), u = user(plan.text);
  for (const t of ['写一段给一位女生的鼓励和夸赞的话', '1 到 3 句，40 到 90 字', '真诚、具体、不肉麻', '不要标题、引号、表情符号']) assert.ok(u.includes(t), t);
  assert.ok(!u.includes('“你”'), '不要求用“你”称呼（不然每段都以“你”开头）');
  assert.equal(plan.text[0].content, '你是一位温暖、真诚的朋友，擅长写简短的鼓励和夸赞。');
  assert.ok(THEMES.some((t) => u.includes(`围绕“${t}”`)));
  for (const old of ['风格参考', '照抄', '向下扎根', '旷野', '励志、夸赞、鼓舞人心的短文案']) assert.ok(!u.includes(old), `去掉了：${old}`);
  const prompts = new Set(Array.from({ length: 40 }, (_, i) => user(planCheer(seq(0.5, 0.5, i / 40, 0.5)).text)));
  assert.ok(prompts.size > 10, '主题每次随机');
});

test('第一段和第二段分开请求：文案的提示词不提名句、书评，第二段的提示词也不提文案', () => {
  for (const plan of [QUOTE_PLAN(), REVIEW_PLAN()]) {
    assert.ok(!/经典语句|书评|名句|JSON/.test(JSON.stringify(plan.text)));
    assert.ok(!/呼应|上面|文案|鼓励|夸赞|"text"/.test(JSON.stringify(plan.extra)));
  }
});

test('提示词里不提上班、工作，也不带她的名字', () => {
  for (const plan of [QUOTE_PLAN(), REVIEW_PLAN()]) assert.ok(!WORK.test(JSON.stringify([plan.text, plan.extra])));
  assert.ok(!THEMES.some((t) => WORK.test(t)));
  assert.ok(!JSON.stringify(QUOTE_PLAN().text).includes('高艳茹'));
});

test('第一段的提示词带上最近写过的几段，要求换一换；第二段只带最近用过的书和句子', () => {
  const recent = [{ text: '你安静坚持的时候，像深冬里沉稳的脉搏。', extra: '书评 · 汪曾祺《人间草木》：好。' }, { text: '第二段旧的。', extra: '“德不孤，必有邻。”——《论语》' }];
  const plan = QUOTE_PLAN(recent), t = user(plan.text), x = user(plan.extra);
  assert.ok(t.includes('你安静坚持的时候，像深冬里沉稳的脉搏。') && t.includes('换一换'));
  assert.ok(!t.includes('人间草木'));
  assert.ok(x.includes('汪曾祺《人间草木》') && x.includes('德不孤，必有邻') && !x.includes('深冬'));
  assert.ok(!user(QUOTE_PLAN().text).includes('最近'));
});

// ---- second paragraph: prompts ----

test('提示词（经典语句）：由模型写原句、作者、书名，没把握时 sure 填 false（页面标“出处待考”）', () => {
  const plan = QUOTE_PLAN();
  assert.equal(plan.mode, 'quote');
  const u = user(plan.extra);
  for (const t of ['"quote"', '"book"', '"author"', '"sure"', '出处待考', '非常确定', '不要改写', '六便士', '通行的中文译文']) assert.ok(u.includes(t), t);
});

test('提示词（书评）：由模型挑一本真实的书写书评，只写感受，不复述情节、不重复作者书名', () => {
  const plan = REVIEW_PLAN();
  assert.equal(plan.mode, 'review');
  const u = user(plan.extra);
  for (const t of ['"review"', '"book"', '真实存在', '不复述情节', '不引用', '不写作者名']) assert.ok(u.includes(t), t);
});

// ---- second paragraph: shown, never replaced; doubtful lines marked ----

test('经典语句排成“原句”——作者《书名》；多余的引号书名号去掉，缺句末标点补句号', () => {
  const plan = QUOTE_PLAN();
  assert.equal(parseExtra('{"quote": "“一个人可以被毁灭，但不能被打败。”", "author": "海明威", "book": "《老人与海》", "sure": true}', plan), '“一个人可以被毁灭，但不能被打败。”——海明威《老人与海》');
  assert.equal(parseExtra('{"quote": "莫听穿林打叶声，何妨吟啸且徐行", "author": "苏轼", "book": "定风波", "sure": true}', plan), '“莫听穿林打叶声，何妨吟啸且徐行。”——苏轼《定风波》');
  assert.equal(parseExtra('{"quote": "天行健，君子以自强不息。", "book": "周易·乾·象传", "sure": true}', plan), '“天行健，君子以自强不息。”——《周易·乾·象传》');
});

test('有问题的经典语句照样显示，只在末尾标“（出处待考）”：伪名言、外文、缺书名、模型自己没把握', () => {
  const shown = (raw) => parseExtra(raw, QUOTE_PLAN());
  assert.equal(shown('{"quote": "满地都是六便士，他却抬头看见了月亮。", "author": "毛姆", "book": "月亮与六便士", "sure": true}'), '“满地都是六便士，他却抬头看见了月亮。”——毛姆《月亮与六便士》（出处待考）');
  assert.equal(shown('{"quote": "无论何人，无论何时，人们总要在乌云周围寻索着浪漫的微光活下去。", "author": "村上春树", "book": "海边的卡夫卡", "sure": true}'), '“无论何人，无论何时，人们总要在乌云周围寻索着浪漫的微光活下去。”——村上春树《海边的卡夫卡》（出处待考）');
  assert.equal(shown('{"quote": "It is not in the stars to hold our destiny but in ourselves.", "author": "William Shakespeare", "book": "Julius Caesar", "sure": true}'), '“It is not in the stars to hold our destiny but in ourselves.”——William Shakespeare《Julius Caesar》（出处待考）');
  assert.equal(shown('{"quote": "一句没有出处的话。"}'), '“一句没有出处的话。”（出处待考）');
  assert.equal(shown('{"quote": "生活明朗，万物可爱。", "author": "某人", "book": "某书", "sure": false}'), '“生活明朗，万物可爱。”——某人《某书》（出处待考）');
});

test('和核对过的名句库一致的句子不标注，即使模型说没把握', () => {
  assert.equal(parseExtra('{"quote": "一个人可以被毁灭，但不能被打败。", "author": "海明威", "book": "老人与海", "sure": false}', QUOTE_PLAN()), '“一个人可以被毁灭，但不能被打败。”——海明威《老人与海》');
});

test('书评照样显示：带作者和书名；开头重复的作者书名去掉；缺书名时写“书评：”', () => {
  const plan = REVIEW_PLAN();
  assert.equal(parseExtra('{"review": "写尽了苦难，也写尽了活下去的力量。", "author": "余华", "book": "《活着》"}', plan), '书评 · 余华《活着》：写尽了苦难，也写尽了活下去的力量。');
  assert.equal(parseExtra('{"review": "维克多·弗兰克尔《活出意义来》：人永远拥有选择态度的自由。", "author": "维克多·弗兰克尔", "book": "活出意义来"}', plan), '书评 · 维克多·弗兰克尔《活出意义来》：人永远拥有选择态度的自由。');
  assert.equal(parseExtra('{"review": "书里说“人是为活着本身而活着”。", "author": "余华", "book": "活着"}', plan), '书评 · 余华《活着》：书里说“人是为活着本身而活着”。');
  assert.equal(parseExtra('{"review": "一本让人安静下来的书。"}', plan), '书评：一本让人安静下来的书。');
});

test('第二段没写出来、不是 JSON，或和最近看过的同一本书、同一句话时，算没写出来', () => {
  const recent = [{ text: '旧的。', extra: '书评 · 维克多·弗兰克尔《活出意义来》：旧书评。' }, { text: '旧的二。', extra: '“德不孤，必有邻。”——《论语》' }];
  assert.equal(parseExtra('{"review": "又一句关于这本书的书评，换了说法。", "author": "维克多·弗兰克尔", "book": "活出意义来"}', REVIEW_PLAN(recent)), null);
  assert.equal(parseExtra('{"quote": "德不孤，必有邻。", "author": "", "book": "论语", "sure": true}', QUOTE_PLAN(recent)), null);
  assert.equal(parseExtra('“某句话”——某人', QUOTE_PLAN()), null);
  assert.equal(parseExtra('{"quote": ""}', QUOTE_PLAN()), null);
});

// ---- requests: both at once, hedging, repeats, work ----

const sse = (content) => new Response(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`);
const REVIEW = { review: '它让人相信平凡的日子里也有尊严和光亮。', author: '路遥', book: '平凡的世界' };
const REVIEW_SHOWN = '书评 · 路遥《平凡的世界》：它让人相信平凡的日子里也有尊严和光亮。';
const isExtra = (init) => JSON.parse(init.body).messages[0].content.includes('JSON');
// Answers each request by what it asks for: the first paragraph (plain text) or the second (JSON).
// A step: { ms, fail, out }; the last step repeats.
function provider({ text = [{ out: '你很好。' }], extra = [{ out: REVIEW }] } = {}) {
  const calls = { text: [], extra: [] };
  const fetchImpl = (url, init) => new Promise((resolve, reject) => {
    const kind = isExtra(init) ? 'extra' : 'text', script = kind === 'text' ? text : extra;
    const step = script[calls[kind].length] ?? script.at(-1), me = { aborted: false };
    calls[kind].push(me);
    init.signal?.addEventListener('abort', () => { me.aborted = true; reject(Object.assign(new Error('aborted'), { name: 'AbortError' })); });
    setTimeout(() => resolve(step.fail ? new Response('{"error":{"message":"busy"}}', { status: 503 }) : sse(typeof step.out === 'string' ? step.out : JSON.stringify(step.out))), step.ms ?? 1);
  });
  return { calls, fetchImpl };
}
const env = { DASHSCOPE_API_KEY: 'k' };
const review = () => 0.9;
const quick = { hedgeMs: 500, capMs: 2000 };

test('两段同时各自请求，一起返回', async () => {
  const p = provider({ text: [{ out: '“你认真生活的样子很动人。”' }] });
  let asked;
  const extraAsked = new Promise((r) => { asked = r; });
  // The first paragraph's answer waits until the second has been asked for: they can't be one after the other.
  const fetchImpl = async (url, init) => { if (isExtra(init)) asked(); else await extraAsked; return p.fetchImpl(url, init); };
  assert.deepEqual(await writeCheer(env, { fetchImpl, random: review, hedgeMs: 5000, capMs: 500 }), { text: '你认真生活的样子很动人。', extra: REVIEW_SHOWN });
  assert.equal(p.calls.text.length, 1);
  assert.equal(p.calls.extra.length, 1);
});

test('第一次请求迟迟不回时再发一次，用先回来的；慢的那次被取消', async () => {
  const p = provider({ text: [{ ms: 1000, out: '慢的。' }, { ms: 5, out: '快的。' }] });
  const r = await writeCheer(env, { fetchImpl: p.fetchImpl, random: review, hedgeMs: 20, capMs: 2000 });
  assert.equal(r.text, '快的。');
  assert.equal(p.calls.text[0].aborted, true);
});

test('第一段很快就失败时立刻重试一次；两次都失败才报错（页面显示本地的两段）', async () => {
  const ok = provider({ text: [{ fail: true }, { out: '第二次。' }] });
  assert.equal((await writeCheer(env, { fetchImpl: ok.fetchImpl, random: review, ...quick })).text, '第二次。');
  const bad = provider({ text: [{ fail: true }] });
  await assert.rejects(writeCheer(env, { fetchImpl: bad.fetchImpl, random: review, ...quick }));
  assert.equal(bad.calls.text.length, 2);
  const blank = provider({ text: [{ out: '  ' }] });
  await assert.rejects(writeCheer(env, { fetchImpl: blank.fetchImpl, random: review, ...quick }), /empty/);
});

test('第二段失败或两次都没写好时，第一段照常，第二段换成没看过的核对过的一句', async () => {
  const recent = [{ text: '旧的。', extra: library[0] }];
  const failed = provider({ extra: [{ fail: true }] });
  const r1 = await writeCheer(env, { fetchImpl: failed.fetchImpl, random: () => 0, recent, ...quick });
  assert.equal(r1.text, '你很好。');
  assert.ok(library.includes(r1.extra) && r1.extra !== library[0], r1.extra);
  assert.equal(failed.calls.extra.length, 2);
  const seenBook = provider({ extra: [{ out: { review: '又写了一遍。', author: '路遥', book: '平凡的世界' } }] });
  const r2 = await writeCheer(env, { fetchImpl: seenBook.fetchImpl, random: review, recent: [{ text: '旧的。', extra: REVIEW_SHOWN }], ...quick });
  assert.ok(library.includes(r2.extra), r2.extra);
  assert.equal(seenBook.calls.extra.length, 2, '先重写一次');
});

test('总时长有上限：都没回来就放弃并取消请求', async () => {
  const p = provider({ text: [{ ms: 5000, out: 'x' }], extra: [{ ms: 5000, out: REVIEW }] });
  await assert.rejects(writeCheer(env, { fetchImpl: p.fetchImpl, random: review, hedgeMs: 20, capMs: 80 }), /timeout|upstream/);
  assert.ok([...p.calls.text, ...p.calls.extra].every((c) => c.aborted));
});

test('页面断开时取消请求，不再补发', async () => {
  const p = provider({ text: [{ ms: 5000, out: 'x' }], extra: [{ ms: 5000, out: REVIEW }] });
  const ctl = new AbortController();
  setTimeout(() => ctl.abort(), 10);
  await assert.rejects(writeCheer(env, { fetchImpl: p.fetchImpl, random: review, signal: ctl.signal, hedgeMs: 30, capMs: 2000 }));
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(p.calls.text.length, 1);
  assert.ok(p.calls.text[0].aborted);
});

test('和最近看过的某段有 10 个字以上相同时重写一次；第二次还是像也照常返回', async () => {
  const recent = [{ text: '你一直默默扛着生活的琐碎，这份韧性比任何口号都珍贵。', extra: '' }];
  const p = provider({ text: [{ out: '新的一段，可是这份韧性比任何口号都珍贵，又重复了。' }, { out: '完全不一样的第二段话。' }] });
  assert.equal((await writeCheer(env, { fetchImpl: p.fetchImpl, random: review, recent, ...quick })).text, '完全不一样的第二段话。');
  const q = provider({ text: [{ out: '还是这份韧性比任何口号都珍贵啊。' }] });
  assert.equal((await writeCheer(env, { fetchImpl: q.fetchImpl, random: review, recent, ...quick })).text, '还是这份韧性比任何口号都珍贵啊。');
  assert.equal(q.calls.text.length, 2);
});

test('写到上班、工作时重写一次；还是写到就换成本地的一段暖心话（第二段照常）', async () => {
  const p = provider({ text: [{ out: '下班后把菜切得细细的，听油锅滋啦一声响。' }, { out: '周末的阳光晒在被子上，闻起来像刚出炉的面包。' }] });
  assert.equal((await writeCheer(env, { fetchImpl: p.fetchImpl, random: review, ...quick })).text, '周末的阳光晒在被子上，闻起来像刚出炉的面包。');
  const q = provider({ text: [{ out: '加班到很晚也要记得吃饭。' }] });
  const r = await writeCheer(env, { fetchImpl: q.fetchImpl, random: review, ...quick });
  assert.ok(CHEERS.includes(r.text) && !WORK.test(r.text), r.text);
  assert.equal(r.extra, REVIEW_SHOWN);
});
