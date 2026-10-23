import { icon, esc, sourceList, fmtPct, diseaseHref, referenceHref, richText, axisMax } from '../util.js';
import { api } from '../kb.js';
import { SPECIES_LABEL } from '../kb/labels.js';
import { navigate } from '../nav.js';
import { mountChart, tooltipBase } from '../charts.js';
import { footer } from './footer.js';
import { enhance } from '../motion.js';

export const load = () => Promise.all([api.epi(), api.reference(), api.sources()]).then(([epi, ref, src]) => ({ epi, ref, src }));

// Filled from the API on render; the chart builders below read them.
let DOG_PRECISE, CAT_PRECISE, DOG_GROUPED, CAT_GROUPED, COMPARE, DOG_META, CAT_META, VITALS, SOURCES = [], SRC = [];

let cleanups = [], rateCleanups = []; // rate charts live apart: the 精确/分组 switch redraws only the UK charts
let level = 'precise', rankSp = 'dog';

function rankedOption(rows, sp, withCI) {
  return (t) => {
    const color = t[sp];
    const names = rows.map((r) => r[0]);
    const max = axisMax(rows.map((r) => (withCI ? r[4] : r[2])), { pad: 1.12 });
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
    series: [mk(1, 'dog', `犬（${DOG_META.year}）`), mk(2, 'cat', `猫（${CAT_META.year}）`)],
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
    <header><div><h3><span class="badge ${sp}">${SP[sp]}</span> ${precise ? '前 20 位精确诊断' : '前 15 位分组诊断'}</h3>
      <div class="cap">${meta.year} 年英国初级诊疗随机样本 n = ${meta.n.toLocaleString()}${precise ? ' · 细线为 95% 置信区间' : ''}</div></div></header>
    <div class="chart ${precise ? '' : 'md'}" data-chart></div>
    <div class="chart-foot"><span>${sourceNote(meta.source)}</span><button class="linkish" data-table>${icon('table')} 查看数据表</button></div>
  </div>`;
}

function mountRanked(el) {
  el.querySelectorAll('.chart-card[data-sp]').forEach((card) => {
    const sp = card.dataset.sp;
    const precise = level === 'precise';
    const rows = sp === 'dog' ? (precise ? DOG_PRECISE : DOG_GROUPED) : (precise ? CAT_PRECISE : CAT_GROUPED);
    const host = card.querySelector('[data-chart]');
    cleanups.push(mountChart(host, rankedOption(rows, sp, precise), (p) => { const r = rows[p.dataIndex]; if (r && r[5]) navigate(diseaseHref(r[5])); }));
    card.querySelector('[data-table]').addEventListener('click', (e) => {
      const showing = card.querySelector('.tbl-wrap');
      if (showing) { showing.remove(); host.hidden = false; e.currentTarget.innerHTML = `${icon('table')} 查看数据表`; return; }
      host.hidden = true;
      host.insertAdjacentHTML('afterend', table(rows, sp, precise));
      e.currentTarget.innerHTML = `${icon('chart')} 查看图表`;
    });
  });
}

// ——— Global data (content/epi/global/*.yaml) ———
const POP = { clinic: '诊所病历', insurance: '保险理赔', survey: '主人问卷', hospital: '连锁医院病历' };
const SP = SPECIES_LABEL;
const cite = (id) => richText(`[@${id}]`, SRC);
// “来源：O'Neill DG 等，BMC Veterinary Research 17:69 · 2021¹ · 已对照原文核对”, from the source itself.
function sourceNote(id) {
  const s = SOURCES.find((x) => x.id === id);
  if (!s) return '';
  return `来源：${esc(String(s.who ?? '').split(',')[0].trim())} 等，${esc(s.journal ?? s.title)} · ${s.year}${cite(s.id)}${s.verified ? ' · 已对照原文核对' : ''}`;
}
// A number card; sub is HTML (it may carry citations).
const kpi = (i, label, value, { decimals = 0, unit = '', sub = '' } = {}) => `<div class="card kpi" data-reveal style="--i:${i}"><div class="lbl">${esc(label)}</div>
  <div class="val" data-count="${value}"${decimals ? ` data-dec="${decimals}"` : ''}${unit ? ` data-suffix=" ${esc(unit)}"` : ''}>${decimals ? value.toFixed(decimals) : value.toLocaleString()}${unit ? ` ${esc(unit)}` : ''}</div><div class="sub">${sub}</div></div>`;
const sampleCard = (i, sp, meta) => kpi(i, `英国${SP[sp]}样本（${meta.year}）`, meta.n, { sub: meta.sampleNote ? richText(meta.sampleNote, SRC) : `${meta.clinics ? `${meta.clinics} 家诊所 · ` : ''}随机抽样` });
const fmt = (st, v) => (st.decimals != null ? v.toFixed(st.decimals) : String(v));
const named = (name, id) => (id ? `<a href="${diseaseHref(id)}">${esc(name)}</a>` : esc(name));

// Every source the page shows, in the order a reader meets them; citation numbers follow this list.
function pageSources(epi) {
  const ids = [];
  const add = (id) => { if (id && !ids.includes(id)) ids.push(id); };
  const cites = (t) => [...String(t ?? '').matchAll(/\[@([a-z0-9_]+)/g)].forEach((m) => add(m[1]));
  add(epi.dog.meta.source); add(epi.cat.meta.source);
  [epi.dog.meta.sampleNote, epi.cat.meta.sampleNote, ...(epi.kpis ?? []).map((k) => k.sub), epi.compareNote].forEach(cites);
  for (const st of [...epi.studies.filter((s) => s.anchor), ...epi.studies.filter((s) => !s.anchor)]) {
    add(st.source); (st.kind === 'single' ? st.rows : []).forEach((r) => add(r[6])); cites(st.note);
  }
  for (const m of Object.values(epi.ranks)) m.cols.forEach((c) => add(c.source));
  epi.notes.forEach(cites);
  VITALS.forEach((v) => add(v.src)); // § V: the vital-sign ranges' own sources
  return ids.map((id) => SOURCES.find((s) => s.id === id)).filter(Boolean);
}

function rateOption(st) {
  const names = st.series[0].rows.map((r) => r[0]);
  const val = (g, n) => g.rows.find((r) => r[0] === n)?.[2] ?? null;
  return (t) => ({
    textStyle: { fontFamily: t.font },
    grid: { left: 8, right: 40, top: 8, bottom: 24, containLabel: true },
    xAxis: { type: 'value', axisLabel: { color: t.muted, formatter: '{value}%', fontSize: 11 }, splitLine: { lineStyle: { color: t.line } } },
    yAxis: { type: 'category', data: names, inverse: true, axisTick: { show: false }, axisLine: { lineStyle: { color: t.line } }, axisLabel: { color: t.ink, fontSize: 12.5 } },
    tooltip: { ...tooltipBase(t), trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(127,127,127,0.08)' } },
      formatter: (ps) => {
        const r = st.series[0].rows[ps[0].dataIndex];
        return `<b>${esc(r[0])}</b> <span style="opacity:.6">${esc(r[1])}</span><br>${ps.map((p) => `${p.marker}${esc(p.seriesName)} <b>${p.value == null ? '—' : fmt(st, p.value) + '%'}</b>`).join('<br>')}`;
      } },
    series: st.series.map((g, i) => ({
      name: g.label, type: 'bar', data: names.map((n) => val(g, n)), barMaxWidth: 10, barGap: '20%', barCategoryGap: '32%',
      itemStyle: { color: t[g.sp], opacity: st.series.slice(0, i).some((x) => x.sp === g.sp) ? 0.45 : 1, borderRadius: [0, 3, 3, 0] },
    })),
  });
}

function rateTable(st) {
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>类别</th><th>原文</th>${st.series.map((g) => `<th>${esc(g.label)}</th>`).join('')}</tr></thead><tbody>
    ${st.series[0].rows.map((r) => `<tr><td>${named(r[0], r[3])}</td><td class="muted">${esc(r[1])}</td>${st.series.map((g) => { const x = g.rows.find((y) => y[0] === r[0]); return `<td class="num">${x ? fmt(st, x[2]) + '%' : '—'}</td>`; }).join('')}</tr>`).join('')}
  </tbody></table></div>`;
}

function rankedLists(st) {
  const chg = (rank, prev) => {
    if (prev === undefined || prev === null) return '';
    if (prev === 'new') return '<span class="chg new" title="上期未进榜">新进</span>';
    const d = prev - rank;
    return `<span class="chg${d > 0 ? ' up' : d < 0 ? ' down' : ''}" title="上期第 ${prev} 位">${d > 0 ? '↑' + d : d < 0 ? '↓' + -d : '='}</span>`;
  };
  return `<div class="rank-cols">${st.series.map((g) => `<div><h4><span class="badge ${g.sp}">${esc(g.label)}</span></h4><ol class="rank-list">
    ${g.rows.map((r, i) => `<li><span class="no">${i + 1}</span><span class="nm">${named(r[0], r[2])}<i>${esc(r[1])}</i></span>${chg(i + 1, r[3])}</li>`).join('')}
  </ol></div>`).join('')}</div>`;
}

function singles(st) {
  return `<div class="singles">${st.rows.map((r) => `<div class="single"><span class="badge ${r[1]}">${SP[r[1]]}</span>
    <div class="v">${fmt(st, r[2])}<small>%</small></div>${r[3] != null ? `<div class="ci">95% CI ${fmt(st, r[3])}–${fmt(st, r[4])}%</div>` : ''}
    <div class="lb">${named(r[0], r[5])}${r[6] ? cite(r[6]) : ''}</div></div>`).join('')}</div>`;
}

// A card whose rows name their own papers lists those; otherwise the card's one source.
function srcLine(st, s) {
  const own = [...new Set(st.kind === 'single' ? st.rows.map((r) => r[6]).filter(Boolean) : [])].map((id) => SOURCES.find((x) => x.id === id)).filter(Boolean);
  const list = own.length ? own : s ? [s] : [];
  if (!list.length) return '';
  const badge = list.every((x) => x.verified) ? '<span class="badge ok">已核对原文</span>' : `<span class="badge review" title="${esc(list.map((x) => x.note ?? '').join('；'))}">部分核对</span>`;
  return `<div class="st-src">来源：${list.map((x) => `${esc(x.title)}${cite(x.id)}`).join('；')} ${badge}</div>`;
}

function study(st) {
  const s = SOURCES.find((x) => x.id === st.source);
  const body = st.kind === 'rate'
    ? `<div class="legend">${st.series.map((g, i) => `<span><i style="background:var(--${g.sp});opacity:${st.series.slice(0, i).some((x) => x.sp === g.sp) ? 0.45 : 1}"></i>${esc(g.label)}</span>`).join('')}</div>
       <div class="chart" data-rate="${esc(st.id)}" style="height:${st.series[0].rows.length * (st.series.length * 13 + 14) + 40}px"></div>
       <div class="chart-foot"><span></span><button class="linkish" data-rate-table="${esc(st.id)}">${icon('table')} 查看数据表</button></div>`
    : st.kind === 'ranked' ? rankedLists(st) : singles(st);
  const tables = (st.tables ?? []).map((t) => `<h4 class="st-sub">${esc(t.title)}</h4><div class="tbl-wrap"><table class="tbl"><thead><tr>${t.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>
    ${t.rows.map((r) => `<tr>${r.map((c, i) => (i && typeof c === 'number' ? `<td class="num">${c.toFixed(1)}</td>` : `<td>${esc(c)}</td>`)).join('')}</tr>`).join('')}</tbody></table></div>`).join('');
  return `<div class="study">
    <header class="st-head"><h3>${esc(st.name)}</h3>
      <div class="st-meta"><span class="badge pop">${POP[st.population]}</span><span>数据：${esc(st.period)}</span><span>样本：${esc(st.n)}</span></div>
      <p class="cap">${esc(st.metric)}</p></header>
    ${body}${tables}
    ${st.note ? `<p class="st-note">${richText(st.note, SRC)}</p>` : ''}
    ${srcLine(st, s)}
  </div>`;
}

function regionCards(studies) {
  const regions = [...new Set(studies.map((s) => s.region))];
  return regions.map((reg, ri) => {
    const list = studies.filter((s) => s.region === reg);
    const id = (kind, i) => `${kind}-${ri}-${i}`, many = list.length > 1;
    // Tabs follow the ARIA tabs pattern: one tab stop, arrow keys move between tabs.
    const tabs = many ? `<div class="st-tabs seg" role="tablist" aria-label="${esc(reg)}的研究">${list.map((s, i) => `<button role="tab" id="${id('st-tab', i)}" aria-controls="${id('st-panel', i)}" data-tab="${i}" class="${i ? '' : 'on'}" aria-selected="${!i}" tabindex="${i ? -1 : 0}">${esc(s.tab ?? s.name)}</button>`).join('')}</div>` : '';
    return `<article class="card region" data-reveal style="--i:${ri % 3}"><header class="region-head"><h3>${esc(reg)}</h3>${tabs}</header>
      ${list.map((s, i) => `<div class="st-panel" data-panel="${i}"${many ? ` id="${id('st-panel', i)}" role="tabpanel" aria-labelledby="${id('st-tab', i)}"` : ''}${i ? ' hidden' : ''}>${study(s)}</div>`).join('')}</article>`;
  }).join('');
}

function heatTable(m) {
  const tier = (r) => (r === null ? 'x' : r <= 3 ? 1 : r <= 6 ? 2 : r <= 10 ? 3 : 4);
  return `<div class="tbl-wrap"><table class="tbl heat"><thead><tr><th>类别</th>${m.cols.map((c) => `<th>${esc(c.label)}${cite(c.source)}</th>`).join('')}</tr></thead><tbody>
    ${m.rows.map((row) => `<tr><th scope="row">${esc(row.name)}</th>${row.cells.map((c) => (c ? `<td class="h${tier(c[0])}" title="${esc(c[1])}"><b>${c[0] ?? '·'}</b><span>${esc(c[1])}</span></td>` : '<td class="h0"></td>')).join('')}</tr>`).join('')}
  </tbody></table></div>`;
}

// The page's five parts, in order (§ I–V). The iOS app shows one at a time; the website shows all.
export const DATA_PARTS = ['uk', 'world', 'ranks', 'notes', 'vitals'];

export function render(el, r, data) { renderData(el, data); }

// only: one of DATA_PARTS — that part alone, with the number cards above it and the page's sources
// below (its citations point there), without the website's heading and footer. Omitted: the whole page.
export function renderData(el, { epi, ref, src }, { only } = {}) {
  ({ precise: DOG_PRECISE, grouped: DOG_GROUPED, meta: DOG_META } = epi.dog);
  ({ precise: CAT_PRECISE, grouped: CAT_GROUPED, meta: CAT_META } = epi.cat);
  COMPARE = epi.compare;
  VITALS = ref.blocks.find((b) => b.id === 'vitals').data.vitals;
  SOURCES = src.sources;
  SRC = pageSources(epi);
  const show = (part) => !only || only === part;
  const anchor = epi.studies.filter((s) => s.anchor), world = epi.studies.filter((s) => !s.anchor);
  const nRegions = new Set(['英国', ...world.map((s) => s.region)]).size;
  const vitalSources = [...new Set(VITALS.map((v) => v.src).filter(Boolean))];
  const nData = SRC.filter((s) => !vitalSources.includes(s.id)).length;
  const kpis = epi.kpis ?? [];
  const parts = {
    uk: `<div class="sec-head" style="margin-top:28px"><div><span class="k">§ I</span><h2>英国 VetCompass · 方法学基准</h2><span class="latin">Diagnoses frequentissimae</span></div>
      <div class="seg" id="lvl" role="group" aria-label="诊断精度"><button data-l="precise" class="${level === 'precise' ? 'on' : ''}" aria-pressed="${level === 'precise'}">精确诊断</button><button data-l="grouped" class="${level === 'grouped' ? 'on' : ''}" aria-pressed="${level === 'grouped'}">分组诊断</button></div></div>
    <div class="two-col" id="ranked"></div>
    <div class="card chart-card" data-reveal>
      <header><div><h3>犬猫对比 · 分组诊断患病率</h3><div class="cap">两项研究年份与人群不同，仅作趋势参考</div></div>
        <div class="legend"><span><i style="background:var(--dog)"></i>犬（${DOG_META.year}，n=${DOG_META.n.toLocaleString()}）</span><span><i style="background:var(--cat)"></i>猫（${CAT_META.year}，n=${CAT_META.n.toLocaleString()}）</span></div></header>
      <div class="chart md" id="cmp"></div>
      ${epi.compareNote ? `<div class="chart-foot"><span>${richText(epi.compareNote, SRC)}</span></div>` : ''}
    </div>
    ${anchor.map((s) => `<article class="card region" data-reveal>${study(s)}</article>`).join('')}`,
    world: `<div class="sec-head" style="margin-top:56px"><div><span class="k">§ II</span><h2>各国数据</h2><span class="latin">Orbis terrarum</span></div></div>
    <div class="regions">${regionCards(world)}</div>`,
    ranks: `<div class="sec-head" style="margin-top:56px"><div><span class="k">§ III</span><h2>跨国位次对照</h2><span class="latin">Ordines comparati</span></div>
      <div class="seg" id="rk-sp" role="group" aria-label="物种">${Object.keys(epi.ranks).map((sp) => `<button data-sp="${sp}" class="${sp === rankSp ? 'on' : ''}" aria-pressed="${sp === rankSp}">${SP[sp]}</button>`).join('')}</div></div>
    <p class="note heat-note">只比较位次，不比较数值。数字是该类别在各来源中的最高位次，下面是原文名称；空白表示不在该来源公布的前 N 名里，<b>不代表罕见</b>。颜色越深越靠前。</p>
    <div id="heat"></div>`,
    notes: `<div class="sec-head" style="margin-top:56px"><div><span class="k">§ IV</span><h2>口径说明</h2><span class="latin">De comparatione</span></div></div>
    <details class="card notes" open><summary>为什么这些数字不能直接比较</summary><ol>${epi.notes.map((n) => `<li>${richText(n, SRC)}</li>`).join('')}</ol></details>`,
    vitals: `<div class="sec-head" style="margin-top:56px"><div><span class="k">§ V</span><h2>生命体征参考范围</h2><span class="latin">Signa vitalia</span></div><a class="u" href="${referenceHref('vitals')}">更多参考值 →</a></div>
    <div class="vitals-grid">${VITALS.map((v, i) => `<div class="card chart-card" data-reveal style="--i:${i}"><header><div><h3>${esc(v.name)}</h3><div class="cap">单位：${esc(v.unit)}${v.note ? ' · ' + esc(v.note) : ''}</div></div></header><div class="chart sm" data-vital="${esc(v.key)}"></div></div>`).join('')}</div>
    <p class="note" style="margin:10px 0 40px">参考范围因测量条件、品种和个体而异；来源：${vitalSources.map((id) => SOURCES.find((s) => s.id === id)).filter(Boolean).map((s) => `${esc(s.title)}${cite(s.id)}`).join('；')}。</p>`,
  };
  el.innerHTML = `<div class="wrap">
    ${only ? '' : `<div class="page-head"><div class="eyebrow" data-reveal>数据 · 全球</div><h1 data-reveal style="--i:1">犬猫常见病 · 全球数据</h1><span class="latin" data-reveal style="--i:2">Epidemiologia in praxi</span>
      <p data-reveal style="--i:3">不同国家、不同人群、不同口径的数据只能各自解读。英国 VetCompass 是唯一随机抽样、给出置信区间的全病种研究，犬的最新全病种数据仍是 2016 年样本；各国保险数据更新、覆盖面更广，但看不到肥胖、预防和部分牙科问题。每组数字都标明了数据年份、人群和来源。</p></div>`}
    <div class="kpis">
      ${sampleCard(0, 'dog', DOG_META)}${sampleCard(1, 'cat', CAT_META)}
      ${kpis.map((k, i) => kpi(2 + i, k.label, k.value, { decimals: k.decimals ?? 0, unit: k.unit ?? '', sub: richText(k.sub, SRC) })).join('')}
      ${kpi(2 + kpis.length, '覆盖国家/地区', nRegions, { sub: `${nData} 个数据来源` })}
    </div>

    ${DATA_PARTS.filter(show).map((p) => parts[p]).join('\n')}

    <section class="block"><h2 style="font-size:18px;margin-bottom:10px">数据来源</h2>${sourceList(SRC)}</section>
  </div>${only ? '' : footer()}`;

  // Charts only mount while visible (ECharts needs a size), so tab panels mount on first show.
  const mountRates = (root) => root.querySelectorAll('[data-rate]:not([data-mounted])').forEach((host) => {
    if (host.closest('[hidden]')) return;
    const st = epi.studies.find((s) => s.id === host.dataset.rate);
    host.dataset.mounted = '1';
    rateCleanups.push(mountChart(host, rateOption(st), (p) => { const row = st.series[p.seriesIndex].rows.find((x) => x[0] === p.name); if (row?.[3]) navigate(diseaseHref(row[3])); }));
  });
  // The UK ranking and the dog/cat chart redraw when 精确/分组 switches; the vital-sign charts don't.
  const drawRanked = () => {
    cleanups.forEach((f) => f()); cleanups = [];
    el.querySelector('#ranked').innerHTML = rankCard('dog') + rankCard('cat');
    enhance(el.querySelector('#ranked'));
    mountRanked(el);
    cleanups.push(mountChart(el.querySelector('#cmp'), compareOption));
  };
  const drawVitals = () => VITALS.forEach((v) => rateCleanups.push(mountChart(el.querySelector(`[data-vital="${v.key}"]`), vitalOptionFixed(v))));
  const drawHeat = () => { el.querySelector('#heat').innerHTML = heatTable(epi.ranks[rankSp]); };
  el.querySelector('#lvl')?.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    level = b.dataset.l;
    el.querySelectorAll('#lvl button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
    drawRanked();
  });
  el.querySelector('#rk-sp')?.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    rankSp = b.dataset.sp;
    el.querySelectorAll('#rk-sp button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
    drawHeat();
  });
  const selectTab = (card, tab) => {
    card.querySelectorAll('[data-tab]').forEach((x) => { const on = x === tab; x.classList.toggle('on', on); x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; });
    card.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== tab.dataset.tab; });
    mountRates(card);
  };
  el.querySelectorAll('.region').forEach((card) => card.addEventListener('keydown', (e) => {
    const tab = e.target.closest('[role="tab"]');
    if (!tab) return;
    const all = [...card.querySelectorAll('[role="tab"]')], i = all.indexOf(tab);
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const to = all[(next + all.length) % all.length];
    selectTab(card, to); to.focus();
  }));
  el.querySelectorAll('.region').forEach((card) => card.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-tab]');
    if (tab) { selectTab(card, tab); return; }
    const tb = e.target.closest('[data-rate-table]');
    if (tb) {
      const st = epi.studies.find((s) => s.id === tb.dataset.rateTable), host = card.querySelector(`[data-rate="${st.id}"]`);
      const showing = host.parentElement.querySelector('.rate-tbl');
      if (showing) { showing.remove(); host.hidden = false; tb.innerHTML = `${icon('table')} 查看数据表`; return; }
      host.hidden = true;
      host.insertAdjacentHTML('afterend', `<div class="rate-tbl">${rateTable(st)}</div>`);
      tb.innerHTML = `${icon('chart')} 查看图表`;
    }
  }));
  if (show('uk')) drawRanked();
  if (show('ranks')) drawHeat();
  if (show('vitals')) drawVitals();
  mountRates(el);
}

export function destroy() { [...cleanups, ...rateCleanups].forEach((f) => f()); cleanups = []; rateCleanups = []; }
