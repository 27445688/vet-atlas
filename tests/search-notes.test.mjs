import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchNote, noteHTML, fetchCheer, waitHTML, LETTER, LETTER_TITLE } from '../src/extras/search-notes.js';
import { QUOTES, CHEERS, formatQuote } from '../src/extras/quotes.js';

test('搜索“我喜欢你”：原样给出整封信——第一行是标题，其余 20 段段落不变', () => {
  assert.equal(LETTER_TITLE, '致高艳茹的一封信，其实与其说这是一封信吧，不如说这是一份独属我自己内心深处的独白');
  assert.equal(LETTER.length, 20);
  assert.equal(LETTER[0], '其实，怎么说呢？我不清楚你现在是怎么想的，但是最近挺困扰我的，并且对于我们其实我心里确实挺遗憾的。');
  assert.equal(LETTER[1], '我不知道你现在是否还愿意“相信”我，又或者说是否愿意“信任”我，因为对我来说，一路经历这么多知道自己想要什么。');
  assert.equal(LETTER[8], '因为在四月份的时候（也许是四月份吧，那个时候我已经和你确认了一次信息，那个时候我提到过，可是也考虑到你需要时间好好思考一下）');
  assert.equal(LETTER.at(-1), '最后，我想说的是，我爱你，这份爱，不仅仅是甜言蜜语，更是我想未来去用实际行动去做的努力。');
  assert.ok(LETTER.every((p) => p === p.trim() && p.length > 10 && !p.includes('\n')));
  for (const q of ['我喜欢你', ' 我喜欢你 ', '我喜欢你！', '我喜欢你。', '我 喜欢 你']) {
    const n = matchNote(q);
    assert.equal(n?.kind, 'letter', q);
    assert.equal(n.title, LETTER_TITLE);
    assert.deepEqual(n.paragraphs, LETTER);
  }
});

test('信件卡片：标题单独一行，正文按段落输出', () => {
  const html = noteHTML(matchNote('我喜欢你'));
  assert.match(html, /^<article class="sd-letter" data-kind="letter"><h3 class="sd-letter-title">致高艳茹的一封信/);
  assert.equal((html.match(/<p>/g) || []).length, 20);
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

test('fetchCheer：把最近看过的 6 段带给服务器（避免重复），并记下这次的', async () => {
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  let sent = null;
  const reply = (n) => async (url, init) => { sent = JSON.parse(init.body); return new Response(JSON.stringify({ text: `第${n}段。`, extra: `书评 · 某人《某书${n}》：好。` })); };
  for (let n = 1; n <= 8; n++) await fetchCheer({ fetchImpl: reply(n), storage });
  assert.equal(sent.recent.length, 6);
  assert.deepEqual(sent.recent[0], { text: '第7段。', extra: '书评 · 某人《某书7》：好。' }, '最新的在前');
  assert.deepEqual(JSON.parse(mem.get('va-cheer-recent')).map((r) => r.text), ['第8段。', '第7段。', '第6段。', '第5段。', '第4段。', '第3段。']);
  const broken = { getItem: () => '{bad', setItem: () => { throw new Error('full'); } };
  assert.ok(await fetchCheer({ fetchImpl: reply(9), storage: broken }), '存储坏了也照常');
});
