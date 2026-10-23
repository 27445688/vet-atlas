// The Dock: tap a tab, or press and drag along the Dock. The lens (the glass marking the tab on
// screen) then grows and follows the finger, the tab under it lights up, and letting go opens it.
// The lens moves by transform only; its position is a CSS variable (a percentage of its own width at
// rest, pixels while dragged).
import { TABS } from './tabs.js';
import { slotAt, lensX } from './motion.js';

const PAD = 6;      // the Dock's padding each side (shell.css .dock)
const START = 8;    // px a finger moves before a press becomes a drag

export function createDock(el, { onSelect }) {
  const buttons = [...el.querySelectorAll('[data-tab]')];
  let active = 0, drag = null, frame = 0, ignoreClick = false;
  const place = (i) => el.style.setProperty('--lens-x', `${i * 100}%`);
  const mark = (i) => buttons.forEach((b, j) => b.classList.toggle('hover', j === i));

  function setActive(tab) {
    active = Math.max(0, TABS.indexOf(tab));
    buttons.forEach((b, j) => {
      b.classList.toggle('on', j === active);
      if (j === active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    if (!drag?.moved) place(active);
  }

  function paint() {
    frame = 0;
    if (!drag?.moved) return;
    const x = drag.x - drag.left;
    el.style.setProperty('--lens-x', `${lensX(x, PAD, drag.slotW, buttons.length)}px`);
    mark(slotAt(x, PAD, drag.slotW, buttons.length));
  }

  el.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    ignoreClick = false;
    const r = el.getBoundingClientRect(); // measured once per press, not on every move
    drag = { id: e.pointerId, x0: e.clientX, x: e.clientX, left: r.left, slotW: (r.width - 2 * PAD) / buttons.length, moved: false };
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
  const end = (e, commit) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (frame) { cancelAnimationFrame(frame); frame = 0; }
    if (!d.moved) return; // a tap: the click opens the tab
    ignoreClick = true;   // the click that may follow a drag
    el.classList.remove('dragging');
    mark(-1);
    const i = slotAt(d.x - d.left, PAD, d.slotW, buttons.length);
    if (!commit) { place(active); return; }
    place(i); // springs from under the finger into the slot
    onSelect(TABS[i]);
  };
  el.addEventListener('pointerup', (e) => end(e, true));
  el.addEventListener('pointercancel', (e) => end(e, false));
  el.addEventListener('click', (e) => {
    if (ignoreClick) { ignoreClick = false; return; }
    const b = e.target.closest('[data-tab]');
    if (b) onSelect(b.dataset.tab);
  });

  return { setActive };
}
