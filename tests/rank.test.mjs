import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokens, makeIndex } from '../src/kb/rank.js';
import { normalize } from '../src/kb/normalize.js';

test('tokens：汉字两两成词，英文按整词，字段分隔符断开', () => {
  assert.deepEqual(tokens('猫尿闭\u0001fic'), ['猫尿', '尿闭', 'fic']);
  assert.deepEqual(tokens('猫'), ['猫']);
});

const docs = [
  { id: 'fic', text: normalize('猫特发性膀胱炎，频繁蹲猫砂盆，尿少，舔生殖器') },
  { id: 'uo', text: normalize('公猫尿道梗阻：无尿、频繁蹲盆，急症') },
  { id: 'gdv', text: normalize('犬胃扩张扭转：干呕、腹胀') },
];

test('一句病例描述按相关度排序', () => {
  const ids = makeIndex(docs).search('3岁公猫一天多次蹲猫砂盆，尿很少').map((r) => r.id);
  assert.ok(ids.indexOf('fic') >= 0 && ids.indexOf('uo') >= 0, ids.join());
  assert.ok(!ids.includes('gdv') || ids.indexOf('gdv') === ids.length - 1, ids.join());
});

test('只有标点时没有结果；权重为 0 的条目被排除', () => {
  const idx = makeIndex(docs);
  assert.deepEqual(idx.search('！！'), []);
  assert.ok(!idx.search('公猫蹲盆', { weight: (id) => (id === 'uo' ? 0 : 1) }).some((r) => r.id === 'uo'));
});
