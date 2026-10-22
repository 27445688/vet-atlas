import { icon, esc, spBadge, urgencyBadge, reviewBadge, sysChip, anatomyHref, diseaseHref, sourceList, fmtPct, richText } from '../util.js';
import { kb, api, ApiError } from '../kb.js';
import { dxSrc, figureOf } from '../images.js';
import { footer } from './footer.js';
import { SPECIES_LABEL } from '../kb/labels.js';

export const title = (r, data) => data?.d.name || '疾病库';

// An id the index doesn't know may be a disease published after this tab loaded: ask the server.
// The prevalence data is optional (only the VetCompass card needs it).
export async function load(r) {
  const known = kb.get(r.arg);
  if (known && known.type !== 'disease') throw new ApiError(404, 'not a disease');
  const [e, epi] = await Promise.all([api.entry(r.arg), api.epi().catch(() => null)]);
  if (e.entry.type !== 'disease') throw new ApiError(404, 'not a disease');
  return { d: e.entry, sources: e.sources, epi };
}

export function render(el, r, { d, sources, epi }) {
  const rt = (t) => richText(t, sources, d.species[0]);
  const list = (arr) => `<ul>${arr.map((x) => `<li>${rt(x)}</li>`).join('')}</ul>`;
  const META = epi ? { dog: epi.dog.meta, cat: epi.cat.meta } : null;
  const fig = figureOf(d);
  const sp0 = fig.sp;
  const all = kb.all('disease'), idx = all.findIndex((x) => x.id === d.id);
  const prev = all[(idx - 1 + all.length) % all.length], next = all[(idx + 1) % all.length];
  let n = 0;
  const sec = (title, body, extra = '') => `<section class="d-sec ${extra}" data-reveal><h2><span class="n">${String(++n).padStart(2, '0')}</span>${title}</h2>${body}</section>`;
  const figSt = kb.get(fig.s);
  el.innerHTML = `<div class="wrap">
    <div class="crumbs"><a class="u" href="/diseases">疾病库</a> / ${esc(kb.system(d.system)?.name || '')}</div>
    <div class="detail">
      <article>
        <h1 data-reveal>${esc(d.name)}</h1>
        <div class="sub" data-reveal style="--i:1">${esc(d.en)}</div>
        <div class="badges" data-reveal style="--i:2">${d.species.map(spBadge).join('')}${sysChip(d.system)}${urgencyBadge(d.urgency)}${reviewBadge(d.review, d)}</div>
        ${d.aliases?.length ? `<p class="note aliases" data-reveal style="--i:2">又称：${d.aliases.map(esc).join('、')}</p>` : ''}
        <p class="lead" data-reveal style="--i:3">${rt(d.summary)}</p>
        ${d.urgency === 'emergency' ? `<div class="callout danger" style="margin-top:14px">${icon('alert')}<span><b>急症：</b>需要立即就诊和处理，不建议“观察一下再说”。</span></div>` : ''}
        ${sec('易感因素', `<p>${rt(d.risk)}</p>`)}
        ${sec('临床症状', list(d.signs))}
        ${sec('诊断', list(d.dx))}
        ${sec('治疗原则', list(d.tx) + `<p class="note" style="margin-top:8px">本站不提供药物剂量，请查阅最新版处方集（如 Plumb's）、药品说明书和医院规范。</p>`)}
        ${sec('预后', `<p>${rt(d.prognosis)}</p>`)}
        ${d.diff ? sec('犬猫差异', `<p>${rt(d.diff)}</p>`) : ''}
        ${sec(`${icon('clip')}实习要点`, list(d.tips), 'tips')}
        ${sec('资料来源', sourceList(sources))}
        <nav class="two-col" style="margin-top:40px" aria-label="上一个 / 下一个疾病">
          <a class="card lift" style="padding:14px 16px" href="${diseaseHref(prev.id)}"><span class="note">← 上一个</span><div style="font-weight:650">${esc(prev.name)}</div></a>
          <a class="card lift" style="padding:14px 16px;text-align:right" href="${diseaseHref(next.id)}"><span class="note">下一个 →</span><div style="font-weight:650">${esc(next.name)}</div></a>
        </nav>
      </article>
      <aside class="aside">
        <figure class="card fig-card" data-reveal>
          <a class="img" href="${anatomyHref(fig.s, sp0)}" aria-label="在 3D 中查看${esc(figSt?.name || '')}"><img class="img-fade" src="${dxSrc(d.id)}" alt="${esc(d.name)}受累结构示意" width="800" height="500"></a>
          <figcaption class="plate-cap"><span class="no">图</span><span>${esc(figSt?.name || '')}（${SPECIES_LABEL[sp0]}）</span><span class="latin">${esc(figSt?.latin || '')}</span></figcaption>
        </figure>
        <div class="card" data-reveal style="--i:1"><h3>在 3D 模型中查看</h3><div class="struct-links">
          ${d.structures.map((id) => kb.get(id)).filter(Boolean).map((s) => `<a href="${anatomyHref(s.id, sp0)}"><span class="dot" style="background:${kb.system(s.system)?.color}"></span>${esc(s.name)}${icon('arrow')}</a>`).join('')}
        </div></div>
        ${d.epi?.length && META ? `<div class="card" data-reveal style="--i:2"><h3>初级诊疗患病率 · VetCompass</h3>
          ${d.epi.map((e) => `<div class="stat-tile"><span class="lbl">英国${SPECIES_LABEL[e.sp]} · ${e.label ? esc(e.label) + ' · ' : ''}第 ${e.rank} 位</span><span class="val">${fmtPct(e.pct, e.sp)}%<small>${META[e.sp].year} 年 · n=${META[e.sp].n.toLocaleString()}</small></span></div>`).join('')}
          <p class="note" style="margin-top:8px"><a class="u" href="/data">查看完整数据 →</a></p></div>` : ''}
        <div class="card" data-reveal style="--i:3"><h3>审核状态</h3><p>${reviewBadge(d.review, d)}</p><p class="note" style="margin-top:8px">${d.review.status === 'reviewed' ? `由 ${esc(d.review.by)} 于 ${esc(d.review.date)} 审核。` : '本条目依据所列来源整理改写，尚待执业兽医逐条审核。'}如与最新指南不一致，以最新指南为准。最后更新 ${esc(d.updated)}。</p></div>
      </aside>
    </div>
  </div>${footer()}`;
}
