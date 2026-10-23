// A sheet that slides up from the bottom (iOS style) over a dimmed screen: a pick list, the 3D tools,
// the sources of an answer. Closes on 完成, on the dimmed area, by dragging its top down, or by its
// owner. It moves by transform only (and has no blur, which would be redrawn on every frame).
import { esc } from '../util.js';
import { finishes, velocity, remainingMs } from './motion.js';

const LEAVE = 360; // ms: the slide out and then removal

// → { el (the sheet's body), close() }. onClose runs once, however it closed. dim: false leaves the
// screen behind it undimmed (tools whose effect should be seen while adjusting them).
export function openSheet({ title, html, dim = true, onClose = () => {} }) {
  const back = document.createElement('div');
  back.className = `sheet-back${dim ? '' : ' clear'}`;
  back.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="sheet-top"><div class="sheet-grab" aria-hidden="true"></div>
    <header class="sheet-head"><h2 class="section-title">${esc(title)}</h2><button class="linkish" data-close>完成</button></header></div>
    <div class="sheet-body">${html}</div></div>`;
  document.body.append(back);
  const sheet = back.querySelector('.sheet');
  void back.offsetWidth; back.classList.add('open');
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    back.classList.remove('open');
    setTimeout(() => back.remove(), LEAVE);
    onClose();
  };
  // A link inside (a knowledge card) leaves for its page: the router opens it, the sheet goes.
  back.addEventListener('click', (e) => { if (e.target === back || e.target.closest('[data-close], a[href]')) close(); });

  // Drag the top (the grab handle and the title) down: it follows the finger; on release it goes or
  // springs back, at the finger's speed.
  const top = sheet.querySelector('.sheet-top');
  let drag = null, frame = 0;
  const paint = () => { frame = 0; if (drag?.moved) sheet.style.transform = `translate3d(0,${drag.dy}px,0)`; };
  top.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.target.closest('button')) return;
    drag = { id: e.pointerId, y0: e.clientY, dy: 0, moved: false, h: sheet.offsetHeight, samples: [{ x: e.clientY, t: e.timeStamp }] };
  });
  top.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.dy = Math.max(0, e.clientY - drag.y0);
    drag.samples.push({ x: e.clientY, t: e.timeStamp });
    if (drag.samples.length > 8) drag.samples.shift();
    if (!drag.moved && drag.dy > 6) {
      drag.moved = true; sheet.style.transition = 'none';
      try { top.setPointerCapture(e.pointerId); } catch { /* not a live pointer */ }
    }
    if (drag.moved && !frame) frame = requestAnimationFrame(paint);
  });
  const release = (e) => {
    const d = drag;
    if (!d || e.pointerId !== d.id) return;
    drag = null;
    if (frame) { cancelAnimationFrame(frame); frame = 0; }
    if (!d.moved) return;
    const v = velocity(d.samples), go = e.type === 'pointerup' && finishes(d.dy, d.h * 0.6, v);
    const ms = remainingMs(go ? d.h - d.dy : d.dy, d.h, go ? v : 0);
    sheet.style.transition = `transform ${ms}ms var(--ease-page)`;
    sheet.style.transform = '';
    if (go) close();
    setTimeout(() => { sheet.style.transition = ''; }, ms + 40);
  };
  top.addEventListener('pointerup', release);
  top.addEventListener('pointercancel', release);
  return { el: back.querySelector('.sheet-body'), close };
}
