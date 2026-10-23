import * as echarts from 'echarts/core';
import { BarChart, CustomChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([BarChart, CustomChart, GridComponent, TooltipComponent, CanvasRenderer]);
export { echarts };

export function tokens() {
  const cs = getComputedStyle(document.documentElement);
  const g = (n) => cs.getPropertyValue(n).trim();
  return {
    ink: g('--ink'), ink2: g('--ink-2'), muted: g('--muted'), line: g('--line'), surface: g('--surface'),
    dog: g('--dog'), cat: g('--cat'), font: g('--font'), tip: g('--tip'),
  };
}

// Mount a chart that re-renders on resize and on theme change. build(tokens) -> option
export function mountChart(el, build, onClick) {
  let chart = echarts.init(el, null, { renderer: 'canvas' });
  const apply = () => chart.setOption(build(tokens()), true);
  apply();
  if (onClick) chart.on('click', onClick);
  const ro = new ResizeObserver(() => chart.resize());
  ro.observe(el);
  const theme = () => { chart.dispose(); chart = echarts.init(el, null, { renderer: 'canvas' }); if (onClick) chart.on('click', onClick); apply(); };
  window.addEventListener('va-theme', theme);
  const mq = matchMedia('(prefers-color-scheme: dark)');
  mq.addEventListener('change', theme);
  return () => { ro.disconnect(); window.removeEventListener('va-theme', theme); mq.removeEventListener('change', theme); chart.dispose(); };
}

// The tooltip's ground: the app's theme sets --tip (light or dark); the website has none and stays dark.
export const tooltipBase = (t) => ({
  backgroundColor: t.tip || 'rgba(18,18,18,0.94)', borderColor: t.line, borderWidth: 1, padding: [8, 12],
  textStyle: { color: t.ink, fontSize: 12.5, fontFamily: t.font }, extraCssText: 'border-radius:10px;box-shadow:0 12px 32px rgba(0,0,0,.5);backdrop-filter:blur(8px);',
});
