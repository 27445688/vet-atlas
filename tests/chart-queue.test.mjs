// Charts are drawn one per frame after a delay (the app: after the page has slid in), not all at once
// when a page renders: creating an ECharts chart takes tens of milliseconds each.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createChartQueue } from '../src/chart-queue.js';

const fakeClock = () => {
  const timers = []; let now = 0;
  return {
    setTimeout: (f, ms) => { timers.push({ at: now + ms, f }); return timers.length; },
    advance(ms) { now += ms; for (const t of timers.filter((x) => x.at <= now && !x.done)) { t.done = true; t.f(); } },
  };
};

test('图表排队：等 delay 之后才画第一个，之后每帧一个；页面关了的不再画', () => {
  const clock = fakeClock(), drawn = [];
  const q = createChartQueue({ delay: 440, gap: 16, setTimeout: clock.setTimeout });
  q.add(() => drawn.push('a')); q.add(() => drawn.push('b')); const cancelC = q.add(() => drawn.push('c'));
  clock.advance(400); assert.deepEqual(drawn, [], '页面还在滑入');
  clock.advance(40); assert.deepEqual(drawn, ['a']);
  cancelC();
  clock.advance(16); assert.deepEqual(drawn, ['a', 'b']);
  clock.advance(100); assert.deepEqual(drawn, ['a', 'b'], '取消的不画');
  q.add(() => drawn.push('d'));
  clock.advance(440); assert.deepEqual(drawn, ['a', 'b', 'd'], '新的一批重新等 delay');
});

test('不设 delay（网页）：下一帧开始画，仍然一帧一个', () => {
  const clock = fakeClock(), drawn = [];
  const q = createChartQueue({ setTimeout: clock.setTimeout });
  q.add(() => drawn.push(1)); q.add(() => drawn.push(2));
  clock.advance(0); assert.deepEqual(drawn, [1]);
  clock.advance(16); assert.deepEqual(drawn, [1, 2]);
});

test('App 在启动时设一次延迟（页面滑入的时长），之后建的队列都用它；不用为此在启动时加载整个 ECharts', async () => {
  const { configureCharts, chartDelay } = await import('../src/chart-queue.js');
  assert.equal(chartDelay(), 0);
  configureCharts({ delay: 460 });
  assert.equal(chartDelay(), 460);
  configureCharts({ delay: 0 });
  const { readFile } = await import('node:fs/promises');
  const main = await readFile('src/app/main.js', 'utf8');
  assert.match(main, /import \{ configureCharts \} from '\.\.\/chart-queue\.js';/);
  assert.ok(!/from '\.\.\/charts\.js'/.test(main), 'ECharts 只在打开有图表的页面时才加载');
  assert.match(main, /import\('\.\.\/charts\.js'\)\.then\(\(m\) => m\.warmCharts\(\)\)/, '空闲时先画一个看不见的小图，第一次打开数据页不再卡');
});
