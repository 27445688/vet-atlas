import { icon, esc, spBadge, reviewBadge, sourceList, richText, entryHref, TOPIC_KIND } from '../util.js';
import { kb, api, ApiError } from '../kb.js';
import { footer } from './footer.js';

const TYPE = { structure: '3D 结构', disease: '疾病', topic: '指引', reference: '速查' };

export const title = (r, data) => data?.t.name || '临床指引';

// An id the index doesn't know may be a guide published after this tab loaded: ask the server.
export async function load(r) {
  const known = kb.get(r.arg);
  if (known && known.type !== 'topic') throw new ApiError(404, 'not a topic');
  const e = await api.entry(r.arg);
  if (e.entry.type !== 'topic') throw new ApiError(404, 'not a topic');
  return { t: e.entry, sources: e.sources, related: e.related };
}

export function render(el, r, { t, sources, related }) {
  const rt = (x) => richText(x, sources, t.species[0]);
  el.innerHTML = `<div class="wrap">
    <div class="crumbs"><a class="u" href="#/guides">临床指引</a> / ${esc(TOPIC_KIND[t.kind] || '')}</div>
    <div class="detail">
      <article>
        <h1 data-reveal>${esc(t.name)}</h1>
        ${t.en ? `<div class="sub" data-reveal style="--i:1">${esc(t.en)}</div>` : ''}
        <div class="badges" data-reveal style="--i:2">${t.species.map(spBadge).join('')}<span class="badge">${esc(TOPIC_KIND[t.kind] || t.kind)}</span>${(t.scenario || []).map((s) => `<span class="badge">${esc(s)}</span>`).join('')}${reviewBadge(t.review, t)}</div>
        <p class="lead" data-reveal style="--i:3">${rt(t.summary)}</p>
        ${t.sections.map((s, i) => `<section class="d-sec" data-reveal><h2><span class="n">${String(i + 1).padStart(2, '0')}</span>${esc(s.heading)}</h2>
          ${s.text ? `<p>${rt(s.text)}</p>` : ''}${s.items?.length ? `<ul>${s.items.map((x) => `<li>${rt(x)}</li>`).join('')}</ul>` : ''}</section>`).join('')}
        <section class="d-sec" data-reveal><h2><span class="n">${String(t.sections.length + 1).padStart(2, '0')}</span>资料来源</h2>${sourceList(sources)}</section>
      </article>
      <aside class="aside">
        ${related.length ? `<div class="card" data-reveal><h3>相关条目</h3><div class="struct-links">
          ${related.map((x) => `<a href="${entryHref(x, t.species[0])}"><span class="badge">${TYPE[x.type] || ''}</span>${esc(x.name)}${icon('arrow')}</a>`).join('')}
        </div></div>` : ''}
        <div class="card" data-reveal style="--i:1"><h3>审核状态</h3><p>${reviewBadge(t.review, t)}</p><p class="note" style="margin-top:8px">最后更新 ${esc(t.updated)}。如与最新指南不一致，以最新指南为准。</p></div>
      </aside>
    </div>
  </div>${footer()}`;
}
