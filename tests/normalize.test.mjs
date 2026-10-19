import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, terms } from '../src/kb/normalize.js';

test('normalize 统一全半角、大小写、空格和标点', () => {
  assert.equal(normalize('ＣＫＤ'), 'ckd');
  assert.equal(normalize(' G D V '), 'gdv');
  assert.equal(normalize('胃扩张-扭转（GDV）'), '胃扩张扭转gdv');
});

test('terms 拆词、去重、限长', () => {
  assert.deepEqual(terms('猫  呕吐 猫'), ['猫', '呕吐']);
  assert.deepEqual(terms('   '), []);
  assert.equal(terms('a b c d e f g').length, 5);
  assert.equal(terms('x'.repeat(100))[0].length, 32);
});
