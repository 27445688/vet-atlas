// 数据 (/data): the number cards, then one part at a time picked with a segmented control instead of
// the website's long page. Drawn by the website's renderData (src/views/data.js). The control is one
// element kept across redraws (moved back under the cards), so its lens slides from part to part.
import { load as loadData, renderData, destroy as destroyCharts, DATA_PARTS } from '../../views/data.js';
import { lensSegHTML, lensSelect } from '../lens.js';

export const load = loadData;
export const PART_LABELS = { uk: '英国', world: '各国', ranks: '位次对照', notes: '口径说明', vitals: '生命体征' };
let part = DATA_PARTS[0]; // stays while the app runs

export const segHTML = (current) => lensSegHTML({ label: '数据的部分', options: DATA_PARTS.map((p) => [p, PART_LABELS[p]]), value: current, cls: 'data-seg' });

export function render(el, r, data) {
  const holder = document.createElement('div');
  holder.innerHTML = segHTML(part);
  const seg = holder.firstElementChild;
  const draw = () => {
    destroyCharts();
    seg.remove();
    renderData(el, data, { only: part });
    el.querySelector('.kpis')?.after(seg);
  };
  lensSelect(seg, {
    onPick: (v) => {
      part = v;
      const page = el.closest('.page'), top = seg.offsetTop;
      draw();
      // Switching from further down: start the new part at the top, under the control.
      if (page && page.scrollTop > top) page.scrollTop = top;
    },
  });
  draw();
}
export const destroy = () => destroyCharts();
