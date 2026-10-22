// Knowledge-text markup, shared by the data build (Node) and the site (browser).
// Exactly three markers exist; everything else is plain text and gets escaped:
//   **bold**   [@sourceId] / [@sourceId, locator]   [[entryId]] / [[entryId|label]]
const MARK = /\*\*(.+?)\*\*|\[@([a-z0-9_]+)(?:,\s*([^\]]+?))?\]|\[\[([A-Za-z0-9_-]+)(?:\|([^\]]+?))?\]\]/g;

// The one HTML escape of the site (pages, the Worker's page metadata, notes).
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Walks the text once, calling onText for plain runs and onMark for each marker.
function walk(text, onText, onMark) {
  const s = String(text ?? '');
  let out = '', last = 0;
  for (const m of s.matchAll(MARK)) {
    out += onText(s.slice(last, m.index)) + onMark(m);
    last = m.index + m[0].length;
  }
  return out + onText(s.slice(last));
}

export function parseMarkers(text) {
  const cites = [], links = [];
  const visit = (t) => walk(t, () => '', (m) => {
    if (m[1] !== undefined) visit(m[1]);
    else if (m[2]) cites.push({ id: m[2], loc: m[3]?.trim() || null });
    else links.push({ id: m[4], label: m[5]?.trim() || null });
    return '';
  });
  visit(text);
  return { cites, links };
}

export function findMarkupErrors(text) {
  const rest = walk(text, (t) => t, (m) => (m[1] !== undefined ? walk(m[1], (t) => t, () => '') : ''));
  const errors = [];
  if (/[【［]@/.test(rest)) errors.push('引用标记用了全角括号，应写成 [@来源id]');
  if (rest.includes('[@')) errors.push('引用标记格式不对，应为 [@来源id] 或 [@来源id, 位置]');
  if (rest.includes('[[') || rest.includes(']]')) errors.push('站内链接格式不对，应为 [[条目id]] 或 [[条目id|文字]]');
  if (rest.includes('**')) errors.push('粗体标记 ** 没有成对出现');
  if (/<[a-zA-Z/!]/.test(rest)) errors.push('文本里不允许 HTML 标签');
  return errors;
}

export function stripMarkup(text, nameOf = () => undefined) {
  return walk(text, (t) => t, (m) => {
    if (m[1] !== undefined) return stripMarkup(m[1], nameOf);
    if (m[2]) return '';
    return m[5]?.trim() || nameOf(m[4]) || m[4];
  });
}

// ctx.cite(id, loc) -> reference number or null; ctx.link(id) -> { href, name } or null;
// ctx.ns: id prefix of the reference list the numbers point to (default 'ref' → #ref-1);
// ctx.citeHref(anchor) → the link's href (default '#' + anchor).
export function renderText(text, ctx) {
  return walk(text, esc, (m) => {
    if (m[1] !== undefined) return `<b>${renderText(m[1], ctx)}</b>`;
    if (m[2]) {
      const loc = m[3]?.trim() || null;
      const n = ctx.cite(m[2], loc);
      const anchor = `${ctx.ns ?? 'ref'}-${n}`;
      return n ? `<sup class="cite"><a href="${esc(ctx.citeHref?.(anchor) ?? `#${anchor}`)}"${loc ? ` title="${esc(loc)}"` : ''}>${n}</a></sup>` : '';
    }
    const l = ctx.link(m[4]);
    const label = m[5]?.trim() || l?.name || m[4];
    return l ? `<a class="u" href="${esc(l.href)}">${esc(label)}</a>` : esc(label);
  });
}
