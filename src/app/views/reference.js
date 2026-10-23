// 速查: the directory (/reference, the tab's root) and one block per page (/reference?to=<block>).
// Blocks are drawn by the website's SECTIONS; here wide tables become one small card per row.
import { esc, icon, referenceHref, sourceList, richText, blockMeta } from '../../util.js';
import { kb, api } from '../../kb.js';
import { SECTIONS } from '../../views/reference.js';

export const load = () => api.reference();

// The block ?to= names, or null (no to=, or one the app can't draw: the directory instead).
const blockOf = (r, data) => {
  const to = r.params.get('to');
  return to && SECTIONS[to] ? data?.blocks.find((b) => b.id === to) ?? null : null;
};
export const title = (r, data) => blockOf(r, data)?.name ?? '速查';

const more = (href, ic, name, sub) => `<a class="row" href="${href}"><span class="row-ic">${icon(ic)}</span><span class="row-main"><b>${name}</b><span class="sub">${sub}</span></span>${icon('chevron')}</a>`;

// topics: how many guides there are (none yet: no way in).
export function directoryHTML(blocks, { topics }) {
  return `<header class="root-head"><div><p class="label">临床速查</p><h1 class="title">速查</h1></div></header>
    <p class="sub ref-intro">接诊、住院和急诊中最常查的参考值与评分方法。参考区间因实验室、仪器和个体而异；药物剂量请用医院的剂量卡和最新版处方集。</p>
    <div class="ref-grid">${blocks.filter((b) => SECTIONS[b.id]).map((b) => `<a class="ref-card" href="${referenceHref(b.id)}"><b>${esc(b.short ?? b.name)}</b><span class="latin">${esc(b.latin ?? '')}</span></a>`).join('')}</div>
    <section class="block"><h2 class="section-title">更多</h2><div class="list">
      ${more('/data', 'chart', '数据', '犬猫常见病 · 全球数据')}
      ${more('/sources', 'shield', '来源与方法', '知识从哪里来，怎么保证准确')}
      ${topics ? more('/guides', 'clip', '临床指引', `按工作场景查 · ${topics} 篇`) : ''}
    </div></section>`;
}

function blockHTML(b) {
  const ns = `ref-${b.id}`, note = b.note ?? b.data?.note;
  return `<section class="ref-sec" id="${esc(b.id)}">
      <header class="d-head"><h1 class="title-2">${esc(b.name)}</h1><p class="latin">${esc(b.latin ?? '')}</p>${blockMeta(b)}</header>
      ${note ? `<p class="lead prose">${richText(note, b.sources, undefined, ns)}</p>` : ''}
      <div class="ref-body prose">${SECTIONS[b.id](b.data)}</div>
      ${b.footnote ? `<p class="sub ref-foot">${richText(b.footnote, b.sources, undefined, ns)}</p>` : ''}
      ${b.sources?.length ? `<section class="block"><h2 class="section-title">资料来源</h2>${sourceList(b.sources, ns)}</section>` : ''}
    </section>`;
}

export const pageHTML = (r, data, { topics }) => { const b = blockOf(r, data); return b ? blockHTML(b) : directoryHTML(data.blocks, { topics }); };

// A table with three columns or more becomes a card per row: the first cell is its title, each other
// cell is labelled with its column's heading.
function cardTables(el) {
  el.querySelectorAll('.tbl').forEach((t) => {
    const heads = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    if (heads.length < 3) return;
    t.classList.add('cards');
    t.querySelectorAll('tbody tr').forEach((tr) => [...tr.children].forEach((td, i) => { td.dataset.label = heads[i] ?? ''; }));
  });
}

export function render(el, r, data) {
  el.innerHTML = pageHTML(r, data, { topics: kb.meta?.counts?.topic ?? 0 });
  cardTables(el);
}
