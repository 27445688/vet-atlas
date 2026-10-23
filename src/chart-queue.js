// Charts are created one at a time, `gap` ms apart, starting `delay` ms after the first is asked for:
// creating an ECharts chart takes tens of milliseconds, and a page with several created at once
// drops frames while it appears. The iOS app sets the delay to the length of its page slide, so the
// slide runs first (configureCharts, set once at start-up; this module is small, so the app's start
// doesn't load ECharts for it).
let defaultDelay = 0;
export const configureCharts = ({ delay = 0 } = {}) => { defaultDelay = delay; };
export const chartDelay = () => defaultDelay;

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
