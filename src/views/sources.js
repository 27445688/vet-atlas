import { icon, esc } from '../util.js';
import { SOURCES, TIERS } from '../data/sources.js';
import { STRUCTURES } from '../data/structures.js';
import { DISEASES } from '../data/diseases.js';
import { footer } from './footer.js';

export const title = () => '来源与方法';

export function render(el) {
  const uses = {};
  for (const s of Object.values(STRUCTURES)) for (const id of s.sources) uses[id] = (uses[id] || 0) + 1;
  for (const d of DISEASES) for (const id of d.sources) uses[id] = (uses[id] || 0) + 1;
  const tier = (t) => {
    const items = Object.entries(SOURCES).filter(([, s]) => s.tier === t);
    if (!items.length) return '';
    return `<div class="tier" data-reveal><div class="sec-head"><div><span class="k">${t} 级</span><h2>${TIERS[t].name.replace(/^. 级 · /, '')}</h2></div><span class="note">${items.length} 项</span></div><p class="lead">${TIERS[t].desc}</p>
      ${items.map(([id, s]) => `<div class="src-item"><div><div class="t">${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)} ${icon('ext')}</a>` : esc(s.title)}</div>
        <div class="w">${esc(s.who)}${s.journal ? ' · ' + esc(s.journal) : ''} · ${s.year}${s.doi ? ` · doi:${esc(s.doi)}` : ''}</div>${s.note ? `<div class="w muted">${esc(s.note)}</div>` : ''}</div>
        <div class="c">${s.verified ? '<span class="badge ok">已核对原文</span><br>' : ''}被引用 ${uses[id] || 0} 次</div></div>`).join('')}</div>`;
  };
  el.innerHTML = `<div class="wrap">
    <div class="page-head"><div class="eyebrow" data-reveal>来源与方法</div><h1 data-reveal style="--i:1">知识从哪里来，怎么保证准确</h1><span class="latin" data-reveal style="--i:2">Fontes et methodus</span>
      <p data-reveal style="--i:3">医疗类内容最重要的是可追溯。本站每一条解剖和疾病知识都标注了来源；能核对到原文的数字（流行病学数据、疫苗程序）已逐条核对。</p></div>
    <div class="method">
      <div class="card" data-reveal style="--i:0"><div class="n">01</div><h3>划定范围</h3><p>以 3D 模型中的 ${Object.keys(STRUCTURES).length} 个结构为骨架，疾病按初级诊疗的常见程度和急症优先级选取 ${DISEASES.length} 种。</p></div>
      <div class="card" data-reveal style="--i:1"><div class="n">02</div><h3>只用权威来源</h3><p>术语采用 NAV 兽医解剖学名词；诊疗依据 WSAVA、ACVIM、IRIS、AAHA/AAFP 等指南共识与经典教科书。</p></div>
      <div class="card" data-reveal style="--i:2"><div class="n">03</div><h3>改写并标注出处</h3><p>教科书内容只做改写和要点归纳，不搬运原文；每条知识列出来源，关键数字核对原文。</p></div>
      <div class="card" data-reveal style="--i:3"><div class="n">04</div><h3>兽医审核</h3><p>所有条目当前标注为<b>“待兽医审核”</b>。下一步由执业兽医逐条审核后，改为“已审核”并记录审核人与日期。</p></div>
    </div>
    <div class="callout" style="margin-bottom:16px" data-reveal>${icon('image')}<span><b>图像：</b>全站图像均由本站 3D 模型按统一机位与光照渲染（系统图版为左侧观，疾病配图为斜视并突出受累结构），不使用来源不明的图片。设计规则见项目中的 DESIGN.md。</span></div>
    <div class="callout" style="margin-bottom:26px" data-reveal>${icon('alert')}<span><b>使用边界：</b>本站用于学习和科普，不能替代执业兽医的诊断与治疗；不提供药物剂量。3D 模型是按解剖学资料程序化生成的示意模型：结构的相对位置、走行和数量经过核对，形状做了简化。后续可替换为基于 CT/MRI 分割重建的真实模型，知识条目按结构编号对接，无需改动。</span></div>
    ${['A', 'B', 'C', 'D'].map(tier).join('')}
  </div>${footer()}`;
}
