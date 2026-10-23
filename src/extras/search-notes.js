// Two notes the site owner placed in site search (src/search.js): typing exactly one of these phrases
// shows the note instead of search results. Spaces and punctuation around the words don't matter.
// Kept apart from the knowledge base: nothing else on the site depends on this folder.
import { QUOTES, CHEERS, formatQuote } from './quotes.js';
import { esc } from '../kb/text.js';
import { apiURL, aiHeaders } from '../kb.js';

// “我喜欢你”: the owner's letter, word for word as given (blank lines separate paragraphs). The first
// line is its title.
const LETTER_TEXT = `致高艳茹的一封信，其实与其说这是一封信吧，不如说这是一份独属我自己内心深处的独白

其实，怎么说呢？我不清楚你现在是怎么想的，但是最近挺困扰我的，并且对于我们其实我心里确实挺遗憾的。

我不知道你现在是否还愿意“相信”我，又或者说是否愿意“信任”我，因为对我来说，一路经历这么多知道自己想要什么。

所以对现在的我来说，其实很想得到一个答案吧，一个能让我坚持下去的答案。

对于之前来说，不可否认的是，是我的不对。那时候面对工作和未来的压力（大白话，就是钱，那个时候确实是没钱了，谈恋爱是需要花钱的，我又没有工作，而且身上也没有一份像样的技能，不知道自己能不能给到你幸福，甚至我都不清楚自己能不能养活我自己）我还没有足够的能力去给你确定的生活，也在烦心事里弄丢了对你的关心。

我知道说这些不是借口，但我确实花了很长时间才想明白自己当初错在了哪里。

直到现在，我已经足够笃定、也有能力去承担了（因为大致知道自己未来的规划了，并且其实我知道你现在工作的状态，也许也迷茫，但我想要尽可能的去帮助你走出这个困境）所以才想努努力，看看能不能让我们重新认识彼此，给彼此一个新的机会。

甚至在这期间，听说你重新开始了一段感情的时候，我偶尔也会忍不住想要关注你，只是理智告诉我，那时候我不应该打扰你。

而现在，我不清楚你身边是不是已经有了新的人。如果有，麻烦你及时告诉我；如果我还有机会，也希望你能试着给我一点回应。这样我就清楚自己该保持什么样的身份，去安放我对你这份一直没放下的感情了。

因为在四月份的时候（也许是四月份吧，那个时候我已经和你确认了一次信息，那个时候我提到过，可是也考虑到你需要时间好好思考一下）

包括现在平时，我其实很想来和你谈谈，为什么很多次都没有打扰你，因为我也是这么过来的，我清楚的知道去考虑未来还有去想工作的时候，精神上的疲惫，知道上班有多累，所以我愿意给你留够时间。

包括你下班了可能更需要的是一个人独处的环境，好好放松放松，这个时候如果我再打扰你，可能会让你感到困扰。所以我尽可能的去做到让你自己一个人好好休息。

但是针对你平时日常消息的回应或者说其他方面的回应，我不清楚这是否属于你对于朋友之间的礼貌回复，亦或者说是还没有考虑好自己的感情。

这些能否我们之间认真沟通一下，也不说是让我明白你的想法吧，至少就是让我知道自己是否，就比如上面提到的，如果你在和别人聊天，那你完全可以告诉我，我会自觉的退出。

如果说你仅仅是因为工作的累和精神的疲惫导致你不愿意讨论这些问题，就每天只想安安静静的自己一个人，那也没问题，你可以告诉我，我会理解并做出相应调整，就也可以说是给我自己一个答案吧。

因为对我来说，目前的我在规划未来，这个未来，如果你愿意，那这个未来就包含你。如果你不愿意，那我就得重新认识并思考自己。

怎么说呢，时间会告诉我们任何答案，包括那些我们曾经深信不疑的故事。可是在时间的长河里，又有多少刻舟求剑的故事。

也许现在的我就是在刻舟求剑，但只要还有一点可能，无论需要我付出多少努力或者等待，我都愿意坚持。相反，如果没有结果，那我会自觉退回安全的距离。

至少在我这里，你依然会是最珍贵的朋友，无论什么时候，我都无条件值得你信任，我现在就可以这么担保。未来，无论我们是恋人也好，朋友也好，我都是最值得你信任的那一个。你都可以在我这里找到任何你想知道的答案。

如果你愿意，我会一直等着你的答案，无论这个答案对我来说是好消息，亦或是坏消息。

最后，我想说的是，我爱你，这份爱，不仅仅是甜言蜜语，更是我想未来去用实际行动去做的努力。`;
const [LETTER_HEAD, ...LETTER_BODY] = LETTER_TEXT.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
export const LETTER_TITLE = LETTER_HEAD;
export const LETTER = LETTER_BODY;



const key = (text) => String(text ?? '').replace(/[\s，。！？!?、,.~～…“”"'‘’：:；;]/g, '');

// The note for a search text, or null. rng: Math.random (tests pass their own).
export function matchNote(text, rng = Math.random) {
  const k = key(text);
  if (k === '我喜欢你') return { kind: 'letter', title: LETTER_TITLE, paragraphs: LETTER };
  if (k === '高艳茹') {
    const at = (list) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
    return { kind: 'cheer', paragraphs: [at(CHEERS), formatQuote(at(QUOTES))] };
  }
  return null;
}

// The AI's { text, extra } (extra may be null), or null on any failure or after `timeout` ms (the page
// keeps its own paragraphs).
// The last 6 results this browser showed, sent along so the next one differs (localStorage; optional).
const RECENT = 'va-cheer-recent';
const defaultStorage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
const readRecent = (storage) => { try { const v = JSON.parse(storage?.getItem(RECENT) ?? '[]'); return Array.isArray(v) ? v.slice(0, 6) : []; } catch { return []; } };

// 22 s: the server sends a second request if the first stalls (7 s) and gives up at 20 s.
export async function fetchCheer({ fetchImpl = globalThis.fetch, timeout = 22000, storage = defaultStorage() } = {}) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeout);
  const recent = readRecent(storage);
  try {
    // The iOS app pays with the visitor's own 百炼 key; without one the server refuses the app and the
    // page keeps its own paragraphs.
    const headers = { 'content-type': 'application/json', ...(await aiHeaders('dashscope')) };
    const r = await fetchImpl(apiURL('/api/ai/cheer'), { method: 'POST', headers, body: JSON.stringify({ recent }), signal: ctl.signal });
    if (!r.ok) return null;
    const j = await r.json();
    if (typeof j?.text !== 'string' || !j.text.trim()) return null;
    const out = { text: j.text.trim(), extra: typeof j.extra === 'string' && j.extra.trim() ? j.extra.trim() : null };
    try { storage?.setItem(RECENT, JSON.stringify([out, ...recent].slice(0, 6))); } catch { /* full or blocked: fine */ }
    return out;
  } catch { return null; } finally { clearTimeout(timer); }
}


export const noteHTML = (note) => `<article class="sd-letter" data-kind="${note.kind}">${note.title ? `<h3 class="sd-letter-title">${esc(note.title)}</h3>` : ''}${note.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}</article>`;
// While the AI writes: a quiet line in the same card, so the layout doesn't jump.
export const waitHTML = () => '<article class="sd-letter" data-kind="cheer"><p class="sd-wait"><span class="spinner sm"></span>正在为你写一段话…</p></article>';
