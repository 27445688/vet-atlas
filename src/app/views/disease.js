// 疾病 → one disease: an emergency bar when it is one, what it is, its figure (a dark frame that
// opens the 3D atlas), the sections as folds with 临床症状 and 实习要点 open, the structures to see
// in 3D, VetCompass prevalence, sources, and the diseases before and after it. Loading (and the 404
// for an id that isn't a disease) is the website's.
import { esc, icon, spBadge, urgencyBadge, reviewBadge, sysChip, anatomyHref, diseaseHref, sourceList, fmtPct, richText } from '../../util.js';
import { kb, apiURL } from '../../kb.js';
import { dxSrc, figureOf } from '../../images.js';
import { SPECIES_LABEL } from '../../kb/labels.js';

export { load, title } from '../../views/disease.js';

const NO_DOSE = '本站不提供药物剂量，请查阅最新版处方集（如 Plumb\'s）、药品说明书和医院规范。';

// Optional fields (epi, figure, aliases, diff, structures) may be missing: the page leaves that part out.
export function diseaseHTML({ d, sources, epi }) {
  const rt = (t) => (t ? richText(t, sources, d.species[0]) : '');
  const list = (arr) => `<ul>${(arr ?? []).map((x) => `<li>${rt(x)}</li>`).join('')}</ul>`;
  const fold = (title, body, open = false) => `<details class="fold"${open ? ' open' : ''}><summary>${title}${icon('chevron')}</summary><div class="fold-body">${body}</div></details>`;
  const fig = d.figure?.structures?.length ? figureOf(d) : null;
  const sp0 = fig?.sp ?? d.species[0], figSt = fig && kb.get(fig.s);
  const meta = { dog: epi?.dog?.meta, cat: epi?.cat?.meta };
  const epiRows = (d.epi ?? []).filter((e) => meta[e.sp]);
  const all = kb.all('disease'), i = all.findIndex((x) => x.id === d.id);
  const prev = i >= 0 && all.length > 1 ? all[(i - 1 + all.length) % all.length] : null;
  const next = i >= 0 && all.length > 1 ? all[(i + 1) % all.length] : null;
  const structures = (d.structures ?? []).map((id) => kb.get(id)).filter(Boolean);
  const reviewed = d.review?.status === 'reviewed';
  return `${d.urgency === 'emergency' ? `<div class="emergency-bar" role="note">${icon('alert')}<span><b>急症</b>：需要立即就诊和处理，不建议“观察一下再说”。</span></div>` : ''}
    <header class="d-head">
      <h1 class="title-2">${esc(d.name)}</h1>
      <p class="latin">${esc(d.en)}</p>
      <div class="badges">${d.species.map(spBadge).join('')}${sysChip(d.system)}${urgencyBadge(d.urgency)}${reviewBadge(d.review, d)}</div>
      ${d.aliases?.length ? `<p class="sub">又称：${d.aliases.map(esc).join('、')}</p>` : ''}
    </header>
    <p class="lead prose">${rt(d.summary)}</p>
    ${fig ? `<a class="fig-frame" href="${anatomyHref(fig.s, sp0)}"><img src="${dxSrc(d.id)}" alt="${esc(d.name)}受累结构示意" width="800" height="500" loading="lazy" decoding="async"><span class="fig-cap"><span>${esc(figSt?.name ?? '')}（${SPECIES_LABEL[sp0] ?? ''}）</span><span class="go">在 3D 中查看${icon('chevron')}</span></span></a>` : ''}
    <div class="folds prose">
      ${fold('易感因素', `<p>${rt(d.risk)}</p>`)}
      ${fold('临床症状', list(d.signs), true)}
      ${fold('诊断', list(d.dx))}
      ${fold('治疗原则', `${list(d.tx)}<p class="sub">${NO_DOSE}</p>`)}
      ${fold('预后', `<p>${rt(d.prognosis)}</p>`)}
      ${d.diff ? fold('犬猫差异', `<p>${rt(d.diff)}</p>`) : ''}
      ${fold(`${icon('clip')}实习要点`, list(d.tips), true)}
    </div>
    ${structures.length ? `<section class="block"><h2 class="section-title">在 3D 中查看</h2><div class="list">${structures.map((s) => `<a class="row" href="${anatomyHref(s.id, sp0)}"><span class="dot" style="background:${esc(kb.system(s.system)?.color ?? 'var(--faint)')}"></span><span class="row-main"><b>${esc(s.name)}</b></span>${icon('chevron')}</a>`).join('')}</div></section>` : ''}
    ${epiRows.length ? `<section class="block"><h2 class="section-title">初级诊疗患病率 · VetCompass</h2><div class="tiles">${epiRows.map((e) => `<div class="tile"><span class="sub">英国${SPECIES_LABEL[e.sp]}${e.label ? ` · ${esc(e.label)}` : ''} · 第 ${e.rank} 位</span><b>${fmtPct(e.pct, e.sp)}%</b><span class="sub">${meta[e.sp].year} 年 · n=${meta[e.sp].n.toLocaleString()}</span></div>`).join('')}</div><a class="linkish" href="/data">查看完整数据${icon('chevron')}</a></section>` : ''}
    <section class="block"><h2 class="section-title">资料来源</h2>${sourceList(sources ?? [])}</section>
    <p class="review-note sub">${reviewed ? `由 ${esc(d.review.by)} 于 ${esc(d.review.date)} 审核。` : '本条目依据所列来源整理改写，尚待执业兽医逐条审核。'}如与最新指南不一致，以最新指南为准。${d.updated ? `最后更新 ${esc(d.updated)}。` : ''}</p>
    ${prev ? `<nav class="pn" aria-label="上一种 / 下一种疾病"><a href="${diseaseHref(prev.id)}"><span class="sub">← 上一种</span><b>${esc(prev.name)}</b></a><a href="${diseaseHref(next.id)}"><span class="sub">下一种 →</span><b>${esc(next.name)}</b></a></nav>` : ''}`;
}

export function render(el, r, data) {
  el.innerHTML = diseaseHTML(data);
  // A disease newer than this app has no picture inside it: take the website's, else leave it out.
  const img = el.querySelector('.fig-frame img');
  img?.addEventListener('error', () => {
    if (img.dataset.retried) { img.closest('.fig-frame').hidden = true; return; }
    img.dataset.retried = '1'; img.src = apiURL(dxSrc(data.d.id));
  });
}
