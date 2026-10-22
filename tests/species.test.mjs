import { test } from 'node:test';
import assert from 'node:assert/strict';
import { speciesIn, onlySpecies, splitSpecies, suits } from '../src/kb/species.js';

test('物种识别：一句话提到哪些物种；只提到一种时才算“关于这种”', () => {
  assert.deepEqual(speciesIn('3 岁公猫尿少'), ['cat']);
  assert.deepEqual(speciesIn('狗和猫都吐'), ['dog', 'cat']);
  assert.equal(onlySpecies('老年犬咳嗽'), 'dog');
  assert.equal(onlySpecies('狗和猫都吐'), null);
  assert.equal(onlySpecies('心杂音'), null);
});

test('搜索里的犬/狗/猫变成物种筛选；两个字的病名（猫瘟）保留为文字', () => {
  assert.deepEqual(splitSpecies('猫 呕吐'), { text: '呕吐', species: ['cat'] });
  assert.deepEqual(splitSpecies('猫腹泻'), { text: '腹泻', species: ['cat'] });
  assert.deepEqual(splitSpecies('猫瘟'), { text: '猫瘟', species: [] });
  assert.deepEqual(splitSpecies('猫'), { text: '猫', species: ['cat'] });
  assert.ok(suits(['dog'], []) && suits([], ['cat']) && !suits(['dog'], ['cat']));
});
