// Two notes the site owner placed in site search (main.js): typing exactly one of these phrases shows
// the note instead of search results. Spaces and punctuation around the words don't matter.

import { QUOTES, formatQuote } from './quotes.js';

// “我喜欢你”: the owner's letter, word for word, one string per paragraph.
export const LETTER = [
  '“其实，怎么说呢？我不清楚你现在是怎么想的，但是最近挺困扰我的，并且对于我们其实我心里确实挺遗憾的。我不知道你现在是否还愿意相信我，所以我其实很想得到一个答案吧，一个能让我坚持下去的答案。',
  '我知道以前是我不对。那时候面对工作和未来的压力，我还没有足够的能力去给你确定的生活，也在烦心事里弄丢了对你的关心。我知道说这些不是借口，但我确实花了很长时间才想明白自己当初错在了哪里。直到现在，我已经足够笃定、也有能力去承担了，所以才想努努力，看看能不能让我们重新认识彼此，给彼此一个新的机会。',
  '甚至在这期间，听说你开始下一段感情的时候，我偶尔也会忍不住想要关注你，只是理智告诉我，那时候我不应该打扰你。而现在，我不清楚你身边是不是已经有了新的人。如果有，麻烦你及时告诉我；如果我还有机会，也希望你能试着给我一点回应。这样我就清楚自己该保持什么样的身份，去安放我对你这份一直没放下的感情了。',
  '怎么说呢，时间会告诉我们任何答案，包括那些我们曾经深信不疑的故事。可是在时间的长河里，又有多少刻舟求剑的故事。也许现在的我就是在刻舟求剑，但只要还有一点可能，无论需要我付出多少努力或者等待，我都愿意坚持。相反，如果没有结果，那我会自觉退回安全的距离。至少在我这里，你依然会是最珍贵的朋友，无论什么时候，你都可以在我这里找到任何你想知道的答案。”',
  '如果你愿意，我会一直等着你的答案，无论这个答案对我来说是好消息，亦或是坏消息。',
  '最后，我想说的是，我爱你，这份爱，不仅仅是甜言蜜语，更是我想去用实际行动去做的努力。',
];

// “高艳茹”: two paragraphs Qwen writes fresh on every search (POST /api/ai/cheer, worker/ai/cheer.js):
// encouragement and praise, then a classic line or a short book review. If the AI can't answer, one
// of these and a line from src/quotes.js are shown instead.
export const CHEERS = [
  '你认真生活的样子，本身就很动人。那些别人看不见的坚持，时间都会替你记得。',
  '累了就停一停，没关系。你已经做得比自己以为的好太多了。',
  '你的温柔不是软弱，而是一种很少见的力量。愿这个世界也同样温柔地待你。',
  '不用急着成为谁。你现在的样子，就已经很值得被喜欢。',
  '今天也许不太顺，但你从来不是会被一件小事打败的人。深呼吸，明天的风会比今天轻一点。',
  '你笑起来的时候，身边的人都会不自觉地放松下来。这是你送给别人的礼物，也别忘了留一点给自己。',
  '你比自己想象中更勇敢。那些咬着牙走过的路，都在悄悄把你变成更好的人。',
  '愿你想要的都在路上，在乎的人都在身边，每天醒来都觉得生活值得。',
  '你身上有一种很干净的认真：答应的事会做到，喜欢的事会做好。这真的很了不起。',
  '别对自己太苛刻。允许自己偶尔慢下来、偶尔不完美，你依然闪闪发光。',
  '世界很大，你很好。无论走到哪里，都会有人因为认识你而觉得幸运。',
  '如果今天有点难，就把它当作故事里需要翻过去的一页。翻过去，后面还有很多好看的章节在等你。',
];

const key = (text) => String(text ?? '').replace(/[\s，。！？!?、,.~～…“”"'‘’：:；;]/g, '');

// The note for a search text, or null. rng: Math.random (tests pass their own).
export function matchNote(text, rng = Math.random) {
  const k = key(text);
  if (k === '我喜欢你') return { kind: 'letter', paragraphs: LETTER };
  if (k === '高艳茹') {
    const at = (list) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
    return { kind: 'cheer', paragraphs: [at(CHEERS), formatQuote(at(QUOTES))] };
  }
  return null;
}

// The AI's { text, extra } (extra may be null), or null on any failure or after `timeout` ms (the page
// keeps its own paragraphs).
// 22 s: the server sends a second request if the first stalls (7 s) and gives up at 20 s.
export async function fetchCheer({ fetchImpl = globalThis.fetch, timeout = 22000 } = {}) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetchImpl('/api/ai/cheer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', signal: ctl.signal });
    if (!r.ok) return null;
    const j = await r.json();
    if (typeof j?.text !== 'string' || !j.text.trim()) return null;
    return { text: j.text.trim(), extra: typeof j.extra === 'string' && j.extra.trim() ? j.extra.trim() : null };
  } catch { return null; } finally { clearTimeout(timer); }
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const noteHTML = (note) => `<article class="sd-letter" data-kind="${note.kind}">${note.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}</article>`;
// While the AI writes: a quiet line in the same card, so the layout doesn't jump.
export const waitHTML = () => '<article class="sd-letter" data-kind="cheer"><p class="sd-wait"><span class="spinner sm"></span>正在为你写一段话…</p></article>';
