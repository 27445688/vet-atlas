import { icon, esc, anatomyHref, diseaseHref, sourceList, richText } from '../util.js';
import { api } from '../kb.js';
import { footer } from './footer.js';

export const title = () => '临床速查';
let spy = null;

export const load = () => api.reference();

// Filled from content/reference/*.yaml on render.
let B = {}, VITALS, VITAL_TABLE, VACCINES, BCS, MCS, DEHYDRATION, PAIN, TOXINS, VENIPUNCTURE, INJECTION_SITES, RED_FLAGS, CPR, IRIS;
const head = (id, roman) => {
  const b = B[id], note = b.note ?? b.data?.note;
  return `<div class="sec-head" data-reveal><div><span class="k">§ ${roman}</span><h2>${esc(b.name)}</h2><span class="latin">${esc(b.latin)}</span></div></div>${note ? `<p class="note">${richText(note, b.sources, undefined, `ref-${id}`)}</p>` : ''}`;
};
const foot = (id) => (B[id].footnote ? `<p class="note" style="margin-top:8px">${richText(B[id].footnote, B[id].sources, undefined, `ref-${id}`)}</p>` : '');
const srcs = (id) => (B[id].sources.length ? `<div style="margin-top:12px">${sourceList(B[id].sources, `ref-${id}`)}</div>` : '');

function vacc(sp) {
  const v = VACCINES[sp];
  return `<div class="card"><h3><span class="badge ${sp}">${sp === 'dog' ? '犬' : '猫'}</span>${sp === 'dog' ? '宠物犬' : '宠物猫'}（非收容所）</h3>
    <p><b>核心疫苗：</b>${esc(v.core)}</p>
    <ul style="margin-top:6px">${v.conditionalCore.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    <div class="timeline">${v.schedule.map((s) => `<div class="tl"><b>${esc(s.label)}</b><span>${esc(s.text)}</span></div>`).join('')}</div>
    <p style="font-size:13.5px"><b>非核心疫苗：</b>${esc(v.nonCore)}</p>
    <p style="font-size:13.5px;margin-top:6px"><b>不推荐：</b>${esc(v.notRecommended)}</p>
  </div>`;
}

export function render(el, r, data) {
  B = Object.fromEntries(data.blocks.map((b) => [b.id, b]));
  ({ vitals: VITALS, table: VITAL_TABLE } = B.vitals.data);
  VACCINES = B.vaccines.data;
  ({ bcs: BCS, mcs: MCS } = B.bcs.data);
  PAIN = B.pain.data.scales; DEHYDRATION = B.dehydration.data.levels; TOXINS = B.toxins.data.toxins;
  ({ venipuncture: VENIPUNCTURE, injection: INJECTION_SITES } = B.access.data);
  RED_FLAGS = B.flags.data.flags; CPR = B.cpr.data.steps; IRIS = B.iris.data;
  const TOC = data.blocks.map((b) => [b.id, esc(b.short ?? b.name)]);
  el.innerHTML = `<div class="wrap">
    <div class="page-head"><div class="eyebrow" data-reveal>临床速查</div><h1 data-reveal style="--i:1">实习常用参考</h1><span class="latin" data-reveal style="--i:2">Vademecum clinicum</span>
      <p data-reveal style="--i:3">汇总接诊、住院和急诊中最常查的参考值与评分方法。参考区间因实验室、仪器和个体而异；<b>药物剂量请使用医院的剂量卡和最新版处方集。</b></p></div>
    <div class="ref-layout">
      <nav class="toc" aria-label="本页目录">${TOC.map(([a, n]) => `<a href="#/reference?to=${a}" data-to="${a}">${n}</a>`).join('')}</nav>
      <div>
        <section class="ref-sec" id="vitals">${head('vitals', 'I')}
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>项目</th><th>犬</th><th>猫</th><th>说明</th></tr></thead><tbody>
            ${VITALS.map((v) => `<tr><td>${esc(v.name)}</td><td class="num">${esc(v.dog.join('–'))} ${esc(v.unit)}</td><td class="num">${esc(v.cat.join('–'))} ${esc(v.unit)}</td><td class="muted">${esc(v.note || '')}</td></tr>`).join('')}
            ${VITAL_TABLE.map((row) => `<tr><td>${esc(row[0])}</td><td>${esc(row[1])}</td><td>${esc(row[2])}</td><td class="muted">${esc(row[3])}</td></tr>`).join('')}
          </tbody></table></div>${srcs('vitals')}</section>

        <section class="ref-sec" id="vaccines">${head('vaccines', 'II')}
          <div class="vacc">${vacc('dog')}${vacc('cat')}</div>
          <div class="card" style="padding:16px 18px;margin-top:14px"><b style="font-size:14px">要点</b><ul style="margin-top:6px;font-size:14px">${VACCINES.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>${srcs('vaccines')}</section>

        <section class="ref-sec" id="bcs">${head('bcs', 'III')}
          <div class="bcs-bar"><span style="background:var(--dog)"></span><span style="background:var(--accent)"></span><span style="background:var(--cat)"></span></div>
          <div class="bcs">${BCS.map(([n, tag, d]) => `<div class="b ${n <= 3 ? 'thin' : n <= 5 ? 'ideal' : 'heavy'}"><b>${esc(n)}</b><span class="tag">${esc(tag)}</span><span>${esc(d)}</span></div>`).join('')}</div>
          <h3 style="font-size:15px;margin:20px 0 8px">肌肉状况评分（MCS）</h3>
          <div class="tbl-wrap"><table class="tbl"><tbody>${MCS.map((m) => `<tr><td style="width:110px"><b>${esc(m[0])}</b></td><td>${esc(m[1])}</td></tr>`).join('')}</tbody></table></div>
          ${foot('bcs')}${srcs('bcs')}</section>

        <section class="ref-sec" id="pain">${head('pain', 'IV')}
          <div class="pain">${PAIN.map((p) => `<div class="card"><h3>${esc(p.name)} <span class="badge ${p.species === '犬' ? 'dog' : 'cat'}">${esc(p.species)}</span></h3><p style="font-size:14px">${esc(p.text)}</p><p class="th">${esc(p.threshold)}</p></div>`).join('')}</div>${srcs('pain')}</section>

        <section class="ref-sec" id="dehydration">${head('dehydration', 'V')}
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th style="width:90px">脱水程度</th><th>体检表现</th></tr></thead><tbody>${DEHYDRATION.map((d) => `<tr><td class="num"><b>${esc(d[0])}</b></td><td>${esc(d[1])}</td></tr>`).join('')}</tbody></table></div>
          ${foot('dehydration')}${srcs('dehydration')}</section>

        <section class="ref-sec" id="toxins">${head('toxins', 'VI')}
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>物质</th><th>主要物种</th><th>主要受累</th><th>典型表现</th><th>要点</th></tr></thead><tbody>
            ${TOXINS.map((t) => `<tr><td><b>${esc(t.name)}</b></td><td>${esc(t.sp)}</td><td>${esc(t.organ)}</td><td>${esc(t.signs)}</td><td class="muted">${esc(t.note)}</td></tr>`).join('')}
          </tbody></table></div>${srcs('toxins')}</section>

        <section class="ref-sec" id="access">${head('access', 'VII')}
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>部位</th><th>犬</th><th>猫</th><th></th></tr></thead><tbody>
            ${VENIPUNCTURE.map((v) => `<tr><td><b>${esc(v.site)}</b></td><td>${esc(v.dog)}</td><td>${esc(v.cat)}</td><td><a href="${anatomyHref(v.id, v.site.includes('内侧') ? 'cat' : 'dog')}">3D ${icon('arrow')}</a></td></tr>`).join('')}
          </tbody></table></div>
          <div class="tbl-wrap" style="margin-top:12px"><table class="tbl"><thead><tr><th>操作</th><th>部位与注意事项</th><th></th></tr></thead><tbody>
            ${INJECTION_SITES.map((s) => `<tr><td><b>${esc(s[0])}</b></td><td>${esc(s[1])}</td><td><a href="${anatomyHref(s[2])}">3D ${icon('arrow')}</a></td></tr>`).join('')}
          </tbody></table></div>${srcs('access')}</section>

        <section class="ref-sec" id="flags">${head('flags', 'VIII')}
          <div class="flags">${RED_FLAGS.map((f) => `<a class="flag" href="${f.id ? diseaseHref(f.id) : '#/reference?to=toxins'}"><b>${esc(f.title)}</b><span>${esc(f.text)}</span></a>`).join('')}</div>${srcs('flags')}</section>

        <section class="ref-sec" id="cpr">${head('cpr', 'IX')}
          <div class="card" style="padding:16px 20px"><ol style="padding-left:1.2em;font-size:14.5px">${CPR.map((c) => `<li>${esc(c)}</li>`).join('')}</ol></div>${srcs('cpr')}</section>

        <section class="ref-sec" id="iris">${head('iris', 'X')}
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>分期</th><th>犬 · 血肌酐</th><th>猫 · 血肌酐</th></tr></thead><tbody>${IRIS.creatinine.map((r) => `<tr><td><b>${esc(r[0])}</b></td><td class="num">${esc(r[1])}</td><td class="num">${esc(r[2])}</td></tr>`).join('')}</tbody></table></div>
          <div class="tbl-wrap" style="margin-top:10px"><table class="tbl"><thead><tr><th>分期</th><th>犬 · SDMA</th><th>猫 · SDMA</th></tr></thead><tbody>${IRIS.sdma.map((r) => `<tr><td><b>${esc(r[0])}</b></td><td class="num">${esc(r[1])}</td><td class="num">${esc(r[2])}</td></tr>`).join('')}</tbody></table></div>${srcs('iris')}</section>
      </div>
    </div>
  </div>${footer()}`;
  // Links to another section of this page (the 误食毒物 flag): scroll, even if the address already says ?to=.
  el.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#/reference?to="]');
    if (!a || a.closest('.toc') || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    history.replaceState(history.state, '', a.getAttribute('href'));
    document.getElementById(new URLSearchParams(a.getAttribute('href').split('?')[1]).get('to'))?.scrollIntoView({ behavior: 'smooth' });
  });
  el.querySelector('.toc').addEventListener('click', (e) => {
    const a = e.target.closest('[data-to]'); if (!a) return;
    e.preventDefault();
    history.replaceState(history.state, '', `#/reference?to=${a.dataset.to}`);
    document.getElementById(a.dataset.to)?.scrollIntoView({ behavior: 'smooth' });
  });
  const to = r.params.get('to');
  if (to) requestAnimationFrame(() => document.getElementById(to)?.scrollIntoView()); // any ?to= text is safe here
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
