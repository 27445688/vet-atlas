import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUOTES, BOOKS, formatQuote, formatReview } from '../src/extras/quotes.js';

test('名句库：每条都有原句和出处（作者《书名》），没有重复', () => {
  assert.ok(QUOTES.length >= 50, String(QUOTES.length));
  for (const q of QUOTES) {
    assert.ok(q.text.trim() && /[。！？；]$/.test(q.text), q.text);
    assert.match(q.by, /《[^》]+》/, q.by);
    assert.ok(!/[“”"]/.test(q.text), `原句里不用双引号（外面会加）：${q.text}`);
  }
  assert.equal(new Set(QUOTES.map((q) => q.text)).size, QUOTES.length);
});

test('名句库不收流传很广、但并非出自原书的句子', () => {
  const all = QUOTES.map((q) => q.text + q.by).join('\n');
  for (const fake of ['六便士', '无声告白', '岁月静好', '你若安好', '杨绛', '三毛']) assert.ok(!all.includes(fake), fake);
});

test('书单：真实存在的书，书名和作者', () => {
  assert.ok(BOOKS.length >= 20);
  for (const b of BOOKS) assert.ok(b.title && b.author && !/[《》]/.test(b.title), JSON.stringify(b));
  assert.equal(new Set(BOOKS.map((b) => b.title)).size, BOOKS.length);
});

test('第二段的格式：名句是“原句”——出处；书评注明是书评和书名', () => {
  assert.equal(formatQuote({ text: '一个人可以被毁灭，但不能被打败。', by: '海明威《老人与海》' }), '“一个人可以被毁灭，但不能被打败。”——海明威《老人与海》');
  assert.equal(formatReview({ title: '活着', author: '余华' }, '写尽了苦难，也写尽了活下去的力量。'), '书评 · 余华《活着》：写尽了苦难，也写尽了活下去的力量。');
});
