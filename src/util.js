import { kb } from './kb.js';
import { renderText, esc } from './kb/text.js';
import { SPECIES_LABEL, TYPE_LABEL, URGENCY_LABEL } from './kb/labels.js';
import { entryPath } from './pages.js';

export { esc };

const TONE = { emergency: 'critical', urgent: 'warning', routine: 'neutral' };

// Section numbers (首页 system plates, 临床速查 sections).
export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];
// A round end for a bar scale: the largest value (times pad) rounded up to a multiple of step.
export const axisMax = (values, { step = 4, pad = 1 } = {}) => Math.max(step, Math.ceil((Math.max(0, ...values) * pad) / step) * step);

const P = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.6 9.6 0 0 0 4.4-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  cube: '<path d="M12 2 3 7v10l9 5 9-5V7l-9-5Z"/><path d="m3 7 9 5 9-5M12 12v10"/>',
  book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5v-17Z"/><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>',
  chart: '<path d="M3 3v18h18"/><rect x="7" y="11" width="3" height="6" rx="1"/><rect x="12" y="7" width="3" height="10" rx="1"/><rect x="17" y="13" width="3" height="4" rx="1"/>',
  clip: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h4"/>',
  shield: '<path d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3Z"/><path d="m9 12 2 2 4-4"/>',
  rotate: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 3v6h6"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  focus: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><circle cx="12" cy="12" r="3"/>',
  isolate: '<circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  alert: '<path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v4M12 17.5v.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  menu: '<path d="M4 8h16M4 16h16"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
  sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  back: '<path d="M15 5 8 12l7 7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  folder: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2.5h7.5A2.5 2.5 0 0 1 21 10v7.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-10Z"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  pin: '<path d="M12 16v6M8 3h8l-1 6 3 3.5V15H6v-2.5L9 9 8 3Z"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
export const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;
export const PAW = '<svg viewBox="0 0 32 32" aria-hidden="true"><ellipse cx="16" cy="20.5" rx="5.6" ry="4.6"/><circle cx="9.2" cy="13.6" r="2.4"/><circle cx="13.4" cy="9.6" r="2.4"/><circle cx="18.6" cy="9.6" r="2.4"/><circle cx="22.8" cy="13.6" r="2.4"/></svg>';

export const spBadge = (sp) => (SPECIES_LABEL[sp] ? `<span class="badge ${sp}">${SPECIES_LABEL[sp]}</span>` : '');
export const urgencyBadge = (u) => {
  if (!URGENCY_LABEL[u] || u === 'routine') return '';
  return `<span class="badge ${TONE[u]}">${u === 'emergency' ? icon('alert') : ''}${URGENCY_LABEL[u]}</span>`;
};
// review: { status, by, date }; changedAfterReview comes from the entry API.
export const reviewBadge = (review, { changedAfterReview = false } = {}) => {
  if (review?.status === 'reviewed' && changedAfterReview) return `<span class="badge warning" title="${esc(review.by)} 于 ${esc(review.date)} 审核后，内容又有修改">审核后有修改</span>`;
  if (review?.status === 'reviewed') return `<span class="badge ok">已审核 · ${esc(review.by)} · ${esc(review.date)}</span>`;
  return '<span class="badge review" title="内容依据权威资料整理，尚待执业兽医逐条审核">待兽医审核</span>';
};
export const sysChip = (sys) => { const s = kb.system(sys); return s ? `<span class="badge"><span class="dot" style="background:${esc(s.color)}"></span>${esc(s.name)}</span>` : ''; };

// Inside the 3D atlas, a link to another structure keeps the model on screen (species, sex) unless
// the structure only exists in the other one — so jumping around doesn't silently swap cat for dog.
const atlasModel = () => {
  const loc = globalThis.location;
  return loc?.pathname === '/anatomy' ? new URLSearchParams(loc.search ?? '') : null;
};
export const anatomyHref = (id, sp) => {
  const st = kb.get(id), cur = atlasModel();
  const q = new URLSearchParams({ sp: st?.only || sp || cur?.get('sp') || 'dog', s: id });
  const sex = st?.sex || (cur?.get('sex') === 'female' ? 'female' : null);
  if (sex) q.set('sex', sex);
  return `/anatomy?${q}`;
};
export const diseaseHref = (id) => entryPath('disease', id);
export const topicHref = (id) => entryPath('topic', id);
export const referenceHref = (id) => `/reference?to=${encodeURIComponent(id)}`;
export const entryHref = (e, sp) => {
  if (!e) return null;
  if (e.type === 'structure') return anatomyHref(e.id, sp);
  if (e.type === 'reference') return referenceHref(e.id);
  return entryPath(e.type, e.id);
};
// Global search results (main.js). hits: entries, plus 病例助手 rows ({ type: 'ai', name, resume }).
// A listbox for the combobox input: options have ids (the input's aria-activedescendant), are chosen
// with the arrow keys rather than Tab, and group headers are presentation only.
export const searchOptionId = (i) => `sd-opt-${i}`;
// opts.note: a status line after the first row (e.g. the search itself failed).
export function searchResultsHTML(hits, sel, { note } = {}) {
  let last = '';
  return hits.map((h, i) => {
    const attrs = `id="${searchOptionId(i)}" data-i="${i}" role="option" aria-selected="${i === sel}" tabindex="-1"`;
    if (h.type === 'ai') {
      last = 'ai';
      return `<a class="sd-item sd-ai ${i === sel ? 'on' : ''}" href="${h.href}" ${attrs}><span class="spark">✦</span>
          <span class="sd-main"><span>${h.resume ? '回到病例助手（继续上次的对话）' : `问 AI：「${esc(h.name)}」`}</span><span class="snip">病例助手：本站相关知识 + AI 分析</span></span></a>`;
    }
    const g = h.type !== last ? `<div class="sd-grp" role="presentation">${TYPE_LABEL[h.type] || ''}</div>` : '';
    last = h.type;
    return `${g}<a class="sd-item ${i === sel ? 'on' : ''}" href="${entryHref(h)}" ${attrs}>
        <span class="sd-main"><span>${esc(h.name)}</span>${h.snippet ? `<span class="snip">${esc(h.snippet)}</span>` : ''}</span><small>${esc(h.sub || '')}</small></a>`;
  }).map((html, i) => (i === 0 && note ? `${html}<div class="sd-note" role="status">${esc(note)}</div>` : html)).join('');
}
// Review status and last update of a 临床速查 block (DESIGN: every piece of knowledge shows both).
export const blockMeta = (b) => `<p class="ref-meta">${reviewBadge(b.review, b)}<span>最后更新 ${esc(b.updated ?? '—')}</span></p>`;
// A red-flag card (首页 and 临床速查): an emergency carries an icon and words, never colour alone.
// A flag without a disease (误食毒物) points at the toxin table.
export const redFlagCard = (f, attrs = '') => `<a class="flag" href="${f.id ? diseaseHref(f.id) : referenceHref('toxins')}"${attrs ? ` ${attrs}` : ''}><b>${icon('alert')}${esc(f.title)}</b><span>${esc(f.text)}</span></a>`;
export const diseaseChip = (id) => { const d = kb.get(id); return d ? `<a class="chip" href="${diseaseHref(id)}">${esc(d.name)}</a>` : ''; };

// Knowledge text → safe HTML. Citations are numbered by their position in `sources` (the entry's
// reference list, already in citation order); [[id]] links resolve through the index.
// ns must match the sourceList the numbers point to; pages with several lists give each its own.
// A citation's href is the current page with ?to=<anchor>: a click scrolls in place (main.js), and
// opening it in a new tab loads the page at that source instead of a 404.
export function citeHref(anchor) {
  const loc = globalThis.location;
  if (!loc?.pathname) return `#${anchor}`;
  const params = new URLSearchParams(loc.search ?? '');
  params.set('to', anchor);
  return `${loc.pathname}?${params}`;
}

export function richText(text, sources = [], sp, ns = 'ref') {
  return renderText(text, {
    ns, citeHref,
    cite: (id) => { const i = sources.findIndex((s) => s.id === id); return i < 0 ? null : i + 1; },
    link: (id) => { const e = kb.get(id); return e ? { href: entryHref(e, sp), name: e.name } : null; },
  });
}

export function sourceList(sources, ns = 'ref') {
  return `<ol class="src-list">${sources.map((s, i) => {
    const title = s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>` : esc(s.title);
    return `<li id="${ns}-${i + 1}">${esc(s.who)}. ${title}. ${s.journal ? esc(s.journal) + '. ' : ''}${s.year}.${s.verified ? ' <span class="badge ok" title="已对照原文核对具体数据">已核对原文</span>' : ''}</li>`;
  }).join('')}</ol>`;
}

// VetCompass 犬表保留两位小数，猫表保留一位，与原文一致
export const fmtPct = (v, sp) => v.toFixed(sp === 'cat' ? 1 : 2);
