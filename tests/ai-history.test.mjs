import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trimHistory, buildHistory, retrievalText, HISTORY } from '../src/ai/history.js';

const u = (content) => ({ role: 'user', content });
const a = (content) => ({ role: 'assistant', content });
const IMG = 'data:image/jpeg;base64,/9j/AAAA';
const textOf = (m) => (typeof m.content === 'string' ? m.content : m.content.filter((p) => p.type === 'text').map((p) => p.text).join(''));
const all = (ms) => ms.map(textOf).join('\n');
const count = (hay, needle) => hay.split(needle).length - 1;
const alternates = (ms) => ms.every((m, i) => m.role === (i % 2 ? 'assistant' : 'user')) && ms.at(-1).role === 'user';

test('第一问：病例卡就是这个问题，照片附在同一条消息里', () => {
  const ms = buildHistory(trimHistory([u('3岁公猫，耳廓发红脱毛')]), [IMG]);
  assert.equal(ms.length, 1);
  assert.equal(ms[0].role, 'user');
  const [text, img] = ms[0].content;
  assert.ok(text.text.startsWith('【病例卡】\n病例描述：3岁公猫'), text.text);
  assert.deepEqual(img, { type: 'image_url', image_url: { url: IMG } });
});

test('没有照片时内容是普通文字', () => {
  assert.equal(typeof buildHistory(trimHistory([u('猫尿少')]))[0].content, 'string');
});

test('第二问：病例卡、第一轮回答、新问题依次排列，角色交替', () => {
  const ms = buildHistory(trimHistory([u('u1'), a('a1'), u('u2')]), [IMG]);
  assert.deepEqual(ms.map((m) => m.role), ['user', 'assistant', 'user']);
  assert.equal(ms[2].content, 'u2');
  assert.ok(Array.isArray(ms[0].content), '照片在病例卡那条消息里');
});

test('第五问：第一轮回答被省略，但第一问和所有补充都还在，而且只出现一次', () => {
  const ms = buildHistory(trimHistory([u('Q1'), a('A1'), u('Q2'), a('A2'), u('Q3'), a('A3'), u('Q4'), a('A4'), u('Q5')]), [IMG]);
  const text = all(ms);
  for (const q of ['Q1', 'Q2', 'Q3', 'Q4', 'Q5']) assert.equal(count(text, q), 1, q);
  assert.ok(text.includes('A3') && text.includes('A4') && !text.includes('A1') && !text.includes('A2'), text);
  assert.ok(alternates(ms), ms.map((m) => m.role).join());
  assert.ok(textOf(ms[0]).includes('后续补充') && textOf(ms[0]).includes('【最近的对话】'), textOf(ms[0]));
  assert.ok(Array.isArray(ms[0].content), '照片每一轮都在');
});

test('补充超过 6,000 字时从最早的开始丢，第一问永不丢', () => {
  const sup = Array.from({ length: 10 }, (_, i) => u(`S${i}` + '补'.repeat(900)));
  const trimmed = trimHistory([u('第一问'), ...sup, a('答'), u('最新')]);
  const users = trimmed.filter((m) => m.role === 'user').map((m) => m.content);
  assert.equal(users[0], '第一问');
  assert.ok(!users.some((x) => x.startsWith('S0')), '最早的补充被丢掉');
  const supplements = users.slice(1, -2); // the window: the question before the kept answer, and the newest
  assert.ok(supplements.join('').length <= HISTORY.supplementChars, String(supplements.join('').length));
});

test('窗口里有失败的问题（两条连续的提问）时合并，角色仍交替', () => {
  const ms = buildHistory(trimHistory([u('u1'), a('a1'), u('u2'), u('u3'), a('a3'), u('u4')]));
  assert.ok(alternates(ms), ms.map((m) => m.role).join());
  assert.ok(ms.some((m) => m.role === 'user' && textOf(m).includes('u2') && textOf(m).includes('u3')));
});

test('旧页面只发最近 12 条（第一条可能是回答）也能处理；空回答被丢掉，长回答截短', () => {
  const trimmed = trimHistory([a('旧回答'), u('u1'), a(''), u('u2'), a('长'.repeat(5000)), u('u3')]);
  assert.equal(trimmed[0].role, 'user');
  assert.ok(trimmed.filter((m) => m.role === 'assistant').every((m) => m.content.trim() && m.content.length <= HISTORY.answerChars + 1));
  assert.ok(alternates(buildHistory(trimmed)));
});

test('检索文字包含第一问、补充和最新问题，不超过 1,500 字', () => {
  const t = retrievalText(trimHistory([u('猫耳朵红'), a('答'), u('两周了'), a('答'), u('有黑色分泌物')]));
  assert.ok(t.includes('猫耳朵红') && t.includes('两周了') && t.includes('有黑色分泌物'), t);
  const long = retrievalText(trimHistory([u('病'.repeat(2000)), u('最新问题')]));
  assert.ok(long.length <= 1500 && long.endsWith('最新问题'), String(long.length));
});
