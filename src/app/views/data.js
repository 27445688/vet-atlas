// 数据 (/data): the number cards, then one part at a time picked with a segmented control instead of
// the website's long page. Drawn by the website's renderData (src/views/data.js).
import { load as loadData, renderData, destroy as destroyCharts, DATA_PARTS } from '../../views/data.js';

export const load = loadData;
export const PART_LABELS = { uk: '英国', world: '各国', ranks: '位次对照', notes: '口径说明', vitals: '生命体征' };
let part = DATA_PARTS[0]; // stays while the app runs

export const segHTML = (current) => `<div class="seg data-seg" role="radiogroup" aria-label="数据的部分">${DATA_PARTS.map((p) => `<button role="radio" aria-checked="${p === current}" data-part="${p}">${PART_LABELS[p]}</button>`).join('')}</div>`;

export function render(el, r, data) {
  const draw = () => {
    destroyCharts();
    renderData(el, data, { only: part });
    el.querySelector('.kpis')?.insertAdjacentHTML('afterend', segHTML(part));
  };
  draw();
  el.onclick = (e) => {
    const b = e.target.closest('[data-part]');
    if (!b || b.dataset.part === part) return;
    part = b.dataset.part;
    const seg = el.querySelector('.data-seg'), page = el.closest('.page'), top = seg.offsetTop;
    draw();
    // Switching from further down: start the new part at the top, under the control.
    if (page && page.scrollTop > top) page.scrollTop = top;
  };
}
export const destroy = () => destroyCharts();
