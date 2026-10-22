import { icon, esc, anatomyHref, referenceHref, sourceList, richText, redFlagCard, blockMeta, ROMAN } from '../util.js';
import { api } from '../kb.js';
import { SPECIES_LABEL } from '../kb/labels.js';
import { replaceURL } from '../nav.js';
import { footer } from './footer.js';

let spy = null;

export const load = () => api.reference();

const table = (head, rows) => `<div class="tbl-wrap"><table class="tbl">${head ? `<thead><tr>${head}</tr></thead>` : ''}<tbody>${rows}</tbody></table></div>`;

function vacc(v, sp) {
  return `<div class="card"><h3><span class="badge ${sp}">${SPECIES_LABEL[sp]}</span>宠物${SPECIES_LABEL[sp]}（非收容所）</h3>
    <p><b>核心疫苗：</b>${esc(v.core)}</p>
    <ul style="margin-top:6px">${v.conditionalCore.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    <div class="timeline">${v.schedule.map((s) => `<div class="tl"><b>${esc(s.label)}</b><span>${esc(s.text)}</span></div>`).join('')}</div>
    <p style="font-size:13.5px"><b>非核心疫苗：</b>${esc(v.nonCore)}</p>
    <p style="font-size:13.5px;margin-top:6px"><b>不推荐：</b>${esc(v.notRecommended)}</p>
  </div>`;
}

// How each block's data is drawn, keyed by block id. The keys are exactly the blocks of
// src/kb/reference-blocks.js (the content check requires those, a test checks these).
export const SECTIONS = {
  vitals: ({ vitals, table: rows }) => table('<th>项目</th><th>犬</th><th>猫</th><th>说明</th>',
    vitals.map((v) => `<tr><td>${esc(v.name)}</td><td class="num">${esc(v.dog.join('–'))} ${esc(v.unit)}</td><td class="num">${esc(v.cat.join('–'))} ${esc(v.unit)}</td><td class="muted">${esc(v.note || '')}</td></tr>`).join('')
    + rows.map((row) => `<tr><td>${esc(row[0])}</td><td>${esc(row[1])}</td><td>${esc(row[2])}</td><td class="muted">${esc(row[3])}</td></tr>`).join('')),
  vaccines: (d) => `<div class="vacc">${vacc(d.dog, 'dog')}${vacc(d.cat, 'cat')}</div>
    <div class="card" style="padding:16px 18px;margin-top:14px"><b style="font-size:14px">要点</b><ul style="margin-top:6px;font-size:14px">${d.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>`,
  bcs: ({ bcs, mcs }) => `<div class="bcs-bar"><span style="background:var(--dog)"></span><span style="background:var(--accent)"></span><span style="background:var(--cat)"></span></div>
    <div class="bcs">${bcs.map(([n, tag, d]) => `<div class="b ${n <= 3 ? 'thin' : n <= 5 ? 'ideal' : 'heavy'}"><b>${esc(n)}</b><span class="tag">${esc(tag)}</span><span>${esc(d)}</span></div>`).join('')}</div>
    <h3 style="font-size:15px;margin:20px 0 8px">肌肉状况评分（MCS）</h3>
    ${table('', mcs.map((m) => `<tr><td style="width:110px"><b>${esc(m[0])}</b></td><td>${esc(m[1])}</td></tr>`).join(''))}`,
  pain: ({ scales }) => `<div class="pain">${scales.map((p) => `<div class="card"><h3>${esc(p.name)} <span class="badge ${p.species === '犬' ? 'dog' : 'cat'}">${esc(p.species)}</span></h3><p style="font-size:14px">${esc(p.text)}</p><p class="th">${esc(p.threshold)}</p></div>`).join('')}</div>`,
  dehydration: ({ levels }) => table('<th style="width:90px">脱水程度</th><th>体检表现</th>', levels.map((d) => `<tr><td class="num"><b>${esc(d[0])}</b></td><td>${esc(d[1])}</td></tr>`).join('')),
  toxins: ({ toxins }) => table('<th>物质</th><th>主要物种</th><th>主要受累</th><th>典型表现</th><th>要点</th>',
    toxins.map((t) => `<tr><td><b>${esc(t.name)}</b></td><td>${esc(t.sp)}</td><td>${esc(t.organ)}</td><td>${esc(t.signs)}</td><td class="muted">${esc(t.note)}</td></tr>`).join('')),
  access: ({ venipuncture, injection }) => table('<th>部位</th><th>犬</th><th>猫</th><th></th>',
    venipuncture.map((v) => `<tr><td><b>${esc(v.site)}</b></td><td>${esc(v.dog)}</td><td>${esc(v.cat)}</td><td><a href="${anatomyHref(v.id, v.site.includes('内侧') ? 'cat' : 'dog')}">3D ${icon('arrow')}</a></td></tr>`).join(''))
    + `<div style="margin-top:12px">${table('<th>操作</th><th>部位与注意事项</th><th></th>', injection.map((s) => `<tr><td><b>${esc(s[0])}</b></td><td>${esc(s[1])}</td><td><a href="${anatomyHref(s[2])}">3D ${icon('arrow')}</a></td></tr>`).join(''))}</div>`,
  flags: ({ flags }) => `<div class="flags">${flags.map((f) => redFlagCard(f)).join('')}</div>`,
  cpr: ({ steps }) => `<div class="card" style="padding:16px 20px"><ol style="padding-left:1.2em;font-size:14.5px">${steps.map((c) => `<li>${esc(c)}</li>`).join('')}</ol></div>`,
  iris: ({ creatinine, sdma }) => table('<th>分期</th><th>犬 · 血肌酐</th><th>猫 · 血肌酐</th>', creatinine.map((r) => `<tr><td><b>${esc(r[0])}</b></td><td class="num">${esc(r[1])}</td><td class="num">${esc(r[2])}</td></tr>`).join(''))
    + `<div style="margin-top:10px">${table('<th>分期</th><th>犬 · SDMA</th><th>猫 · SDMA</th>', sdma.map((r) => `<tr><td><b>${esc(r[0])}</b></td><td class="num">${esc(r[1])}</td><td class="num">${esc(r[2])}</td></tr>`).join(''))}</div>`,
};

// One block: heading with review status, its note, the data, its footnote and its sources. Sections
// follow the blocks' `order`, as the table of contents does.
function section(b, i) {
  const ns = `ref-${b.id}`, note = b.note ?? b.data?.note;
  return `<section class="ref-sec" id="${esc(b.id)}">
    <div class="sec-head" data-reveal><div><span class="k">§ ${ROMAN[i] ?? i + 1}</span><h2>${esc(b.name)}</h2><span class="latin">${esc(b.latin)}</span>${blockMeta(b)}</div></div>
    ${note ? `<p class="note">${richText(note, b.sources, undefined, ns)}</p>` : ''}
    ${SECTIONS[b.id](b.data)}
    ${b.footnote ? `<p class="note" style="margin-top:8px">${richText(b.footnote, b.sources, undefined, ns)}</p>` : ''}
    ${b.sources.length ? `<div style="margin-top:12px">${sourceList(b.sources, ns)}</div>` : ''}</section>`;
}

export function render(el, r, data) {
  const blocks = data.blocks.filter((b) => SECTIONS[b.id]);
  el.innerHTML = `<div class="wrap">
    <div class="page-head"><div class="eyebrow" data-reveal>临床速查</div><h1 data-reveal style="--i:1">实习常用参考</h1><span class="latin" data-reveal style="--i:2">Vademecum clinicum</span>
      <p data-reveal style="--i:3">汇总接诊、住院和急诊中最常查的参考值与评分方法。参考区间因实验室、仪器和个体而异；<b>药物剂量请使用医院的剂量卡和最新版处方集。</b></p></div>
    <div class="ref-layout">
      <nav class="toc" aria-label="本页目录">${blocks.map((b) => `<a href="${referenceHref(b.id)}" data-to="${esc(b.id)}">${esc(b.short ?? b.name)}</a>`).join('')}</nav>
      <div>${blocks.map(section).join('\n')}</div>
    </div>
  </div>${footer()}`;
  // Links to a section of this page (the table of contents, the 误食毒物 flag): scroll, even if the
  // address already says ?to=. Citations are handled by the router (main.js).
  el.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="/reference?to="]');
    if (!a || a.closest('sup.cite') || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    const to = new URLSearchParams(a.getAttribute('href').split('?')[1]).get('to');
    replaceURL(referenceHref(to));
    document.getElementById(to)?.scrollIntoView({ behavior: 'smooth' });
  });
  // ?to= on arrival is handled by the router (and skipped on back/forward, which restores the scroll).
  // highlight the section currently in view
  const links = [...el.querySelectorAll('.toc a')];
  spy?.disconnect();
  spy = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) links.forEach((a) => a.classList.toggle('on', a.dataset.to === e.target.id));
  }, { rootMargin: '-30% 0px -60% 0px' });
  el.querySelectorAll('.ref-sec').forEach((sec) => spy.observe(sec));
}

export function destroy() { spy?.disconnect(); spy = null; }

export function update(r) {
  const to = r.params.get('to');
  if (to) document.getElementById(to)?.scrollIntoView({ behavior: 'smooth' });
}
