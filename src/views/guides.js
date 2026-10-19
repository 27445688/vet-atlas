import { esc, spBadge, reviewBadge, topicHref, TOPIC_KIND } from '../util.js';
import { api } from '../kb.js';
import { stripMarkup } from '../kb/text.js';
import { footer } from './footer.js';

export const title = () => '临床指引';
export const load = () => api.list('topic');

export function render(el, r, { items }) {
  const groups = Object.entries(TOPIC_KIND).map(([kind, label]) => [kind, label, items.filter((t) => t.kind === kind)]).filter(([, , list]) => list.length);
  el.innerHTML = `<div class="wrap">
    <div class="page-head"><div class="eyebrow" data-reveal>临床指引 · ${items.length} 篇</div><h1 data-reveal style="--i:1">按工作场景查</h1><span class="latin" data-reveal style="--i:2">Ductus clinicus</span>
      <p data-reveal style="--i:3">接诊、检查、操作、住院、急诊、沟通……按实习中真实遇到的场景整理。每一条都标注出处；<b>不提供药物剂量</b>。</p></div>
    ${groups.map(([kind, label, list]) => `<section class="block" data-reveal>
      <div class="sec-head"><div><span class="k">${esc(kind)}</span><h2>${esc(label)}</h2></div><span class="note">${list.length} 篇</span></div>
      <div class="g-grid">${list.map((t, i) => `<a class="card g-card" href="${topicHref(t.id)}" data-reveal style="--i:${i % 6}">
        <h3>${esc(t.name)}</h3>${t.en ? `<div class="en">${esc(t.en)}</div>` : ''}
        <p>${esc(stripMarkup(t.summary))}</p>
        <div class="meta">${t.species.map(spBadge).join('')}${(t.scenario || []).map((s) => `<span class="badge">${esc(s)}</span>`).join('')}${reviewBadge(t.review)}</div>
      </a>`).join('')}</div></section>`).join('')}
  </div>${footer()}`;
}
