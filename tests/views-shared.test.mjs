import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize } from '../src/kb/normalize.js';
import { REFERENCE_BLOCKS } from '../src/kb/reference-blocks.js';

globalThis.window ??= globalThis;
globalThis.matchMedia ??= () => ({ matches: true });

test('临床速查页画的块，正好是内容校验要求的那些块（src/kb/reference-blocks.js）', async () => {
  const { SECTIONS } = await import('../src/views/reference.js');
  assert.deepEqual(Object.keys(SECTIONS).sort(), Object.keys(REFERENCE_BLOCKS).sort());
});

test('疾病库筛选：和全站搜索同样的规则——每个词都要在搜索文本里，犬/猫按物种筛选', async () => {
  const { filterDiseases } = await import('../src/kb/disease-filter.js');
  const card = (id, species, text) => ({ id, species, system: 'digestive', urgency: 'urgent', search: normalize(text) });
  const list = [card('acuteGE', ['dog', 'cat'], '急性呕吐与腹泻 呕吐 腹泻'), card('gdv', ['dog'], '胃扩张-扭转 GDV 干呕'), card('hairballs', ['cat'], '毛球 呕吐')];
  assert.deepEqual(filterDiseases(list, { q: '猫 呕吐' }).map((d) => d.id), ['acuteGE', 'hairballs'], '正文里没有“猫”也能找到');
  assert.deepEqual(filterDiseases(list, { q: 'gdv' }).map((d) => d.id), ['gdv'], '大小写不影响');
  assert.deepEqual(filterDiseases(list, { q: '呕吐', sp: 'dog' }).map((d) => d.id), ['acuteGE']);
  assert.deepEqual(filterDiseases(list, { q: '' }).length, 3);
});

test('疾病库筛选：浏览器里存着旧版本的列表（卡片没有搜索文本）时，按卡片自己的字段找', async () => {
  const { filterDiseases } = await import('../src/kb/disease-filter.js');
  const old = [{ id: 'gdv', species: ['dog'], system: 'digestive', urgency: 'emergency', name: '胃扩张-扭转', en: 'GDV', aliases: ['胃扭转'], keywords: [], summary: '胃内充满气体[@msd]。', signs: ['干呕却吐不出东西'] }];
  assert.equal(filterDiseases(old, { q: '干呕' }).length, 1);
  assert.equal(filterDiseases(old, { q: '犬 胃扭转' }).length, 1);
  assert.equal(filterDiseases(old, { q: 'msd' }).length, 0, '引用标记不参与匹配');
});
