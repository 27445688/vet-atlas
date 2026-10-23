// A row of equal choices with a glass lens under the chosen one: the Dock and every segmented control.
// Tap a choice, or press and drag along the row: the lens follows the finger (a little larger, as if
// lifted), the choice under it lights up, and letting go picks it; the lens then springs into place.
// A tap acts when the finger lifts, without waiting for the click that follows. The lens moves by
// transform only (its position is --lens-x: a percentage of its own width at rest, px while dragged).
import { esc } from '../util.js';
import { slotAt, lensX } from './motion.js';

const START = 8;   // px a finger moves before a press becomes a drag
const CLICK = 600; // ms after a handled release during which the click that follows is ignored

// What a release picks (an index, or null for nothing): the choice under the finger, unless it is the
// current one. A drag that comes back changes nothing; a tap on the current choice counts only where
// tapping it again means something (repeatTap: on the Dock it goes back to the tab's first page).
// A tap that removes what is under it (a photo's ×): the next item slides into its place, so a second
// tap right after would remove that one too. Returns ok(now): false within `ms` of the last accepted tap.
export function tapGuard(ms) {
  let last = -Infinity;
  return (now) => { if (now - last < ms) return false; last = now; return true; };
}
export const releasePick = (moved, at, current, repeatTap = false) => (at !== current || (!moved && repeatTap) ? at : null);

// options: [[value, label html]]; the label is markup (it may hold an icon), values are escaped.
export function lensSegHTML({ label, options, value, cls = '' }) {
  const at = Math.max(0, options.findIndex(([v]) => v === value));
  return `<div class="lseg${cls ? ` ${cls}` : ''}" role="radiogroup" aria-label="${esc(label)}" style="--n:${options.length};--lens-x:${at * 100}%"><span class="lseg-lens" aria-hidden="true"></span>${options.map(([v, text], i) => `<button type="button" role="radio" aria-checked="${i === at}"${i === at ? ' class="on"' : ''} data-v="${esc(v)}">${text}</button>`).join('')}</div>`;
}

// el: the row; its direct <button data-v> children are the choices. attr: how the chosen one is marked
// ('aria-checked' for radio groups, 'aria-current' for the Dock). onPick(value) after a choice.
export function lensSelect(el, { pad = 3, attr = 'aria-checked', repeatTap = false, onPick = () => {} } = {}) {
  const buttons = [...el.querySelectorAll(':scope > button')];
  let index = Math.max(0, buttons.findIndex((b) => b.classList.contains('on'))), drag = null, frame = 0, handled = -Infinity;
  const place = (i) => el.style.setProperty('--lens-x', `${i * 100}%`);
  const hover = (i) => buttons.forEach((b, j) => b.classList.toggle('hover', j === i));
  function mark(i) {
    index = i;
    buttons.forEach((b, j) => {
      const on = j === i;
      b.classList.toggle('on', on);
      if (attr !== 'aria-current') b.setAttribute(attr, String(on));
      else if (on) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    if (!drag?.moved) place(i);
  }
  const choose = (i, moved) => {
    const p = i < 0 ? null : releasePick(moved, i, index, repeatTap);
    if (p === null) { place(index); return; }
    mark(p);
    onPick(buttons[p].dataset.v);
  };
  const paint = () => {
    frame = 0;
    if (!drag?.moved) return;
    const x = drag.x - drag.left;
    el.style.setProperty('--lens-x', `${lensX(x, pad, drag.slotW, buttons.length)}px`);
    hover(slotAt(x, pad, drag.slotW, buttons.length));
  };
  const finish = () => {
    drag = null;
    if (frame) { cancelAnimationFrame(frame); frame = 0; }
    el.classList.remove('dragging');
    hover(-1);
  };

  el.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    const r = el.getBoundingClientRect(); // measured once per press, not on every move
    drag = { id: e.pointerId, x0: e.clientX, x: e.clientX, left: r.left, slotW: (r.width - 2 * pad) / buttons.length, moved: false, target: e.target.closest('button') };
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.x = e.clientX;
    if (!drag.moved) {
      if (Math.abs(drag.x - drag.x0) < START) return;
      drag.moved = true;
      el.classList.add('dragging');
      try { el.setPointerCapture(e.pointerId); } catch { /* not a live pointer */ }
    }
    if (!frame) frame = requestAnimationFrame(paint);
  });
  el.addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    finish();
    handled = performance.now();
    choose(d.moved ? slotAt(d.x - d.left, pad, d.slotW, buttons.length) : buttons.indexOf(d.target), d.moved);
  });
  el.addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.id) { finish(); place(index); } });
  // The keyboard (Enter / Space on a choice) arrives as a click alone.
  el.addEventListener('click', (e) => {
    if (performance.now() - handled < CLICK) return;
    const b = e.target.closest('button');
    if (b && buttons.includes(b)) choose(buttons.indexOf(b), false);
  });

  return {
    set(v) { const i = buttons.findIndex((b) => b.dataset.v === v); if (i >= 0 && i !== index) mark(i); },
    get value() { return buttons[index]?.dataset.v; },
  };
}
