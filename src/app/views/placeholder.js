// Stand-in for a screen that is not built yet (development only; replaced screen by screen).
import { esc } from '../../util.js';
import { PAGES } from '../../pages.js';
export function render(el, r) {
  el.innerHTML = `<div class="root-head"><p class="label">${esc(r.path)}</p><h1 class="title">${esc(PAGES[r.path]?.title || '今天')}</h1></div>
    <p class="sub">${Array.from({ length: 40 }, (_, i) => `第 ${i + 1} 行`).join('<br>')}</p>
    <p><a href="/disease/gdv">胃扩张-扭转</a> · <a href="/data">数据</a> · <a href="/anatomy?s=heart">心脏</a> · <a href="/ask">病例助手</a></p>`;
}
