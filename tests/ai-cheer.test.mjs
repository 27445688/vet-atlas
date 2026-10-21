import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCheer, parseCheer, writeCheer, STYLE_EXAMPLES } from '../worker/ai/cheer.js';
import { QUOTES, formatQuote } from '../src/quotes.js';
import { CHEERS } from '../src/search-notes.js';

const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };
const user = (plan) => plan.messages.find((m) => m.role === 'user').content;
const library = QUOTES.map(formatQuote);
const QUOTE_PLAN = () => planCheer(seq(0.2, 0.3, 0.5, 0.7));
const REVIEW_PLAN = (recent) => planCheer(seq(0.9, 0.3, 0.5, 0.7), recent);
const WORK = /上班|下班|加班|工作|通勤|写字楼|同事|领导|老板|职场|打卡|开会|地铁|公交|周一早上/;

// ---- first paragraph ----

test('第一段：励志、夸赞、鼓舞人心的短文案，方向不限；每次随机放 3 条风格参考，要求不照抄', () => {
  const u = user(QUOTE_PLAN());
  for (const t of ['励志、夸赞、鼓舞人心的短文案', '方向不限', '40 到 80 个字', '有画面的比喻', '化用一句常见的俗语名言', '风格参考', '不要照抄或改写', '写给所有正在努力生活的人']) assert.ok(u.includes(t), t);
  assert.equal(STYLE_EXAMPLES.length, 10);
  assert.equal(STYLE_EXAMPLES.filter((x) => u.includes(x)).length, 3, '每次 3 条');
  for (const old of ['这次的关键词', '一句鼓励、励志、夸赞她的话', '这次的切入点', '小标题']) assert.ok(!u.includes(old), `去掉了：${old}`);
});

test('提示词里不提上班、工作（免得把模型带偏）', () => {
  for (const plan of [QUOTE_PLAN(), REVIEW_PLAN()]) assert.ok(!/上班|下班|加班|工作|职场/.test(JSON.stringify(plan.messages)));
  assert.ok(!JSON.stringify(QUOTE_PLAN().messages).includes('高艳茹'));
});

test('示例只作风格参考：写出来的和某条示例有 10 个字以上相同时重写一次', async () => {
  const copied = STYLE_EXAMPLES[0].slice(0, 20) + '，然后改了一点。';
  const p = provider([{ text: copied }, { text: '完全自己写的一段新文案。' }]);
  assert.equal((await writeCheer(env, { fetchImpl: p.fetchImpl, random: review, hedgeMs: 500, capMs: 2000 })).text, '完全自己写的一段新文案。');
  assert.equal(p.calls.length, 2);
});

test('提示词带上她最近看过的几句：这次写一句不一样的，书和句子也不重复', () => {
  const recent = [{ text: '你安静坚持的时候，像深冬里沉稳的脉搏。', extra: '书评 · 汪曾祺《人间草木》：好。' }, { text: '第二段旧的。', extra: '“德不孤，必有邻。”——《论语》' }];
  const u = user(planCheer(seq(0.2, 0.3, 0.5, 0.7), recent));
  assert.ok(u.includes('你安静坚持的时候，像深冬里沉稳的脉搏。') && u.includes('换一换'));
  assert.ok(u.includes('汪曾祺《人间草木》') && u.includes('德不孤，必有邻'));
  assert.ok(!user(QUOTE_PLAN()).includes('最近已经看过'));
});

// ---- second paragraph: prompts ----

test('提示词（经典语句）：由模型写原句、作者、书名，没把握时 sure 填 false（页面标“出处待考”）', () => {
  const plan = QUOTE_PLAN();
  assert.equal(plan.mode, 'quote');
  const u = user(plan);
  for (const t of ['"quote"', '"book"', '"author"', '"sure"', '出处待考', '非常确定', '不要改写', '六便士', '通行的中文译文']) assert.ok(u.includes(t), t);
});

test('提示词（书评）：由模型挑一本真实的书写书评，只写感受，不复述情节、不重复作者书名', () => {
  const plan = REVIEW_PLAN();
  assert.equal(plan.mode, 'review');
  const u = user(plan);
  for (const t of ['"review"', '"book"', '真实存在', '不复述情节', '不引用', '不写作者名']) assert.ok(u.includes(t), t);
});

// ---- second paragraph: shown, never replaced; doubtful lines marked ----

test('经典语句排成“原句”——作者《书名》；多余的引号书名号去掉，缺句末标点补句号', () => {
  const plan = QUOTE_PLAN();
  assert.deepEqual(parseCheer('{"text": "“你把小事做好的样子很好看。”", "quote": "“一个人可以被毁灭，但不能被打败。”", "author": "海明威", "book": "《老人与海》", "sure": true}', plan),
    { text: '你把小事做好的样子很好看。', extra: '“一个人可以被毁灭，但不能被打败。”——海明威《老人与海》' });
  assert.equal(parseCheer('{"text": "你很好。", "quote": "莫听穿林打叶声，何妨吟啸且徐行", "author": "苏轼", "book": "定风波", "sure": true}', plan).extra, '“莫听穿林打叶声，何妨吟啸且徐行。”——苏轼《定风波》');
  assert.equal(parseCheer('{"text": "你很好。", "quote": "天行健，君子以自强不息。", "book": "周易·乾·象传", "sure": true}', plan).extra, '“天行健，君子以自强不息。”——《周易·乾·象传》');
});

test('有问题的经典语句照样显示，只在末尾标“（出处待考）”：伪名言、外文、缺书名、模型自己没把握', () => {
  const plan = QUOTE_PLAN();
  const shown = (raw) => parseCheer(raw, plan, () => 0.3).extra;
  assert.equal(shown('{"text": "你很好。", "quote": "满地都是六便士，他却抬头看见了月亮。", "author": "毛姆", "book": "月亮与六便士", "sure": true}'), '“满地都是六便士，他却抬头看见了月亮。”——毛姆《月亮与六便士》（出处待考）');
  assert.equal(shown('{"text": "你很好。", "quote": "无论何人，无论何时，人们总要在乌云周围寻索着浪漫的微光活下去。", "author": "村上春树", "book": "海边的卡夫卡", "sure": true}'), '“无论何人，无论何时，人们总要在乌云周围寻索着浪漫的微光活下去。”——村上春树《海边的卡夫卡》（出处待考）');
  assert.equal(shown('{"text": "你很好。", "quote": "It is not in the stars to hold our destiny but in ourselves.", "author": "William Shakespeare", "book": "Julius Caesar", "sure": true}'), '“It is not in the stars to hold our destiny but in ourselves.”——William Shakespeare《Julius Caesar》（出处待考）');
  assert.equal(shown('{"text": "你很好。", "quote": "一句没有出处的话。"}'), '“一句没有出处的话。”（出处待考）');
  assert.equal(shown('{"text": "你很好。", "quote": "生活明朗，万物可爱。", "author": "某人", "book": "某书", "sure": false}'), '“生活明朗，万物可爱。”——某人《某书》（出处待考）');
});

test('和核对过的名句库一致的句子不标注，即使模型说没把握', () => {
  const r = parseCheer('{"text": "你很好。", "quote": "一个人可以被毁灭，但不能被打败。", "author": "海明威", "book": "老人与海", "sure": false}', QUOTE_PLAN());
  assert.equal(r.extra, '“一个人可以被毁灭，但不能被打败。”——海明威《老人与海》');
});

test('书评照样显示：带作者和书名；开头重复的作者书名去掉；缺书名时写“书评：”', () => {
  const plan = REVIEW_PLAN();
  assert.equal(parseCheer('{"text": "你很好。", "review": "写尽了苦难，也写尽了活下去的力量。", "author": "余华", "book": "《活着》"}', plan).extra, '书评 · 余华《活着》：写尽了苦难，也写尽了活下去的力量。');
  assert.equal(parseCheer('{"text": "你很好。", "review": "维克多·弗兰克尔《活出意义来》：人永远拥有选择态度的自由。", "author": "维克多·弗兰克尔", "book": "活出意义来"}', plan).extra, '书评 · 维克多·弗兰克尔《活出意义来》：人永远拥有选择态度的自由。');
  assert.equal(parseCheer('{"text": "你很好。", "review": "书里说“人是为活着本身而活着”。", "author": "余华", "book": "活着"}', plan).extra, '书评 · 余华《活着》：书里说“人是为活着本身而活着”。');
  assert.equal(parseCheer('{"text": "你很好。", "review": "一本让人安静下来的书。"}', plan).extra, '书评：一本让人安静下来的书。');
});

test('第二段和最近看过的同一本书或同一句话时，换成没用过的核对过的一句', () => {
  const recent = [{ text: '旧的。', extra: '书评 · 维克多·弗兰克尔《活出意义来》：旧书评。' }, { text: '旧的二。', extra: '“德不孤，必有邻。”——《论语》' }];
  const r1 = parseCheer('{"text": "你很好。", "review": "又一句关于这本书的书评，换了说法。", "author": "维克多·弗兰克尔", "book": "活出意义来"}', REVIEW_PLAN(recent), () => 0.5);
  assert.ok(library.includes(r1.extra) && !r1.extra.includes('活出意义来'), r1.extra);
  const r2 = parseCheer('{"text": "你很好。", "quote": "德不孤，必有邻。", "author": "", "book": "论语", "sure": true}', planCheer(seq(0.2, 0.3, 0.5, 0.7), recent), () => 0.5);
  assert.ok(library.includes(r2.extra) && !r2.extra.includes('德不孤'), r2.extra);
});

test('不是 JSON 时取第一段，第二段用核对过的一句；第一段为空就报错', () => {
  const loose = parseCheer('你认真生活的样子很动人。\n\n“某句话”——某人', QUOTE_PLAN(), () => 0);
  assert.equal(loose.text, '你认真生活的样子很动人。');
  assert.equal(loose.extra, library[0]);
  assert.throws(() => parseCheer('{"text": "", "quote": "x"}', QUOTE_PLAN()), /empty/);
});

// ---- requests: hedging, repeats, work ----

const sse = (obj) => new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: JSON.stringify(obj) } }] })}\n\ndata: [DONE]\n\n`);
const reviewOut = (text) => ({ text, review: '它让人相信平凡的日子里也有尊严和光亮。', author: '路遥', book: '平凡的世界' });
function provider(script) {
  const calls = [];
  const fetchImpl = (url, init) => new Promise((resolve, reject) => {
    const step = script[calls.length] ?? script.at(-1); calls.push({ aborted: false });
    const me = calls.at(-1);
    init.signal?.addEventListener('abort', () => { me.aborted = true; reject(Object.assign(new Error('aborted'), { name: 'AbortError' })); });
    setTimeout(() => resolve(step.fail ? new Response('{"error":{"message":"busy"}}', { status: 503 }) : sse(reviewOut(step.text))), step.ms ?? 1);
  });
  return { calls, fetchImpl };
}
const env = { DASHSCOPE_API_KEY: 'k' };
const review = () => 0.9;

test('第一次请求迟迟不回时再发一次，用先回来的；慢的那次被取消', async () => {
  const p = provider([{ ms: 1000, text: '慢的。' }, { ms: 5, text: '快的。' }]);
  const r = await writeCheer(env, { fetchImpl: p.fetchImpl, random: review, hedgeMs: 20, capMs: 2000 });
  assert.equal(r.text, '快的。');
  assert.equal(p.calls[0].aborted, true);
});

test('第一次很快就失败时立刻重试一次；两次都失败才报错', async () => {
  const ok = provider([{ fail: true }, { text: '第二次。' }]);
  assert.equal((await writeCheer(env, { fetchImpl: ok.fetchImpl, random: review, hedgeMs: 500, capMs: 2000 })).text, '第二次。');
  const bad = provider([{ fail: true }, { fail: true }]);
  await assert.rejects(writeCheer(env, { fetchImpl: bad.fetchImpl, random: review, hedgeMs: 500, capMs: 2000 }));
  assert.equal(bad.calls.length, 2);
});

test('总时长有上限：都没回来就放弃并取消请求', async () => {
  const p = provider([{ ms: 5000, text: 'x' }]);
  await assert.rejects(writeCheer(env, { fetchImpl: p.fetchImpl, random: review, hedgeMs: 20, capMs: 80 }), /timeout|upstream/);
  assert.ok(p.calls.every((c) => c.aborted));
});

test('和最近看过的某段有 10 个字以上相同时重写一次；第二次还是像也照常返回', async () => {
  const recent = [{ text: '你一直默默扛着生活的琐碎，这份韧性比任何口号都珍贵。', extra: '' }];
  const p = provider([{ text: '新的一段，可是这份韧性比任何口号都珍贵，又重复了。' }, { text: '完全不一样的第二段话。' }]);
  assert.equal((await writeCheer(env, { fetchImpl: p.fetchImpl, random: review, recent, hedgeMs: 500, capMs: 2000 })).text, '完全不一样的第二段话。');
  const q = provider([{ text: '还是这份韧性比任何口号都珍贵啊。' }]);
  assert.equal((await writeCheer(env, { fetchImpl: q.fetchImpl, random: review, recent, hedgeMs: 500, capMs: 2000 })).text, '还是这份韧性比任何口号都珍贵啊。');
  assert.equal(q.calls.length, 2);
});

test('写到上班、工作时重写一次；还是写到就换成本地的一段暖心话（第二段照常）', async () => {
  const p = provider([{ text: '下班后把菜切得细细的，听油锅滋啦一声响。' }, { text: '周末的阳光晒在被子上，闻起来像刚出炉的面包。' }]);
  assert.equal((await writeCheer(env, { fetchImpl: p.fetchImpl, random: review, hedgeMs: 500, capMs: 2000 })).text, '周末的阳光晒在被子上，闻起来像刚出炉的面包。');
  const q = provider([{ text: '加班到很晚也要记得吃饭。' }]);
  const r = await writeCheer(env, { fetchImpl: q.fetchImpl, random: review, hedgeMs: 500, capMs: 2000 });
  assert.ok(CHEERS.includes(r.text) && !WORK.test(r.text), r.text);
  assert.equal(r.extra, '书评 · 路遥《平凡的世界》：它让人相信平凡的日子里也有尊严和光亮。');
});
