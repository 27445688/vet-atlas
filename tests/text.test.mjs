import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMarkers, findMarkupErrors, stripMarkup, renderText } from '../src/kb/text.js';

test('parseMarkers 读取引用与链接', () => {
  const r = parseMarkers('二尖瓣听诊区[@msd]，见[[heart|心脏]]与[@ettinger, 第 250 章]。[[mmvd]]');
  assert.deepEqual(r.cites, [{ id: 'msd', loc: null }, { id: 'ettinger', loc: '第 250 章' }]);
  assert.deepEqual(r.links, [{ id: 'heart', label: '心脏' }, { id: 'mmvd', label: null }]);
});

test('findMarkupErrors 抓出写错的标记', () => {
  for (const bad of ['[@ msd]', '[@msd', '【@msd】', '<b>x</b>', '[[heart', '**未闭合']) assert.ok(findMarkupErrors(`a${bad}b`).length, bad);
  assert.deepEqual(findMarkupErrors('**粗体**[@msd][[heart|心脏]]'), []);
});

test('stripMarkup 去掉标记、链接变文字', () => {
  assert.equal(stripMarkup('**急症**[@msd]，见[[heart]]', (id) => ({ heart: '心脏' })[id]), '急症，见心脏');
});

test('renderText 转义并生成上标与链接', () => {
  const html = renderText('<i>x</i> **重**[@msd][[heart|心脏]]', { cite: () => 1, link: () => ({ href: '#/anatomy?s=heart', name: '心脏' }) });
  assert.equal(html, '&lt;i&gt;x&lt;/i&gt; <b>重</b><sup class="cite"><a href="#ref-1">1</a></sup><a class="u" href="#/anatomy?s=heart">心脏</a>');
});

test('renderText 遇到未知链接只输出文字', () => {
  assert.equal(renderText('[[nope|某处]]', { cite: () => null, link: () => null }), '某处');
});
