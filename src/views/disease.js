import { icon, esc, spBadge, urgencyBadge, reviewBadge, sysChip, anatomyHref, diseaseHref, sourceList, fmtPct } from '../util.js';
import { DISEASES, DISEASE_BY_ID } from '../data/diseases.js';
import { STRUCTURES } from '../data/structures.js';
import { SYSTEM_BY_ID } from '../data/systems.js';
import { DOG_META, CAT_META } from '../data/epi.js';
import { dxSrc, dxFigure } from '../images.js';
import { footer } from './footer.js';

const list = (arr) => `<ul>${arr.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;

export const title = (r) => DISEASE_BY_ID[r.arg]?.name || '疾病库';

export function render(el, r) {
  const d = DISEASE_BY_ID[r.arg];
  if (!d) {
    el.innerHTML = `<div class="wrap nf"><div class="big">?</div><h1 style="font-size:24px">没有找到这个疾病</h1><p>链接可能有误。</p><a class="btn primary" href="#/diseases">返回疾病库</a></div>`;
    return;
  }
  const fig = dxFigure(d);
  const sp0 = fig.sp;
  const idx = DISEASES.indexOf(d);
  const prev = DISEASES[(idx - 1 + DISEASES.length) % DISEASES.length], next = DISEASES[(idx + 1) % DISEASES.length];
  let n = 0;
  const sec = (title, body, extra = '') => `<section class="d-sec ${extra}" data-reveal><h2><span class="n">${String(++n).padStart(2, '0')}</span>${title}</h2>${body}</section>`;
  const figSt = STRUCTURES[fig.s];
  el.innerHTML = `<div class="wrap">
    <div class="crumbs"><a class="u" href="#/diseases">疾病库</a> / ${esc(SYSTEM_BY_ID[d.sys]?.name || '')}</div>
    <div class="detail">
      <article>
        <h1 data-reveal>${esc(d.name)}</h1>
        <div class="sub" data-reveal style="--i:1">${esc(d.en)}</div>
        <div class="badges" data-reveal style="--i:2">${d.species.map(spBadge).join('')}${sysChip(d.sys)}${urgencyBadge(d.urgency)}${reviewBadge()}</div>
        <p class="lead" data-reveal style="--i:3">${esc(d.summary)}</p>
        ${d.urgency === 'emergency' ? `<div class="callout danger" style="margin-top:14px">${icon('alert')}<span><b>急症：</b>需要立即就诊和处理，不建议“观察一下再说”。</span></div>` : ''}
        ${sec('易感因素', `<p>${esc(d.risk)}</p>`)}
        ${sec('临床症状', list(d.signs))}
        ${sec('诊断', list(d.dx))}
        ${sec('治疗原则', list(d.tx) + `<p class="note" style="margin-top:8px">本站不提供药物剂量，请查阅最新版处方集（如 Plumb's）、药品说明书和医院规范。</p>`)}
        ${sec('预后', `<p>${esc(d.prognosis)}</p>`)}
        ${d.diff ? sec('犬猫差异', `<p>${esc(d.diff)}</p>`) : ''}
        ${sec(`${icon('clip')}实习要点`, list(d.tips), 'tips')}
        ${sec('资料来源', sourceList(d.sources))}
        <nav class="two-col" style="margin-top:40px" aria-label="上一个 / 下一个疾病">
          <a class="card lift" style="padding:14px 16px" href="${diseaseHref(prev.id)}"><span class="note">← 上一个</span><div style="font-weight:650">${esc(prev.name)}</div></a>
          <a class="card lift" style="padding:14px 16px;text-align:right" href="${diseaseHref(next.id)}"><span class="note">下一个 →</span><div style="font-weight:650">${esc(next.name)}</div></a>
        </nav>
      </article>
      <aside class="aside">
        <figure class="card fig-card" data-reveal>
          <a class="img" href="${anatomyHref(fig.s, sp0)}" aria-label="在 3D 中查看${esc(figSt?.name || '')}"><img class="img-fade" src="${dxSrc(d.id)}" alt="${esc(d.name)}受累结构示意" width="800" height="500"></a>
          <figcaption class="plate-cap"><span class="no">图</span><span>${esc(figSt?.name || '')}（${sp0 === 'dog' ? '犬' : '猫'}）</span><span class="latin">${esc(figSt?.latin || '')}</span></figcaption>
        </figure>
        <div class="card" data-reveal style="--i:1"><h3>在 3D 模型中查看</h3><div class="struct-links">
          ${d.structures.filter((id) => STRUCTURES[id]).map((id) => `<a href="${anatomyHref(id, STRUCTURES[id].only || sp0)}"><span class="dot" style="background:${SYSTEM_BY_ID[STRUCTURES[id].sys]?.color}"></span>${esc(STRUCTURES[id].name)}${icon('arrow')}</a>`).join('')}
        </div></div>
        ${d.epi?.length ? `<div class="card" data-reveal style="--i:2"><h3>初级诊疗患病率 · VetCompass</h3>
          ${d.epi.map((e) => `<div class="stat-tile"><span class="lbl">${e.sp === 'dog' ? '英国犬' : '英国猫'} · ${e.label ? esc(e.label) + ' · ' : ''}第 ${e.rank} 位</span><span class="val">${fmtPct(e.pct, e.sp)}%<small>${e.sp === 'dog' ? DOG_META.year : CAT_META.year} 年 · n=${(e.sp === 'dog' ? DOG_META.n : CAT_META.n).toLocaleString()}</small></span></div>`).join('')}
          <p class="note" style="margin-top:8px"><a class="u" href="#/data">查看完整数据 →</a></p></div>` : ''}
        <div class="card" data-reveal style="--i:3"><h3>审核状态</h3><p class="note">本条目依据所列来源整理改写，尚待执业兽医逐条审核。如与最新指南不一致，以最新指南为准。</p></div>
      </aside>
    </div>
  </div>${footer()}`;
}
