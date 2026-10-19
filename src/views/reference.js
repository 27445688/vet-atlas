import { icon, esc, anatomyHref, diseaseHref, sourceList } from '../util.js';
import { VITALS, VITAL_TABLE, VACCINES, BCS, MCS, DEHYDRATION, PAIN, TOXINS, VENIPUNCTURE, INJECTION_SITES, RED_FLAGS, CPR, IRIS } from '../data/reference.js';
import { footer } from './footer.js';

export const title = () => '临床速查';
let spy = null;

const TOC = [['vitals', '生命体征'], ['vaccines', '疫苗程序'], ['bcs', '体况与肌肉评分'], ['pain', '疼痛评估'], ['dehydration', '脱水评估'], ['toxins', '常见中毒'], ['access', '采血与注射部位'], ['flags', '急诊红旗征'], ['cpr', '心肺复苏要点'], ['iris', 'IRIS 肾病分期']];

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

export function render(el, r) {
  el.innerHTML = `<div class="wrap">
    <div class="page-head"><div class="eyebrow" data-reveal>临床速查</div><h1 data-reveal style="--i:1">实习常用参考</h1><span class="latin" data-reveal style="--i:2">Vademecum clinicum</span>
      <p data-reveal style="--i:3">汇总接诊、住院和急诊中最常查的参考值与评分方法。参考区间因实验室、仪器和个体而异；<b>药物剂量请使用医院的剂量卡和最新版处方集。</b></p></div>
    <div class="ref-layout">
      <nav class="toc" aria-label="本页目录">${TOC.map(([a, n]) => `<a href="#/reference?to=${a}" data-to="${a}">${n}</a>`).join('')}</nav>
      <div>
        <section class="ref-sec" id="vitals"><div class="sec-head" data-reveal><div><span class="k">§ I</span><h2>生命体征与常用参考值</h2><span class="latin">Signa vitalia</span></div></div><p class="note">来源：MSD Veterinary Manual；血压分级：ACVIM 2018 高血压共识；IRIS。</p>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>项目</th><th>犬</th><th>猫</th><th>说明</th></tr></thead><tbody>
            ${VITALS.map((v) => `<tr><td>${v.name}</td><td class="num">${v.dog.join('–')} ${v.unit}</td><td class="num">${v.cat.join('–')} ${v.unit}</td><td class="muted">${esc(v.note || '')}</td></tr>`).join('')}
            ${VITAL_TABLE.map((row) => `<tr><td>${esc(row[0])}</td><td>${esc(row[1])}</td><td>${esc(row[2])}</td><td class="muted">${esc(row[3])}</td></tr>`).join('')}
          </tbody></table></div></section>

        <section class="ref-sec" id="vaccines"><div class="sec-head" data-reveal><div><span class="k">§ II</span><h2>疫苗程序（WSAVA 2024）</h2><span class="latin">Vaccinatio</span></div></div><p class="note">已逐条对照 WSAVA 2024 指南官方中文版核对。具体产品请遵循说明书和当地法规（如狂犬病强制免疫）。</p>
          <div class="vacc">${vacc('dog')}${vacc('cat')}</div>
          <div class="card" style="padding:16px 18px;margin-top:14px"><b style="font-size:14px">要点</b><ul style="margin-top:6px;font-size:14px">${VACCINES.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>
          <div style="margin-top:12px">${sourceList(['wsava_vacc'])}</div></section>

        <section class="ref-sec" id="bcs"><div class="sec-head" data-reveal><div><span class="k">§ III</span><h2>体况评分（9 分制）</h2><span class="latin">Habitus corporis</span></div></div><p class="note">WSAVA 全球营养委员会推荐；以 4–5 分为理想，每高于 5 分 1 分约对应超重 10%。</p>
          <div class="bcs-bar"><span style="background:var(--dog)"></span><span style="background:var(--accent)"></span><span style="background:var(--cat)"></span></div>
          <div class="bcs">${BCS.map(([n, tag, d]) => `<div class="b ${n <= 3 ? 'thin' : n <= 5 ? 'ideal' : 'heavy'}"><b>${n}</b><span class="tag">${tag}</span><span>${esc(d)}</span></div>`).join('')}</div>
          <h3 style="font-size:15px;margin:20px 0 8px">肌肉状况评分（MCS）</h3>
          <div class="tbl-wrap"><table class="tbl"><tbody>${MCS.map((m) => `<tr><td style="width:110px"><b>${m[0]}</b></td><td>${esc(m[1])}</td></tr>`).join('')}</tbody></table></div>
          <p class="note" style="margin-top:8px">体况评分与肌肉评分要分开评估：肥胖动物也可能同时有肌肉流失（如慢性病、老年）。触诊部位见 3D 模型：<a href="${anatomyHref('masticatory', 'cat')}">颞肌</a>、<a href="${anatomyHref('epaxial')}">轴上肌</a>。</p>
          <div style="margin-top:12px">${sourceList(['wsava_nutrition', 'laflamme'])}</div></section>

        <section class="ref-sec" id="pain"><div class="sec-head" data-reveal><div><span class="k">§ IV</span><h2>疼痛评估</h2><span class="latin">Dolor</span></div></div><p class="note">WSAVA 2022 疼痛指南推荐使用经过验证的量表，并在给予镇痛后复评。</p>
          <div class="pain">${PAIN.map((p) => `<div class="card"><h3>${esc(p.name)} <span class="badge ${p.species === '犬' ? 'dog' : 'cat'}">${p.species}</span></h3><p style="font-size:14px">${esc(p.text)}</p><p class="th">${esc(p.threshold)}</p></div>`).join('')}</div>
          <div style="margin-top:12px">${sourceList(['wsava_pain', 'cmps', 'fgs'])}</div></section>

        <section class="ref-sec" id="dehydration"><div class="sec-head" data-reveal><div><span class="k">§ V</span><h2>脱水程度估计</h2><span class="latin">Dehydratio</span></div></div><p class="note">体检估计不够精确，要结合体重变化、红细胞压积/总蛋白和尿比重综合判断。</p>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th style="width:90px">脱水程度</th><th>体检表现</th></tr></thead><tbody>${DEHYDRATION.map((d) => `<tr><td class="num"><b>${d[0]}</b></td><td>${esc(d[1])}</td></tr>`).join('')}</tbody></table></div>
          <p class="note" style="margin-top:8px">补液量估算：体重（kg）× 脱水百分比 = 需补充的缺失量（升）；再加上维持量和持续丢失量。</p>
          <div style="margin-top:12px">${sourceList(['dibartola'])}</div></section>

        <section class="ref-sec" id="toxins"><div class="sec-head" data-reveal><div><span class="k">§ VI</span><h2>常见中毒物质</h2><span class="latin">Toxica</span></div></div><p class="note">怀疑中毒时尽快就诊并带上包装。是否催吐由兽医判断：腐蚀性物质、已出现神经症状或意识不清时禁止催吐；猫的催吐药物与犬不同。</p>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>物质</th><th>主要物种</th><th>主要受累</th><th>典型表现</th><th>要点</th></tr></thead><tbody>
            ${TOXINS.map((t) => `<tr><td><b>${esc(t.name)}</b></td><td>${esc(t.sp)}</td><td>${esc(t.organ)}</td><td>${esc(t.signs)}</td><td class="muted">${esc(t.note)}</td></tr>`).join('')}
          </tbody></table></div>
          <div style="margin-top:12px">${sourceList(['aspca', 'msd'])}</div></section>

        <section class="ref-sec" id="access"><div class="sec-head" data-reveal><div><span class="k">§ VII</span><h2>采血、给药与穿刺部位</h2><span class="latin">Accessus vasorum</span></div></div><p class="note">点击可在 3D 模型中定位对应结构。</p>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>部位</th><th>犬</th><th>猫</th><th></th></tr></thead><tbody>
            ${VENIPUNCTURE.map((v) => `<tr><td><b>${esc(v.site)}</b></td><td>${esc(v.dog)}</td><td>${esc(v.cat)}</td><td><a href="${anatomyHref(v.id, v.site.includes('内侧') ? 'cat' : 'dog')}">3D ${icon('arrow')}</a></td></tr>`).join('')}
          </tbody></table></div>
          <div class="tbl-wrap" style="margin-top:12px"><table class="tbl"><thead><tr><th>操作</th><th>部位与注意事项</th><th></th></tr></thead><tbody>
            ${INJECTION_SITES.map((s) => `<tr><td><b>${esc(s[0])}</b></td><td>${esc(s[1])}</td><td><a href="${anatomyHref(s[2])}">3D ${icon('arrow')}</a></td></tr>`).join('')}
          </tbody></table></div></section>

        <section class="ref-sec" id="flags"><div class="sec-head" data-reveal><div><span class="k">§ VIII</span><h2>急诊红旗征</h2><span class="latin">Signa periculi</span></div></div><p class="note">电话咨询或分诊时遇到以下情况，应建议立即就诊。</p>
          <div class="flags">${RED_FLAGS.map((f) => `<a class="flag" href="${f.id ? diseaseHref(f.id) : '#/reference?to=toxins'}"><b>${esc(f.title)}</b><span>${esc(f.text)}</span></a>`).join('')}</div></section>

        <section class="ref-sec" id="cpr"><div class="sec-head" data-reveal><div><span class="k">§ IX</span><h2>心肺复苏（CPR）要点</h2><span class="latin">Resuscitatio</span></div></div><p class="note">依据 RECOVER 指南整理的基本生命支持要点；药物和除颤请使用医院的 CPR 剂量卡。</p>
          <div class="card" style="padding:16px 20px"><ol style="padding-left:1.2em;font-size:14.5px">${CPR.map((c) => `<li>${esc(c)}</li>`).join('')}</ol></div>
          <div style="margin-top:12px">${sourceList(['recover'])}</div></section>

        <section class="ref-sec" id="iris"><div class="sec-head" data-reveal><div><span class="k">§ X</span><h2>IRIS 慢性肾病分期</h2><span class="latin">Morbus renalis chronicus</span></div></div><p class="note">${esc(IRIS.note)}</p>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>分期</th><th>犬 · 血肌酐</th><th>猫 · 血肌酐</th></tr></thead><tbody>${IRIS.creatinine.map((r) => `<tr><td><b>${r[0]}</b></td><td class="num">${r[1]}</td><td class="num">${r[2]}</td></tr>`).join('')}</tbody></table></div>
          <div class="tbl-wrap" style="margin-top:10px"><table class="tbl"><thead><tr><th>分期</th><th>犬 · SDMA</th><th>猫 · SDMA</th></tr></thead><tbody>${IRIS.sdma.map((r) => `<tr><td><b>${r[0]}</b></td><td class="num">${r[1]}</td><td class="num">${r[2]}</td></tr>`).join('')}</tbody></table></div>
          <div style="margin-top:12px">${sourceList(['iris'])}</div></section>
      </div>
    </div>
  </div>${footer()}`;
  el.querySelector('.toc').addEventListener('click', (e) => {
    const a = e.target.closest('[data-to]'); if (!a) return;
    e.preventDefault();
    history.replaceState(null, '', `#/reference?to=${a.dataset.to}`);
    el.querySelector('#' + a.dataset.to)?.scrollIntoView({ behavior: 'smooth' });
  });
  const to = r.params.get('to');
  if (to) requestAnimationFrame(() => el.querySelector('#' + to)?.scrollIntoView());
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
