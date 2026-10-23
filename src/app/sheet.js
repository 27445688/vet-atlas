// A sheet that slides up from the bottom (iOS style) over a dimmed screen: a pick list, the 3D tools,
// the sources of an answer. Closes on 完成, on the dimmed area, or by its owner.
import { esc } from '../util.js';

// → { el (the sheet's body), close() }. onClose runs once, however it closed. dim: false leaves the
// screen behind it undimmed (tools whose effect should be seen while adjusting them).
export function openSheet({ title, html, dim = true, onClose = () => {} }) {
  const back = document.createElement('div');
  back.className = `sheet-back${dim ? '' : ' clear'}`;
  back.innerHTML = `<div class="sheet glass" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="sheet-grab" aria-hidden="true"></div>
    <header class="sheet-head"><h2 class="section-title">${esc(title)}</h2><button class="linkish" data-close>完成</button></header>
    <div class="sheet-body">${html}</div></div>`;
  document.body.append(back);
  void back.offsetWidth; back.classList.add('open');
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    back.classList.remove('open');
    setTimeout(() => back.remove(), 280);
    onClose();
  };
  // A link inside (a knowledge card) leaves for its page: the router opens it, the sheet goes.
  back.addEventListener('click', (e) => { if (e.target === back || e.target.closest('[data-close], a[href]')) close(); });
  return { el: back.querySelector('.sheet-body'), close };
}
