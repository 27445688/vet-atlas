import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCheer, parseCheer } from '../worker/ai/cheer.js';
import { QUOTES, formatQuote } from '../src/quotes.js';

const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };
const user = (plan) => plan.messages.find((m) => m.role === 'user').content;

test('提示词（名句）：给 8 句名句库里的候选，只让模型选编号；写作要求具体、不用套话；不出现名字', () => {
  const plan = planCheer(seq(0.1, 0.4, 0.2, 0.7, 0.3, 0.9, 0.5, 0.15, 0.85, 0.6, 0.35, 0.05));
  assert.equal(plan.mode, 'quote');
  assert.equal(plan.candidates.length, 8);
  assert.ok(plan.candidates.every((c) => QUOTES.includes(c)));
  const u = user(plan);
  for (const [i, c] of plan.candidates.entries()) assert.ok(u.includes(`Q${i + 1}：${c.text}`), `Q${i + 1}`);
  for (const t of ['只填它的编号', '不要自己写名言', '加油', '用画面说话', '50 到 90 个字', '"quote"']) assert.ok(u.includes(t), t);
  assert.ok(!JSON.stringify(plan.messages).includes('高艳茹'));
});

test('提示词（书评）：给一本真实的书，只写感受，不复述情节、不编原句', () => {
  const plan = planCheer(seq(0.1, 0.4, 0.9, 0.3));
  assert.equal(plan.mode, 'review');
  const u = user(plan);
  assert.ok(u.includes(`《${plan.book.title}》`) && u.includes(plan.book.author));
  for (const t of ['不复述情节', '不引用', '"review"']) assert.ok(u.includes(t), t);
});

test('解析：名句只按编号从名句库取原文和出处；编号不对或不是 JSON 时换成候选里的一句', () => {
  const plan = planCheer(seq(0.1, 0.4, 0.2, 0.7, 0.3, 0.9, 0.5, 0.15, 0.85, 0.6, 0.35, 0.05));
  const ok = parseCheer('{"text": "“你把小事做好的样子很好看。”", "quote": "Q3"}', plan);
  assert.deepEqual(ok, { text: '你把小事做好的样子很好看。', extra: formatQuote(plan.candidates[2]) });
  const bad = parseCheer('{"text": "你很好。", "quote": "Q99"}', plan, () => 0.5);
  assert.ok(plan.candidates.map(formatQuote).includes(bad.extra));
  const loose = parseCheer('你认真生活的样子很动人。\n\n“某句编的名言”——某人', plan, () => 0);
  assert.equal(loose.text, '你认真生活的样子很动人。');
  assert.equal(loose.extra, formatQuote(plan.candidates[0]));
  assert.throws(() => parseCheer('{"text": "", "quote": "Q1"}', plan), /empty/);
});

test('解析：书评带上书名；书评里出现引号（像在引用原句）就不用，改用名句库的一句', () => {
  const plan = planCheer(seq(0.1, 0.4, 0.9, 0.3));
  const r = parseCheer('{"text": "你很好。", "review": "写尽了苦难，也写尽了活下去的力量。"}', plan);
  assert.equal(r.extra, `书评 · ${plan.book.author}《${plan.book.title}》：写尽了苦难，也写尽了活下去的力量。`);
  const quoting = parseCheer('{"text": "你很好。", "review": "书里说“人是为活着本身而活着”。"}', plan, () => 0.2);
  assert.ok(QUOTES.map(formatQuote).includes(quoting.extra), quoting.extra);
  const tooShort = parseCheer('{"text": "你很好。", "review": "好书"}', plan, () => 0.2);
  assert.ok(QUOTES.map(formatQuote).includes(tooShort.extra));
});
