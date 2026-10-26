// 病例历史's rows: swipe left to show their buttons (归档, 删除…), long-press for the rest, tap to
// open. A swipe decides its direction after 8 pt: clearly sideways is the row's, otherwise the page
// scrolls; a touch that starts at the screen's left edge is always the page's back swipe (router.js).
// Let go past half the buttons (or flicked left) and the row stays open; touching anything else, or
// tapping the open row, closes it. The buttons stay put and show only the part the row has uncovered
// (a clip that follows the row's edge, same time, same curve): closed, they are clipped away whole, so
// nothing is left to flash at the card's corner as the row shuts.
// Markup: .swipe > .swipe-acts (buttons with data-swipe) + .swipe-face.
import { velocity } from './motion.js';

export const EDGE_ZONE = 28, SLOP = 8, LONG_PRESS = 480;

// → 'h' (the row's), 'v' (a scroll) or null (not yet, or the edge swipe's).
export function rowGesture(dx, dy, x0) {
  if (x0 <= EDGE_ZONE || Math.hypot(dx, dy) < SLOP) return null;
  return Math.abs(dx) > 1.2 * Math.abs(dy) ? 'h' : 'v';
}
// dist: how far left the row is; width: its buttons'; v: px/ms (negative: moving left).
export const swipeOpens = ({ dist, width, v }) => (v < -0.3 ? true : v > 0.3 ? false : dist > width / 2);
// Where the row is for the finger at x: it follows up to its buttons, then gives way slowly; not right.
export const rubber = (x, max) => (x >= 0 ? 0 : x >= -max ? x : -max + (x + max) * 0.25);

// onTap(row), onAction(row, name), onLongPress(row); enabled(): swipes and long-presses allowed (not
// while choosing rows). → { close(), destroy() }
export function bindSwipeRows(root, { onTap = () => {}, onAction = () => {}, onLongPress = () => {}, enabled = () => true }) {
  let g = null, open = null, swallow = false;
  const face = (row) => row.querySelector('.swipe-face');
  const place = (row, x, animate) => {
    const f = face(row), acts = row.querySelector('.swipe-acts');
    if (!f) return;
    const width = acts?.offsetWidth ?? 0;
    for (const el of [f, acts]) if (el) el.style.transition = animate ? '' : 'none';
    f.style.transform = x ? `translate3d(${x}px,0,0)` : '';
    if (acts) acts.style.clipPath = x ? `inset(0 0 0 ${Math.max(0, width + x)}px)` : '';
    row.classList.toggle('opened', x < 0);
  };
  const close = () => { if (open) { place(open, 0, true); open = null; } };

  const start = (e) => {
    const row = e.target.closest?.('.swipe');
    if (open && open !== row) { close(); swallow = true; return; } // that touch only closes the open row
    swallow = false;
    if (e.touches.length !== 1 || !row || e.target.closest('[data-swipe]')) return;
    const t = e.touches[0], acts = row.querySelector('.swipe-acts');
    g = { row, x0: t.clientX, y0: t.clientY, kind: null, x: 0, base: open === row ? -acts.offsetWidth : 0, width: acts?.offsetWidth ?? 0, samples: [{ x: t.clientX, t: e.timeStamp }] };
    if (enabled()) g.timer = setTimeout(() => { if (g && !g.kind) { g.kind = 'long'; swallow = true; close(); onLongPress(row); } }, LONG_PRESS);
  };
  const move = (e) => {
    if (!g) return;
    const t = e.touches[0], dx = t.clientX - g.x0, dy = t.clientY - g.y0;
    if (!g.kind) {
      g.kind = rowGesture(dx, dy, g.x0);
      if (!g.kind) return;
      clearTimeout(g.timer);
      if (g.kind === 'v' || !enabled() || !g.width) { if (g.kind === 'v') close(); g = null; return; }
    }
    if (g.kind !== 'h') return;
    e.preventDefault();
    g.row.classList.add('swiping'); // not grey under the finger while it moves
    g.x = rubber(g.base + dx, g.width);
    g.samples.push({ x: t.clientX, t: e.timeStamp });
    if (g.samples.length > 8) g.samples.shift();
    place(g.row, g.x, false);
  };
  const end = () => {
    if (!g) return;
    clearTimeout(g.timer);
    const d = g;
    g = null;
    d.row.classList.remove('swiping');
    if (d.kind !== 'h') return;
    swallow = true;
    const opens = swipeOpens({ dist: -d.x, width: d.width, v: velocity(d.samples) });
    if (open && open !== d.row) close();
    place(d.row, opens ? -d.width : 0, true);
    open = opens ? d.row : null;
  };
  const click = (e) => {
    const row = e.target.closest?.('.swipe');
    if (swallow) { swallow = false; e.preventDefault(); e.stopPropagation(); return; }
    if (!row || !root.contains(row)) return;
    e.preventDefault(); e.stopPropagation();
    const act = e.target.closest('[data-swipe]');
    if (act) { close(); onAction(row, act.dataset.swipe); return; }
    if (open === row) { close(); return; }
    onTap(row);
  };
  // A touch anywhere else on screen (the bar, the search field) closes the open row too.
  const outside = (e) => { if (open && !open.contains(e.target)) close(); };

  root.addEventListener('touchstart', start, { passive: true });
  root.addEventListener('touchmove', move, { passive: false });
  root.addEventListener('touchend', end);
  root.addEventListener('touchcancel', end);
  root.addEventListener('click', click, true);
  document.addEventListener('touchstart', outside, { passive: true, capture: true });
  return {
    close,
    // A finger on a row, or a row open: the list shouldn't be redrawn under it now.
    busy: () => !!g || !!open,
    destroy() {
      root.removeEventListener('touchstart', start); root.removeEventListener('touchmove', move); root.removeEventListener('touchend', end);
      root.removeEventListener('touchcancel', end); root.removeEventListener('click', click, true);
      document.removeEventListener('touchstart', outside, { capture: true });
    },
  };
}
