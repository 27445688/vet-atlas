// AI answer text → safe HTML. The model may only use ### headings, - lists, **bold** and [[id]];
// everything else is escaped by renderText. [[id]] becomes a link only for this answer's refs
// (Map id → { href, name }), so an invented id can never look like a site citation. Everything from
// a line starting with 【模型补充】 sits in a labelled box: model knowledge, not checked by the site.
import { renderText } from '../kb/text.js';

const EXTRA = /^\s*(?:[-*•]\s*)?(?:#{1,6}\s*)?(?:\*\*)?【模型补充】(?:\*\*)?[:：]?\s*/; // also as a list item
// Emergencies are marked with an icon and words, never colour alone (DESIGN.md).
const ALERT = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v4M12 17.5v.5"/></svg>';

export function renderAnswer(text, refs = new Map()) {
  const ctx = { cite: () => null, link: (id) => refs.get(id) ?? null };
  const inline = (s) => renderText(s, ctx);
  const main = [], extra = [];
  let out = main, list = null;
  const close = () => { if (list) { out.push(`<${list.tag}>${list.items.join('')}</${list.tag}>`); list = null; } };
  // [[id|label]] would let the model put any name on a real link; links always show the entry's own name.
  const body = String(text ?? '').replace(/\[\[([A-Za-z0-9_-]+)\|[^\]\n]*\]\]/g, '[[$1]]');
  for (const raw of body.split('\n')) {
    let line = raw;
    if (EXTRA.test(line)) { close(); out = extra; line = line.replace(EXTRA, ''); if (!line.trim()) continue; }
    const h = line.match(/^\s*#{1,6}\s+(.*)$/);
    const ul = line.match(/^\s*[-*•]\s+(.*)$/);
    const ol = line.match(/^\s*\d+[.、)]\s*(.*)$/);
    if (h) { close(); out.push(h[1].includes('急症') ? `<h4 class="urgent">${ALERT}${inline(h[1])}</h4>` : `<h4>${inline(h[1])}</h4>`); }
    else if (ul || ol) {
      const tag = ul ? 'ul' : 'ol';
      if (list?.tag !== tag) { close(); list = { tag, items: [] }; }
      list.items.push(`<li>${inline((ul ?? ol)[1])}</li>`);
    } else if (line.trim()) { close(); out.push(`<p>${inline(line.trim())}</p>`); }
    else close();
  }
  close();
  return main.join('') + (extra.length ? `<div class="ai-extra"><span class="ai-extra-tag">模型补充 · 未经本站核对</span>${extra.join('')}</div>` : '');
}
