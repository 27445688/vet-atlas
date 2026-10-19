import { icon, esc, sourceList, fmtPct, diseaseHref } from '../util.js';
import { api } from '../kb.js';
import { mountChart, tooltipBase } from '../charts.js';
import { footer } from './footer.js';
import { enhance } from '../motion.js';

export const title = () => '数据';
export const load = () => Promise.all([api.epi(), api.reference(), api.sources()]).then(([epi, ref, src]) => ({ epi, ref, src }));

// Filled from the API on render; the chart builders below read them.
let DOG_PRECISE, CAT_PRECISE, DOG_GROUPED, CAT_GROUPED, COMPARE, DOG_META, CAT_META, VITALS, SOURCES = [];

let cleanups = [];
let level = 'precise';

function rankedOption(rows, sp, withCI) {
  return (t) => {
    const color = t[sp];
    const names = rows.map((r) => r[0]);
    const max = Math.ceil((Math.max(...rows.map((r) => (withCI ? r[4] : r[2]))) * 1.12) / 4) * 4;
    const series = [{
      type: 'bar', data: rows.map((r) => ({ value: r[2], link: r[5] || null })), barMaxWidth: 14, barCategoryGap: '38%',
      itemStyle: { color, borderRadius: [0, 4, 4, 0] },
      label: { show: true, position: 'right', distance: withCI ? 26 : 6, color: t.ink2, fontSize: 11, formatter: (p) => fmtPct(p.value, sp) + '%' },
      emphasis: { itemStyle: { color } },
    }];
    if (withCI) {
      series.push({
        type: 'custom', silent: true, z: 5,
        data: rows.map((r, i) => [i, r[3], r[4]]),
        renderItem: (params, api) => {
          const y = api.coord([0, api.value(0)])[1];
          const a = api.coord([api.value(1), 0])[0], b = api.coord([api.value(2), 0])[0];
          const h = 4;
          const style = { stroke: t.ink, lineWidth: 1.2, opacity: 0.55 };
          return { type: 'group', children: [
            { type: 'line', shape: { x1: a, y1: y, x2: b, y2: y }, style },
            { type: 'line', shape: { x1: a, y1: y - h, x2: a, y2: y + h }, style },
            { type: 'line', shape: { x1: b, y1: y - h, x2: b, y2: y + h }, style },
          ] };
        },
        encode: { x: [1, 2], y: 0 },
      });
    }
    return {
      textStyle: { fontFamily: t.font },
      grid: { left: 8, right: 52, top: 8, bottom: 24, containLabel: true },
      xAxis: { type: 'value', max, interval: 4, axisLabel: { color: t.muted, formatter: '{value}%', fontSize: 11 }, splitLine: { lineStyle: { color: t.line } }, axisLine: { show: false } },
      yAxis: { type: 'category', data: names, inverse: true, axisTick: { show: false }, axisLine: { lineStyle: { color: t.line } }, axisLabel: { color: t.ink, fontSize: 12.5, margin: 10 } },
      tooltip: { ...tooltipBase(t), trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(127,127,127,0.08)' } },
        formatter: (ps) => {
          const r = rows[ps[0].dataIndex];
          return `<b>${esc(r[0])}</b> <span style="opacity:.6">${esc(r[1])}</span><br>患病率 <b>${fmtPct(r[2], sp)}%</b>${withCI ? `<br><span style="opacity:.7">95% CI ${r[3]}–${r[4]}%</span>` : ''}${r[5] ? '<br><span style="opacity:.7">点击查看疾病详情 →</span>' : ''}`;
        } },
      series,
    };
  };
}

function compareOption(t) {
  const names = COMPARE.map((c) => c[0]);
  const mk = (i, sp, nm) => ({ name: nm, type: 'bar', data: COMPARE.map((c) => c[i]), barMaxWidth: 11, barGap: '12%', barCategoryGap: '34%', itemStyle: { color: t[sp], borderRadius: [0, 4, 4, 0] } });
  return {
    textStyle: { fontFamily: t.font },
    grid: { left: 8, right: 24, top: 8, bottom: 24, containLabel: true },
    xAxis: { type: 'value', axisLabel: { color: t.muted, formatter: '{value}%', fontSize: 11 }, splitLine: { lineStyle: { color: t.line } } },
    yAxis: { type: 'category', data: names, inverse: true, axisTick: { show: false }, axisLine: { lineStyle: { color: t.line } }, axisLabel: { color: t.ink, fontSize: 12.5 } },
    tooltip: { ...tooltipBase(t), trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(127,127,127,0.08)' } },
      formatter: (ps) => `<b>${esc(ps[0].name)}</b><br>${ps.map((p) => `${p.marker}${p.seriesName} <b>${p.value}%</b>`).join('<br>')}` },
    series: [mk(1, 'dog', '犬（2016）'), mk(2, 'cat', '猫（2019）')],
  };
}

function vitalOption(v) {
  return (t) => ({
    textStyle: { fontFamily: t.font },
    grid: { left: 8, right: 16, top: 6, bottom: 22, containLabel: true },
    xAxis: { type: 'value', min: v.axis[0], max: v.axis[1], axisLabel: { color: t.muted, fontSize: 11 }, splitLine: { lineStyle: { color: t.line } } },
    yAxis: { type: 'category', data: ['犬', '猫'], inverse: true, axisTick: { show: false }, axisLine: { lineStyle: { color: t.line } }, axisLabel: { color: t.ink, fontSize: 12.5 } },
    tooltip: { ...tooltipBase(t), trigger: 'item', formatter: (p) => (p.seriesIndex === 1 ? `<b>${p.name}</b> ${v.name}<br>${v[p.dataIndex === 0 ? 'dog' : 'cat'].join('–')} ${v.unit}` : '') },
    series: [
      { type: 'bar', stack: 'r', silent: true, itemStyle: { color: 'transparent' }, data: [v.dog[0] - v.axis[0], v.cat[0] - v.axis[0]], barMaxWidth: 18 },
      { type: 'bar', stack: 'r', data: [{ value: v.dog[1] - v.dog[0], itemStyle: { color: t.dog } }, { value: v.cat[1] - v.cat[0], itemStyle: { color: t.cat } }], barMaxWidth: 18,
        itemStyle: { borderRadius: 4 }, label: { show: true, position: 'right', color: t.ink2, fontSize: 11.5, formatter: (p) => `${v[p.dataIndex === 0 ? 'dog' : 'cat'].join('–')}` } },
    ],
  });
}
// ECharts value axes start at 0 for stacked bars; we offset by axis[0] and relabel ticks.
function vitalOptionFixed(v) {
  const base = vitalOption(v);
  return (t) => {
    const o = base(t);
    o.xAxis.min = 0; o.xAxis.max = v.axis[1] - v.axis[0];
    o.xAxis.axisLabel.formatter = (x) => +(x + v.axis[0]).toFixed(1);
    return o;
  };
}

function table(rows, sp, withCI) {
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>诊断</th><th>原文</th><th>患病率</th>${withCI ? '<th>95% CI</th>' : ''}</tr></thead><tbody>
  ${rows.map((r, i) => `<tr><td class="num">${i + 1}</td><td>${r[5] ? `<a href="${diseaseHref(r[5])}">${esc(r[0])}</a>` : esc(r[0])}</td><td class="muted">${esc(r[1])}</td><td class="num">${fmtPct(r[2], sp)}%</td>${withCI ? `<td class="num">${r[3]}–${r[4]}%</td>` : ''}</tr>`).join('')}
  </tbody></table></div>`;
}

function rankCard(sp) {
  const precise = level === 'precise';
  const rows = sp === 'dog' ? (precise ? DOG_PRECISE : DOG_GROUPED) : (precise ? CAT_PRECISE : CAT_GROUPED);
  const meta = sp === 'dog' ? DOG_META : CAT_META;
  return `<div class="card chart-card" data-sp="${sp}" data-reveal style="--i:${sp === 'dog' ? 0 : 1}">
    <header><div><h3><span class="badge ${sp}">${sp === 'dog' ? '犬' : '猫'}</span> ${precise ? '前 20 位精确诊断' : '前 15 位分组诊断'}</h3>
      <div class="cap">${meta.year} 年英国初级诊疗随机样本 n = ${meta.n.toLocaleString()}${precise ? ' · 细线为 95% 置信区间' : ''}</div></div></header>
    <div class="chart ${precise ? '' : 'md'}" data-chart></div>
    <div class="chart-foot"><span>来源：${sp === 'dog' ? "O'Neill 等，BMC Vet Res 2021" : "O'Neill 等，J Feline Med Surg 2023"} · 已对照原文核对</span><button class="linkish" data-table>${icon('table')} 查看数据表</button></div>
  </div>`;
}

function mountRanked(el) {
  el.querySelectorAll('.chart-card[data-sp]').forEach((card) => {
    const sp = card.dataset.sp;
    const precise = level === 'precise';
    const rows = sp === 'dog' ? (precise ? DOG_PRECISE : DOG_GROUPED) : (precise ? CAT_PRECISE : CAT_GROUPED);
    const host = card.querySelector('[data-chart]');
    cleanups.push(mountChart(host, rankedOption(rows, sp, precise), (p) => { const r = rows[p.dataIndex]; if (r && r[5]) location.hash = diseaseHref(r[5]).slice(1); }));
    card.querySelector('[data-table]').addEventListener('click', (e) => {
      const showing = card.querySelector('.tbl-wrap');
      if (showing) { showing.remove(); host.hidden = false; e.currentTarget.innerHTML = `${icon('table')} 查看数据表`; return; }
      host.hidden = true;
      host.insertAdjacentHTML('afterend', table(rows, sp, precise));
      e.currentTarget.innerHTML = `${icon('chart')} 查看图表`;
    });
  });
}

export function render(el, r, { epi, ref, src }) {
  ({ precise: DOG_PRECISE, grouped: DOG_GROUPED, meta: DOG_META } = epi.dog);
  ({ precise: CAT_PRECISE, grouped: CAT_GROUPED, meta: CAT_META } = epi.cat);
  COMPARE = epi.compare;
  VITALS = ref.blocks.find((b) => b.id === 'vitals').data.vitals;
  SOURCES = src.sources;
  el.innerHTML = `<div class="wrap">
    <div class="page-head"><div class="eyebrow" data-reveal>数据 · VetCompass</div><h1 data-reveal style="--i:1">犬猫初级诊疗中的常见病</h1><span class="latin" data-reveal style="--i:2">Epidemiologia in praxi</span>
      <p data-reveal style="--i:3">数据来自英国皇家兽医学院 VetCompass 项目对初级诊疗电子病历的大样本随机抽样研究。所有数字均已逐行对照原文表格核对。注意：这是英国人群的数据，用来了解“临床上最常遇到什么”，不能直接外推为国内患病率。</p></div>
    <div class="kpis">
      <div class="card kpi" data-reveal><div class="lbl">犬样本量（2016）</div><div class="val" data-count="${DOG_META.n}">${DOG_META.n.toLocaleString()}</div><div class="sub">来自 ${DOG_META.clinics} 家诊所</div></div>
      <div class="card kpi" data-reveal style="--i:1"><div class="lbl">至少有一种诊断的犬</div><div class="val" data-count="65.8" data-dec="1" data-suffix="%">65.8%</div><div class="sub">${DOG_META.withDisorder.toLocaleString()} 只</div></div>
      <div class="card kpi" data-reveal style="--i:2"><div class="lbl">猫样本量（2019）</div><div class="val" data-count="${CAT_META.n}">${CAT_META.n.toLocaleString()}</div><div class="sub">占当年 125.5 万只猫的 1.4%</div></div>
      <div class="card kpi" data-reveal style="--i:3"><div class="lbl">至少有一种诊断的猫</div><div class="val" data-count="66" data-dec="1" data-suffix="%">66.0%</div><div class="sub">${CAT_META.withDisorder.toLocaleString()} 只</div></div>
    </div>
    <div class="sec-head" style="margin-top:28px"><div><span class="k">§ I</span><h2>最常见的诊断</h2><span class="latin">Diagnoses frequentissimae</span></div>
      <div class="seg" id="lvl" role="group" aria-label="诊断精度"><button data-l="precise" class="on">精确诊断</button><button data-l="grouped">分组诊断</button></div></div>
    <div class="two-col" id="ranked"></div>

    <div class="sec-head" style="margin-top:40px"><div><span class="k">§ II</span><h2>犬猫对比</h2><span class="latin">Canis et felis comparati</span></div></div>
    <div class="card chart-card" data-reveal>
      <header><div><h3>分组诊断患病率</h3><div class="cap">两项研究年份与人群不同，仅作趋势参考</div></div>
        <div class="legend"><span><i style="background:var(--dog)"></i>犬（2016，n=22,333）</span><span><i style="background:var(--cat)"></i>猫（2019，n=18,249）</span></div></header>
      <div class="chart md" id="cmp"></div>
      <div class="chart-foot"><span>牙科疾病在犬猫中都排第一；猫的肥胖、寄生虫和心脏病相对更常见，犬的皮肤、肌肉骨骼和眼科问题更常见。</span></div>
    </div>

    <div class="sec-head" style="margin-top:40px"><div><span class="k">§ III</span><h2>生命体征参考范围</h2><span class="latin">Signa vitalia</span></div><a class="u" href="#/reference?to=vitals">更多参考值 →</a></div>
    <div class="vitals-grid">${VITALS.map((v, i) => `<div class="card chart-card" data-reveal style="--i:${i}"><header><div><h3>${v.name}</h3><div class="cap">单位：${v.unit}${v.note ? ' · ' + v.note : ''}</div></div></header><div class="chart sm" data-vital="${v.key}"></div></div>`).join('')}</div>
    <p class="note" style="margin:10px 0 40px">参考范围因测量条件、品种和个体而异；来源：MSD Veterinary Manual。</p>

    <section class="block"><h2 style="font-size:18px;margin-bottom:10px">数据来源</h2>${sourceList(['vc_dog', 'vc_cat', 'msd'].map((id) => SOURCES.find((s) => s.id === id)).filter(Boolean))}</section>
  </div>${footer()}`;

  const drawRanked = () => {
    cleanups.forEach((f) => f()); cleanups = [];
    el.querySelector('#ranked').innerHTML = rankCard('dog') + rankCard('cat');
    enhance(el.querySelector('#ranked'));
    mountRanked(el);
    cleanups.push(mountChart(el.querySelector('#cmp'), compareOption));
    VITALS.forEach((v) => cleanups.push(mountChart(el.querySelector(`[data-vital="${v.key}"]`), vitalOptionFixed(v))));
  };
  el.querySelector('#lvl').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    level = b.dataset.l;
    el.querySelectorAll('#lvl button').forEach((x) => x.classList.toggle('on', x === b));
    drawRanked();
  });
  drawRanked();
}

export function destroy() { cleanups.forEach((f) => f()); cleanups = []; }
