// Charts are created one at a time, `gap` ms apart, starting `delay` ms after the first is asked for:
// creating an ECharts chart takes tens of milliseconds, and a page with several created at once
// drops frames while it appears. The iOS app sets the delay to the length of its page slide, so the
// slide runs first (configureCharts, set once at start-up; this module is small, so the app's start
// doesn't load ECharts for it).
let defaultDelay = 0, fade = false;
// fade (the app): no ECharts entry animation, which redraws the canvas on the main thread every frame
// for about a second while the next charts are being created; each chart is drawn once and faded in
// instead (an opacity transition, run by the GPU).
export const configureCharts = ({ delay = 0, fade: f = false } = {}) => { defaultDelay = delay; fade = f; };
export const chartDelay = () => defaultDelay;
export const chartOption = (option) => (fade ? { ...option, animation: false } : option);
// The chart's box is see-through until it has been drawn, then fades in from the next frame.
export function revealChart(el, nextFrame = (f) => requestAnimationFrame(f)) {
  if (!fade) return;
  el.classList.add('chart-fade');
  nextFrame(() => el.classList.add('shown'));
}

export function createChartQueue({ delay = defaultDelay, gap = 16, setTimeout: later = globalThis.setTimeout } = {}) {
  const queue = [];
  let running = false;
  const next = () => {
    const job = queue.shift();
    if (!job) { running = false; return; }
    job();
    later(next, gap);
  };
  return {
    // → cancel(): the chart is no longer wanted (its page went away before it was drawn).
    add(job) {
      queue.push(job);
      if (!running) { running = true; later(next, delay); }
      return () => { const i = queue.indexOf(job); if (i >= 0) queue.splice(i, 1); };
    },
  };
}
