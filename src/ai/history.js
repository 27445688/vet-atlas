// What a 病例助手 conversation sends to the model: the case card and the most recent turns.
// Shared by the page (which sends only this) and the Worker (which rebuilds it from what it gets).
//
// The case card is every fact about the animal: the first question (signalment, complaint), every
// later question (owner's answers, new results) and the photos. It is sent whole on every turn, so a
// long conversation never loses them. Only the last two answers are kept: they are derived from the
// facts, and the model needs them to update rather than repeat itself.
export const HISTORY = { answers: 2, answerChars: 4000, supplementChars: 6000, retrievalChars: 1500 };

const cut = (s) => (s.length > HISTORY.answerChars ? s.slice(0, HISTORY.answerChars) + '…' : s);

// Index of the first message of the recent window: the question before the earliest kept answer, or
// the newest question when no answer is kept.
function windowStart(ms) {
  const answer = ms.findIndex((m) => m.role === 'assistant');
  if (answer < 0) return ms.length - 1;
  let i = answer - 1;
  while (i > 0 && ms[i].role !== 'user') i--;
  return Math.max(i, 0);
}

// messages: [{ role: 'user' | 'assistant', content: string }], oldest first, ending with the new
// question. Returns the first question, the supplements that fit (oldest dropped first), then the
// recent window (its questions and the kept answers, cut to length).
export function trimHistory(messages) {
  const ms = messages.filter((m) => m.role === 'user' || m.content.trim());
  while (ms[0]?.role === 'assistant') ms.shift(); // a list cut by an older page may start mid-turn
  if (!ms.length) return [];
  const answers = ms.map((m, i) => (m.role === 'assistant' ? i : -1)).filter((i) => i >= 0);
  const keep = new Set(answers.slice(-HISTORY.answers));
  const kept = ms.filter((m, i) => m.role === 'user' || keep.has(i)).map((m) => (m.role === 'assistant' ? { ...m, content: cut(m.content) } : m));
  const start = windowStart(kept);
  if (start === 0) return kept;
  const supplements = kept.slice(1, start);
  let total = supplements.reduce((n, m) => n + m.content.length, 0);
  while (supplements.length && total > HISTORY.supplementChars) total -= supplements.shift().content.length;
  return [kept[0], ...supplements, ...kept.slice(start)];
}

// trimmed (from trimHistory) → messages for the provider, alternating user/assistant and ending with
// a user message. The first one is the case card, with the photos as image parts.
export function buildHistory(trimmed, images = []) {
  if (!trimmed.length) return [];
  const start = windowStart(trimmed);
  const supplements = trimmed.slice(1, start === 0 ? 1 : start);
  const head = `【病例卡】\n病例描述：${trimmed[0].content}`
    + (supplements.length ? `\n后续补充：\n${supplements.map((m, i) => `${i + 1}. ${m.content}`).join('\n')}` : '');
  const groups = [{ role: 'user', text: head }];
  let label = start > 0; // the window's first question follows the card, under its own heading
  for (const m of trimmed.slice(start === 0 ? 1 : start)) {
    const g = groups.at(-1);
    if (g.role !== m.role) groups.push({ role: m.role, text: m.content });
    else if (label) g.text += `\n\n【最近的对话】\n${m.content}`;
    else g.text += `\n${m.content}`; // a failed or stopped question and the next one
    label = false;
  }
  return groups.map((g, i) => ({
    role: g.role,
    content: i === 0 && images.length ? [{ type: 'text', text: g.text }, ...images.map((url) => ({ type: 'image_url', image_url: { url } }))] : g.text,
  }));
}

// The text the site's knowledge is searched with: every question of the case, the newest kept whole.
export function retrievalText(trimmed) {
  const qs = trimmed.filter((m) => m.role === 'user').map((m) => m.content);
  if (!qs.length) return '';
  const last = qs.at(-1), max = HISTORY.retrievalChars;
  if (qs.length === 1) return last.slice(0, max);
  const room = max - last.length - 1;
  return room > 0 ? `${qs.slice(0, -1).join('\n').slice(0, room)}\n${last}` : last.slice(-max);
}
