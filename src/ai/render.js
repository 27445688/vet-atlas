// AI answer text → safe HTML. The model may only use ### headings, - lists, **bold** and [[id]];
// everything else is escaped by renderText. [[id]] becomes a link only for this answer's refs
// (Map id → { href, name }), so an invented id can never look like a site citation; any other id
// shows the entry's name (opts.nameOf) or the bare id, as plain text. Model knowledge is marked:
// everything after 【模型补充】 sits in a labelled box (the prompt puts it last; a marker written
// mid-line splits the line there, so nothing after it passes as site knowledge), a line ending in
// “（模型补充）” gets a small tag, and opts.modelOnly (no site knowledge at all) boxes the whole answer.
// opts.bare leaves out the box (the caller places the text; used for the line still being streamed).
import { renderText } from '../kb/text.js';
import { doseIn } from '../kb/dose.js';

const EXTRA = /^\s*(?:[-*•]\s*)?(?:#{1,6}\s*)?(?:\*\*)?【模型补充】(?:\*\*)?[:：]?\s*/; // also as a list item
const MID = /(?:\*\*)?【模型补充】/;
const splitMid = (ln) => { const m = ln.match(MID); return m && m.index > 0 && !EXTRA.test(ln) ? [ln.slice(0, m.index), ln.slice(m.index)] : [ln]; };
// A line with a drug dose: the AI gave it, so it is marked 仅供参考 whatever the model wrote.
const DOSE_TAG = /\s*[（(]剂量仅供参考[）)]/g; // wherever the model put it (often before the full stop)
const DOSE_MARK = '<span class="ai-dose-mark" title="AI 给出的剂量，未经本站核对">剂量仅供参考</span>';
const SUPPLEMENT = /\s*[（(]模型补充[）)]((?:\*\*)?[。．.！!；;]?(?:\*\*)?)\s*$/; // at the end of a line
const BOX_TAG = '<span class="ai-extra-tag">模型补充 · 未经本站核对</span>';
// Emergencies are marked with an icon and words, never colour alone (DESIGN.md).
const ALERT = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v4M12 17.5v.5"/></svg>';

const indentOf = (s) => s.match(/^\s*/)[0].replace(/\t/g, '    ').length;
const listHTML = (l) => `<${l.tag}>${l.items.map((it) => `<li${it.n == null ? '' : ` value="${it.n}"`}>${it.html}${it.subs.map(listHTML).join('')}</li>`).join('')}</${l.tag}>`;

export function renderAnswer(text, refs = new Map(), { modelOnly = false, nameOf = () => undefined, bare = false } = {}) {
  const ctx = { cite: () => null, link: (id) => refs.get(id) ?? null };
  const main = [], extra = [];
  let out = main, list = null;
  // One line's inline content; a line the model marked “（模型补充）” is tagged unless it is already boxed.
  const line = (raw) => {
    const dosed = !!doseIn(raw), s = dosed ? raw.replace(DOSE_TAG, '') : raw;
    return dosed ? marked(s) + DOSE_MARK : marked(s);
  };
  const marked = (s) => {
    const m = s.match(SUPPLEMENT);
    if (!m) return renderText(s, ctx);
    const html = renderText(s.slice(0, m.index) + m[1], ctx);
    return out === extra || modelOnly ? html : `<span class="ai-extra-inline">${html}</span><span class="ai-extra-mark" title="模型自身知识，未经本站核对">模型补充</span>`;
  };
  const close = () => { if (list) { out.push(listHTML(list)); list = null; } };
  const body = String(text ?? '')
    // [[id|label]] would let the model put any name on a real link; links always show the entry's own name.
    .replace(/\[\[([A-Za-z0-9_-]+)\|[^\]\n]*\]\]/g, '[[$1]]')
    // An id outside this answer's refs is plain text: the entry's name when the site knows it.
    .replace(/\[\[([A-Za-z0-9_-]+)\]\]/g, (m, id) => (refs.has(id) ? m : nameOf(id) ?? id));
  for (const raw of body.split('\n').flatMap(splitMid)) {
    let ln = raw;
    if (EXTRA.test(ln)) { close(); out = extra; ln = ln.replace(EXTRA, ''); if (!ln.trim()) continue; }
    const h = ln.match(/^\s*#{1,6}\s+(.*)$/);
    const ul = ln.match(/^\s*[-*•]\s+(.*)$/);
    const ol = ln.match(/^\s*(\d+)[.、)](?!\d)\s*(.*)$/); // "2.5 小时" is a number, not item 2
    if (h) { close(); out.push(h[1].includes('急症') ? `<h4 class="urgent">${ALERT}${line(h[1])}</h4>` : `<h4>${line(h[1])}</h4>`); }
    else if (ul || ol) {
      // The model's own number (value=) keeps a ranking intact even when the list is interrupted.
      const tag = ul ? 'ul' : 'ol', item = { n: ol ? Number(ol[1]) : null, html: line(ul ? ul[1] : ol[2]), subs: [] };
      const indent = indentOf(ln), parent = list?.items.at(-1);
      if (parent && indent > list.indent) { // an indented item belongs to the item above it
        const sub = parent.subs.at(-1);
        if (sub?.tag === tag) sub.items.push(item); else parent.subs.push({ tag, items: [item] });
      } else {
        if (list?.tag !== tag) { close(); list = { tag, indent, items: [] }; }
        list.items.push(item);
      }
    } else if (ln.trim()) { close(); out.push(`<p>${line(ln.trim())}</p>`); }
    // A blank line keeps the list open: a loosely spaced ranking is still one list.
  }
  close();
  if (bare) return main.join('') + extra.join('');
  if (modelOnly) return `<div class="ai-extra">${BOX_TAG}${main.join('')}${extra.join('')}</div>`;
  return main.join('') + (extra.length ? `<div class="ai-extra">${BOX_TAG}${extra.join('')}</div>` : '');
}
