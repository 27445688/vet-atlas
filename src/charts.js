import * as echarts from 'echarts/core';
import { BarChart, CustomChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { createChartQueue, chartOption, revealChart } from './chart-queue.js';

echarts.use([BarChart, CustomChart, GridComponent, TooltipComponent, CanvasRenderer]);
export { echarts };

// Charts are created one per frame, after the delay the app set (chart-queue.js): past its page slide.
let queue = null;
const enqueue = (job) => (queue ??= createChartQueue()).add(job);

// The first chart costs ten times the rest (ECharts sets itself up): the app draws a tiny one off screen
// while nothing moves, so the first page with charts opens like the others.
export function warmCharts() {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:-9999px;top:0;width:120px;height:80px;pointer-events:none';
  document.body.append(el);
  const chart = echarts.init(el, null, { renderer: 'canvas' });
  chart.setOption({ grid: {}, tooltip: {}, xAxis: { type: 'category', data: ['a', 'b'] }, yAxis: { type: 'value' }, series: [{ type: 'bar', data: [1, 2] }] });
  chart.dispose();
  el.remove();
}

export function tokens() {
  const cs = getComputedStyle(document.documentElement);
  const g = (n) => cs.getPropertyValue(n).trim();
  return {
    ink: g('--ink'), ink2: g('--ink-2'), muted: g('--muted'), line: g('--line'), surface: g('--surface'),
    dog: g('--dog'), cat: g('--cat'), font: g('--font'), tip: g('--tip'),
  };
}

// Mount a chart that re-renders on resize and on theme change. build(tokens) -> option. The chart is
// created when its turn in the queue comes; the cleanup works before that too.
export function mountChart(el, build, onClick) {
  let chart = null, ro = null;
  const mq = matchMedia('(prefers-color-scheme: dark)');
  const apply = () => chart.setOption(chartOption(build(tokens())), true);
  const theme = () => { chart.dispose(); chart = echarts.init(el, null, { renderer: 'canvas' }); if (onClick) chart.on('click', onClick); apply(); };
  const cancel = enqueue(() => {
    if (!el.isConnected) return;
    chart = echarts.init(el, null, { renderer: 'canvas' });
    apply();
    revealChart(el);
    if (onClick) chart.on('click', onClick);
    ro = new ResizeObserver(() => chart.resize());
    ro.observe(el);
    window.addEventListener('va-theme', theme);
    mq.addEventListener('change', theme);
  });
  return () => { cancel(); ro?.disconnect(); window.removeEventListener('va-theme', theme); mq.removeEventListener('change', theme); chart?.dispose(); };
}

// The tooltip's ground: the app's theme sets --tip (light or dark); the website has none and stays dark.
export const tooltipBase = (t) => ({
  backgroundColor: t.tip || 'rgba(18,18,18,0.94)', borderColor: t.line, borderWidth: 1, padding: [8, 12],
  textStyle: { color: t.ink, fontSize: 12.5, fontFamily: t.font }, extraCssText: 'border-radius:10px;box-shadow:0 12px 32px rgba(0,0,0,.5);backdrop-filter:blur(8px);',
});
