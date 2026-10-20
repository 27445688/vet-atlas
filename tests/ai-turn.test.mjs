import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chipsHTML, answerHTML, footHTML, splitLive, toMessages, savedState, doseNoteHTML, persist } from '../src/ai/turn.js';

const uo = { id: 'uo', type: 'disease', name: '公猫尿道梗阻' };

test('病例助手：被停止的最后一问也提供“重试”', () => {
  assert.match(footHTML({ status: 'stopped', answer: '半截' }, true), /已停止[\s\S]*data-retry/);
  assert.doesNotMatch(footHTML({ status: 'stopped' }, false), /data-retry/, '只有最后一问可以重试');
  assert.match(footHTML({ status: 'error', error: '断开了' }, true), /data-retry/);
});

test('病例助手：回答被截断或被过滤时，在回答下面注明，回答仍算完成', () => {
  const len = footHTML({ status: 'done', truncated: 'length', model: 'm' }, true, () => 'Model M');
  assert.ok(len.includes('回答到达长度上限被截断，可以追问“继续”。') && len.includes('Model M'), len);
  assert.ok(footHTML({ status: 'done', truncated: 'content_filter' }, true).includes('部分内容被服务商过滤。'));
  assert.doesNotMatch(footHTML({ status: 'done', truncated: 'length' }, true), /data-retry|ask-status err/);
  assert.equal(footHTML({ status: 'done', truncated: 'other' }, true), '', '不认识的原因不显示');
});

test('病例助手：本站没有检索到条目的回答写明来自模型，整段放进“模型补充”框', () => {
  const t = { q: '猫咳嗽', refs: [], answer: '- 哮喘', status: 'done', model: 'm' };
  assert.ok(chipsHTML(t).includes('本站没有检索到相关条目，以下内容来自模型，未经本站核对'), chipsHTML(t));
  assert.match(answerHTML(t), /^<div class="ai-extra">/);
  // Streaming: known as soon as the knowledge (meta) has arrived empty; not before.
  assert.ok(chipsHTML({ ...t, status: 'streaming', meta: true }).includes('本站没有检索到相关条目'));
  assert.equal(chipsHTML({ ...t, status: 'streaming' }), '');
  // AI switched off: the page's own text, not the model's.
  const offline = { ...t, offline: true, answer: 'AI 暂未开通。' };
  assert.equal(chipsHTML(offline), '');
  assert.doesNotMatch(answerHTML(offline), /ai-extra/);
  const site = { ...t, refs: [uo], answer: '见[[uo]]' };
  assert.ok(chipsHTML(site).includes('参考了本站 1 条知识'));
  assert.doesNotMatch(answerHTML(site), /ai-extra/);
});

test('病例助手：流式回答分成已写完的行和正在写的一行', () => {
  assert.deepEqual(splitLive('a\nb\nc'), ['a\nb\n', 'c']);
  assert.deepEqual(splitLive('abc'), ['', 'abc']);
  assert.deepEqual(splitLive('a\n'), ['a\n', '']);
});

test('病例助手：长对话发给服务器的只有病例卡需要的内容：所有提问（补充按上限截）+ 最近两轮回答，请求体 < 200 KB', () => {
  const turns = Array.from({ length: 30 }, (_, i) => ({ q: `问${i}` + '述'.repeat(1990), answer: `答${i}` + '长'.repeat(9000), status: 'done' }));
  turns.push({ q: '最新的问题', answer: '', status: 'streaming' });
  const m = toMessages(turns);
  assert.equal(m[0].content, turns[0].q, '第一问永远在');
  assert.deepEqual(m.at(-1), { role: 'user', content: '最新的问题' });
  const answers = m.filter((x) => x.role === 'assistant');
  assert.equal(answers.length, 2);
  assert.ok(answers[0].content.startsWith('答28') && answers[1].content.startsWith('答29'));
  assert.ok(answers.every((x) => x.content.length <= 4001), '旧回答截短');
  assert.ok(new TextEncoder().encode(JSON.stringify(m)).length < 200_000);
});


test('病例助手：会话存储里的内容格式不对时丢弃（页面照常打开），格式正确的照常恢复', () => {
  for (const v of [{ turns: 5 }, { turns: [{ q: 1, answer: '' }] }, { turns: [{ q: '问', answer: null }] }, { turns: [null] }, [], 'x', 7]) assert.equal(savedState(v), null, JSON.stringify(v));
  assert.equal(savedState(null), null);
  const ok = { turns: [{ q: '问', answer: '答', status: 'done', refs: [{ id: 'uo', name: '公猫尿道梗阻' }] }], model: 'm', think: true };
  assert.deepEqual(savedState(ok), { ...ok, photos: [] });
  assert.deepEqual(savedState({ turns: [{ q: '问', answer: '答', refs: 'bad' }] }).turns[0].refs, [], '坏掉的参考列表换成空列表');
});

test('doseNoteHTML：回答里有剂量才显示用药提示', () => {
  const note = doseNoteHTML({ answer: '- 抗菌药物：每日 bid 口服' });
  assert.ok(note.includes('回答中的药物剂量由 AI 给出，仅供参考。用药前请核对最新处方集和药品说明书，并结合动物的体重、年龄、肝肾功能和合并用药。'), note);
  assert.equal(doseNoteHTML({ answer: '体格检查' }), '');
});

test('病例助手：保存的照片格式不对时丢掉照片，对话照常恢复', () => {
  const turns = [{ q: '问', answer: '答' }];
  assert.deepEqual(savedState({ turns, photos: ['data:image/jpeg;base64,/9j/AAAA'] }).photos, ['data:image/jpeg;base64,/9j/AAAA']);
  for (const photos of ['x', [1], ['javascript:alert(1)'], Array.from({ length: 11 }, () => 'data:image/jpeg;base64,AA')]) {
    const s = savedState({ turns, photos });
    assert.deepEqual(s.photos, [], JSON.stringify(photos).slice(0, 40));
    assert.equal(s.turns.length, 1);
  }
  assert.deepEqual(savedState({ turns }).photos, []);
});

test('会话存不下（照片太多）时先去掉照片再存；还存不下就清掉，刷新后不会出现过时的对话', () => {
  const store = (limit) => { const m = new Map([['k', 'OLD']]); return { m, setItem: (k, v) => { if (v.length > limit) throw new Error('QuotaExceededError'); m.set(k, v); }, removeItem: (k) => m.delete(k) }; };
  const state = { turns: [{ q: '问', answer: '答' }], photos: ['data:image/jpeg;base64,' + 'A'.repeat(5000)] };
  const roomy = store(1e6); persist(roomy, 'k', state);
  assert.equal(JSON.parse(roomy.m.get('k')).photos.length, 1);
  const tight = store(500); persist(tight, 'k', state);
  assert.deepEqual(JSON.parse(tight.m.get('k')), { ...state, photos: [] }, '对话留下，照片不存');
  const tiny = store(10); persist(tiny, 'k', state);
  assert.equal(tiny.m.has('k'), false, '不留过时的版本');
});
