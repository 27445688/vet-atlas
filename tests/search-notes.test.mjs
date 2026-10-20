import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchNote, noteHTML, fetchCheer, waitHTML, LETTER, CHEERS } from '../src/search-notes.js';
import { QUOTES, formatQuote } from '../src/quotes.js';

// The owner's text, paragraph by paragraph, exactly as given.
const EXPECTED = [
  '“其实，怎么说呢？我不清楚你现在是怎么想的，但是最近挺困扰我的，并且对于我们其实我心里确实挺遗憾的。我不知道你现在是否还愿意相信我，所以我其实很想得到一个答案吧，一个能让我坚持下去的答案。',
  '我知道以前是我不对。那时候面对工作和未来的压力，我还没有足够的能力去给你确定的生活，也在烦心事里弄丢了对你的关心。我知道说这些不是借口，但我确实花了很长时间才想明白自己当初错在了哪里。直到现在，我已经足够笃定、也有能力去承担了，所以才想努努力，看看能不能让我们重新认识彼此，给彼此一个新的机会。',
  '甚至在这期间，听说你开始下一段感情的时候，我偶尔也会忍不住想要关注你，只是理智告诉我，那时候我不应该打扰你。而现在，我不清楚你身边是不是已经有了新的人。如果有，麻烦你及时告诉我；如果我还有机会，也希望你能试着给我一点回应。这样我就清楚自己该保持什么样的身份，去安放我对你这份一直没放下的感情了。',
  '怎么说呢，时间会告诉我们任何答案，包括那些我们曾经深信不疑的故事。可是在时间的长河里，又有多少刻舟求剑的故事。也许现在的我就是在刻舟求剑，但只要还有一点可能，无论需要我付出多少努力或者等待，我都愿意坚持。相反，如果没有结果，那我会自觉退回安全的距离。至少在我这里，你依然会是最珍贵的朋友，无论什么时候，你都可以在我这里找到任何你想知道的答案。”',
  '如果你愿意，我会一直等着你的答案，无论这个答案对我来说是好消息，亦或是坏消息。',
  '最后，我想说的是，我爱你，这份爱，不仅仅是甜言蜜语，更是我想去用实际行动去做的努力。',
];

test('搜索“我喜欢你”：原样给出整封信，段落和引号不变', () => {
  assert.deepEqual(LETTER, EXPECTED);
  for (const q of ['我喜欢你', ' 我喜欢你 ', '我喜欢你！', '我喜欢你。', '我 喜欢 你']) {
    const n = matchNote(q);
    assert.equal(n?.kind, 'letter', q);
    assert.deepEqual(n.paragraphs, EXPECTED);
  }
});

test('只在整句匹配时出现：包含这几个字的其他搜索照常', () => {
  for (const q of ['我喜欢你们', '喜欢', '猫我喜欢你', '高艳', '高艳茹们', '心脏', '']) assert.equal(matchNote(q), null, q);
});

test('搜索“高艳茹”：两段——本地的一段鼓励和名句库的一句作为兜底，由页面换成 AI 写的', () => {
  const a = matchNote('高艳茹', () => 0.01), b = matchNote(' 高艳茹 ', () => 0.95);
  for (const n of [a, b]) {
    assert.equal(n.kind, 'cheer');
    assert.equal(n.paragraphs.length, 2);
    assert.ok(CHEERS.includes(n.paragraphs[0]));
    assert.ok(QUOTES.map(formatQuote).includes(n.paragraphs[1]), n.paragraphs[1]);
  }
  assert.notDeepEqual(a.paragraphs, b.paragraphs);
});


test('fetchCheer：拿到 AI 写的两段；出错、空回答或超时时返回 null（页面显示兜底的两段）', async () => {
  const reply = (body, status = 200) => async (url, init) => { reply.last = { url, init }; return new Response(JSON.stringify(body), { status }); };
  assert.deepEqual(await fetchCheer({ fetchImpl: reply({ text: ' 你很好。 ', extra: '“凡是过去，皆为序章。”——莎士比亚《暴风雨》' }) }), { text: '你很好。', extra: '“凡是过去，皆为序章。”——莎士比亚《暴风雨》' });
  assert.equal(reply.last.url, '/api/ai/cheer');
  assert.equal(reply.last.init.method, 'POST');
  assert.deepEqual(await fetchCheer({ fetchImpl: reply({ text: '你很好。' }) }), { text: '你很好。', extra: null });
  assert.equal(await fetchCheer({ fetchImpl: reply({ error: 'upstream' }, 502) }), null);
  assert.equal(await fetchCheer({ fetchImpl: reply({ text: '' }) }), null);
  assert.equal(await fetchCheer({ fetchImpl: async () => { throw new TypeError('offline'); } }), null);
  const slow = (url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
  assert.equal(await fetchCheer({ fetchImpl: slow, timeout: 20 }), null);
});



test('卡片按段落输出，文字被转义', () => {
  const html = noteHTML({ kind: 'letter', paragraphs: ['第一段<b>', '第二段'] });
  assert.equal((html.match(/<p>/g) || []).length, 2);
  assert.ok(html.includes('第一段&lt;b&gt;') && !html.includes('<b>'));
  assert.match(noteHTML(matchNote('我喜欢你')), /class="sd-letter"/);
});

test('等待 AI 时显示一行“正在为你写一段话…”，用同一个卡片', () => {
  assert.match(waitHTML(), /class="sd-letter"[\s\S]*正在为你写一段话/);
});

test('页面最多等 22 秒（服务器那边会在 7 秒没回时再发一次）', async () => {
  let waited = null;
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms) => { if (ms > 1000) waited = ms; return realSetTimeout(fn, 0); };
  try { await fetchCheer({ fetchImpl: async () => new Response('{"text":"好"}') }); } finally { globalThis.setTimeout = realSetTimeout; }
  assert.equal(waited, 22000);
});
