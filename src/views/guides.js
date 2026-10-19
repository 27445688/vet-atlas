import { esc, spBadge, reviewBadge, topicHref, TOPIC_KIND } from '../util.js';
import { api, kb } from '../kb.js';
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
        <p>${esc(stripMarkup(t.summary, (id) => kb.get(id)?.name))}</p>
        <div class="meta">${t.species.map(spBadge).join('')}${(t.scenario || []).map((s) => `<span class="badge">${esc(s)}</span>`).join('')}${reviewBadge(t.review)}</div>
      </a>`).join('')}</div></section>`).join('')}
    ${items.length ? '' : `<div class="card page-empty" data-reveal><h2>临床指引正在编写</h2><p>按接诊、检查、操作、急诊等场景整理的指引还在审核中。现在可以先用疾病库、病例助手和临床速查。</p>
      <div class="actions"><a class="btn primary sm" href="#/diseases">疾病库</a><a class="btn sm" href="#/ask">病例助手</a><a class="btn sm" href="#/reference">临床速查</a></div></div>`}
  </div>${footer()}`;
}
