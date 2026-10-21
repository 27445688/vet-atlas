import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCheer, parseCheer, writeCheer, SCENES, FORMS, ENDINGS } from '../worker/ai/cheer.js';
import { QUOTES, formatQuote } from '../src/quotes.js';

const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };
const user = (plan) => plan.messages.find((m) => m.role === 'user').content;
const library = QUOTES.map(formatQuote);

test('提示词（经典语句）：由模型写出原句、作者和书名；只写非常确定的，不确定就改写书评；列出常见的伪名言', () => {
  const plan = planCheer(seq(0.1, 0.4, 0.2, 0.3));
  assert.equal(plan.mode, 'quote');
  const u = user(plan);
  for (const t of ['"quote"', '"book"', '"author"', '非常确定', '不要改写', '六便士', '有画面', '60 到 110 个字', '加油', '不要假装知道她做过什么']) assert.ok(u.includes(t), t);
  assert.ok(!JSON.stringify(plan.messages).includes('高艳茹'));
});

test('提示词（书评）：由模型挑一本真实的书写书评，只写感受，不复述情节、不引用', () => {
  const plan = planCheer(seq(0.1, 0.4, 0.9, 0.3));
  assert.equal(plan.mode, 'review');
  const u = user(plan);
  for (const t of ['"review"', '"book"', '真实存在', '不复述情节', '不引用', '不写作者名']) assert.ok(u.includes(t), t);
});

test('解析经典语句：排成“原句”——作者《书名》；多余的引号和书名号去掉', () => {
  const plan = planCheer(seq(0.1, 0.4, 0.2, 0.3));
  const r = parseCheer('{"text": "“你把小事做好的样子很好看。”", "quote": "“一个人可以被毁灭，但不能被打败。”", "author": "海明威", "book": "《老人与海》"}', plan);
  assert.deepEqual(r, { text: '你把小事做好的样子很好看。', extra: '“一个人可以被毁灭，但不能被打败。”——海明威《老人与海》' });
  assert.equal(parseCheer('{"text": "你很好。", "quote": "天行健，君子以自强不息。", "book": "周易·乾·象传"}', plan).extra, '“天行健，君子以自强不息。”——《周易·乾·象传》');
});

test('解析经典语句：常见伪名言、缺书名或太长太短时不用，改用核对过的一句', () => {
  const plan = planCheer(seq(0.1, 0.4, 0.2, 0.3));
  for (const bad of [
    '{"text": "你很好。", "quote": "满地都是六便士，他却抬头看见了月亮。", "author": "毛姆", "book": "月亮与六便士"}',
    '{"text": "你很好。", "quote": "我用尽了全力，过着平凡的一生。", "author": "毛姆", "book": "月亮与六便士"}',
    '{"text": "你很好。", "quote": "无论何人，无论何时，人们总要在乌云周围寻索着浪漫的微光活下去。", "author": "村上春树", "book": "海边的卡夫卡"}',
    '{"text": "你很好。", "quote": "好。", "author": "某人", "book": "某书"}',
    '{"text": "你很好。", "quote": "一句没有出处的话。"}',
  ]) assert.ok(library.includes(parseCheer(bad, plan, () => 0.3).extra), bad);
});

test('解析书评：带上作者和书名；书评里出现引号（像在引用原句）或太短时不用', () => {
  const plan = planCheer(seq(0.1, 0.4, 0.9, 0.3));
  const r = parseCheer('{"text": "你很好。", "review": "写尽了苦难，也写尽了活下去的力量。", "author": "余华", "book": "《活着》"}', plan);
  assert.equal(r.extra, '书评 · 余华《活着》：写尽了苦难，也写尽了活下去的力量。');
  assert.ok(library.includes(parseCheer('{"text": "你很好。", "review": "书里说“人是为活着本身而活着”。", "author": "余华", "book": "活着"}', plan, () => 0.2).extra));
  assert.ok(library.includes(parseCheer('{"text": "你很好。", "review": "好书", "author": "余华", "book": "活着"}', plan, () => 0.2).extra));
});

test('解析：不是 JSON 时取第一段做鼓励，第二段用核对过的一句；没有鼓励的话就报错', () => {
  const plan = planCheer(seq(0.1, 0.4, 0.2, 0.3));
  const loose = parseCheer('你认真生活的样子很动人。\n\n“某句话”——某人', plan, () => 0);
  assert.equal(loose.text, '你认真生活的样子很动人。');
  assert.equal(loose.extra, library[0]);
  assert.throws(() => parseCheer('{"text": "", "quote": "x"}', plan), /empty/);
});

test('经典语句只用中文：英文原句或英文作者书名不用；缺句末标点时补上句号', () => {
  const plan = planCheer(seq(0.1, 0.4, 0.2, 0.3));
  assert.ok(user(plan).includes('通行的中文译文'));
  const en = parseCheer('{"text": "你很好。", "quote": "It is not in the stars to hold our destiny but in ourselves.", "author": "William Shakespeare", "book": "Julius Caesar"}', plan, () => 0.3);
  assert.ok(library.includes(en.extra), en.extra);
  const enName = parseCheer('{"text": "你很好。", "quote": "凡是过去，皆为序章。", "author": "William Shakespeare", "book": "The Tempest"}', plan, () => 0.3);
  assert.ok(library.includes(enName.extra), enName.extra);
  assert.equal(parseCheer('{"text": "你很好。", "quote": "莫听穿林打叶声，何妨吟啸且徐行", "author": "苏轼", "book": "定风波"}', plan).extra, '“莫听穿林打叶声，何妨吟啸且徐行。”——苏轼《定风波》');
  assert.equal(parseCheer('{"text": "你很好。", "quote": "决定我们成为什么样的人的，不是我们的能力，而是我们的选择。", "author": "J.K.罗琳", "book": "哈利·波特与密室"}', plan).extra, '“决定我们成为什么样的人的，不是我们的能力，而是我们的选择。”——J.K.罗琳《哈利·波特与密室》');
});

// A provider that answers after `ms` (or fails), and stops when the request is cancelled.
function provider(script) {
  const calls = [];
  const fetchImpl = (url, init) => new Promise((resolve, reject) => {
    const step = script[calls.length] ?? script.at(-1); calls.push({ aborted: false });
    const me = calls.at(-1);
    init.signal?.addEventListener('abort', () => { me.aborted = true; reject(Object.assign(new Error('aborted'), { name: 'AbortError' })); });
    setTimeout(() => {
      if (step.fail) resolve(new Response('{"error":{"message":"busy"}}', { status: 503 }));
      else resolve(new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: JSON.stringify({ text: step.text, review: '它让人相信平凡的日子里也有尊严和光亮。', author: '路遥', book: '平凡的世界' }) } }] })}\n\ndata: [DONE]\n\n`));
    }, step.ms);
  });
  return { calls, fetchImpl };
}
const env = { DASHSCOPE_API_KEY: 'k' };
const review = () => 0.9; // review mode for every draw

test('第一次请求迟迟不回时再发一次，用先回来的；慢的那次被取消', async () => {
  const p = provider([{ ms: 1000, text: '慢的' }, { ms: 5, text: '快的' }]);
  const r = await writeCheer(env, { fetchImpl: p.fetchImpl, random: review, hedgeMs: 20, capMs: 2000 });
  assert.equal(r.text, '快的');
  assert.equal(p.calls.length, 2);
  assert.equal(p.calls[0].aborted, true);
});

test('第一次很快就失败时立刻重试一次；两次都失败才报错', async () => {
  const ok = provider([{ ms: 1, fail: true }, { ms: 5, text: '第二次' }]);
  assert.equal((await writeCheer(env, { fetchImpl: ok.fetchImpl, random: review, hedgeMs: 500, capMs: 2000 })).text, '第二次');
  const bad = provider([{ ms: 1, fail: true }, { ms: 1, fail: true }]);
  await assert.rejects(writeCheer(env, { fetchImpl: bad.fetchImpl, random: review, hedgeMs: 500, capMs: 2000 }));
  assert.equal(bad.calls.length, 2);
});

test('总时长有上限：都没回来就放弃并取消请求（页面显示兜底的两段）', async () => {
  const p = provider([{ ms: 5000, text: 'x' }]);
  await assert.rejects(writeCheer(env, { fetchImpl: p.fetchImpl, random: review, hedgeMs: 20, capMs: 80 }), /timeout|upstream/);
  assert.ok(p.calls.every((c) => c.aborted));
});

test('提示词（第一段）：每次一个具体的生活场景和一种写法；要求具体细节，不许编造经历；点名禁用空泛的词', () => {
  const plan = planCheer(seq(0.1, 0.4, 0.2, 0.3));
  const u = user(plan);
  for (const t of ['这次的切入点', '这次的写法', '看得见、摸得着的细节', '不要假装知道她做过什么', '笃定', '从容', '静水流深', '本身就', '比喻最多一个', '60 到 110 个字', '工作常常很累']) assert.ok(u.includes(t), t);
  assert.ok(SCENES.length >= 35 && FORMS.length >= 8);
  assert.ok(SCENES.some((x) => u.includes(x)) && FORMS.some((x) => u.includes(x)));
  assert.ok(!JSON.stringify(plan.messages).includes('高艳茹'));
});

test('提示词：带上她最近看过的几段，要求这次的意思、句式、比喻明显不同，书和句子也不重复', () => {
  const recent = [{ text: '你安静坚持的时候，像深冬里沉稳的脉搏。', extra: '书评 · 汪曾祺《人间草木》：好。' }, { text: '第二段旧的。', extra: '“德不孤，必有邻。”——《论语》' }];
  const u = user(planCheer(seq(0.1, 0.4, 0.2, 0.3), recent));
  assert.ok(u.includes('你安静坚持的时候，像深冬里沉稳的脉搏。') && u.includes('明显不同'));
  assert.ok(u.includes('汪曾祺《人间草木》') && u.includes('德不孤，必有邻'));
  assert.ok(!user(planCheer(seq(0.1, 0.4, 0.2, 0.3))).includes('最近已经写过'));
});

test('提示词：开头不用“当你”，结尾方式每次随机，不用“如果今天觉得累，就……”', () => {
  const u = user(planCheer(seq(0.1, 0.4, 0.2, 0.3, 0.6)));
  assert.ok(u.includes('开头不要用“当你”') && u.includes('如果今天觉得累，就'));
  assert.ok(ENDINGS.length >= 5 && ENDINGS.some((x) => u.includes(x)));
});

test('书评开头重复了作者和书名时去掉', () => {
  const plan = planCheer(seq(0.1, 0.4, 0.9, 0.3));
  const r = parseCheer('{"text": "你很好。", "review": "维克多·弗兰克尔《活出意义来》：它让人明白，人永远拥有选择态度的自由。", "author": "维克多·弗兰克尔", "book": "活出意义来"}', plan);
  assert.equal(r.extra, '书评 · 维克多·弗兰克尔《活出意义来》：它让人明白，人永远拥有选择态度的自由。');
});

test('第二段和最近看过的同一本书或同一句话时，换成没用过的核对过的一句', () => {
  const recent = [{ text: '旧的。', extra: '书评 · 维克多·弗兰克尔《活出意义来》：旧书评。' }, { text: '旧的二。', extra: '“德不孤，必有邻。”——《论语》' }];
  const review = planCheer(seq(0.1, 0.4, 0.9, 0.3), recent);
  const r1 = parseCheer('{"text": "你很好。", "review": "又一句关于这本书的书评，换了说法。", "author": "维克多·弗兰克尔", "book": "活出意义来"}', review, () => 0.5);
  assert.ok(library.includes(r1.extra) && !r1.extra.includes('活出意义来'), r1.extra);
  const quote = planCheer(seq(0.1, 0.4, 0.2, 0.3), recent);
  const r2 = parseCheer('{"text": "你很好。", "quote": "德不孤，必有邻。", "author": "", "book": "论语"}', quote, () => 0.5);
  assert.ok(library.includes(r2.extra) && !r2.extra.includes('德不孤'), r2.extra);
});

test('和最近看过的某段有 10 个字以上相同时重写一次；第二次还是像也照常返回', async () => {
  const recent = [{ text: '你一直默默扛着工作的琐碎，这份韧性比任何口号都珍贵。', extra: '' }];
  const answers = ['新的一段，可是这份韧性比任何口号都珍贵，又重复了。', '完全不一样的第二段话。'];
  const calls = [];
  const fetchImpl = async () => { const text = answers[calls.length] ?? answers.at(-1); calls.push(text); return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: JSON.stringify({ text, review: '它让人相信平凡的日子里也有尊严和光亮。', author: '路遥', book: '平凡的世界' }) } }] })}\n\ndata: [DONE]\n\n`); };
  const r = await writeCheer({ DASHSCOPE_API_KEY: 'k' }, { fetchImpl, random: () => 0.9, recent, hedgeMs: 500, capMs: 2000 });
  assert.equal(r.text, '完全不一样的第二段话。');
  assert.equal(calls.length, 2);
  const same = ['还是这份韧性比任何口号都珍贵啊。'];
  let n = 0;
  const again = async () => { n++; return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: JSON.stringify({ text: same[0], review: '它让人相信平凡的日子里也有尊严和光亮。', author: '路遥', book: '平凡的世界' }) } }] })}\n\ndata: [DONE]\n\n`); };
  assert.equal((await writeCheer({ DASHSCOPE_API_KEY: 'k' }, { fetchImpl: again, random: () => 0.9, recent, hedgeMs: 500, capMs: 2000 })).text, same[0]);
  assert.equal(n, 2);
});
