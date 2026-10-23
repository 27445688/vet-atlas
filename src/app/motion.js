// The math behind the app's motion, without a DOM (router.js and shell code draw it): where the
// page beneath sits while the top one is swiped away, whether a released drag finishes, how long the
// rest of the way takes, and where the Dock's lens goes under a finger.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// A pushed page covers the one beneath, which waits 30% to the left, dimmed. ms: a full push or pop.
export const PAGE = { cover: 0.3, ms: 420 };

// The page beneath while the top one is dragged dx px to the right (of width px): back from -30% to 0,
// and the black layer that dims it from its full opacity (alpha) to none.
export const coveredX = (dx, width) => -PAGE.cover * width * (1 - clamp(dx / width, 0, 1)) + 0;
export const dimAt = (dx, width, alpha) => Math.round(alpha * (1 - clamp(dx / width, 0, 1)) * 1000) / 1000;

// Does a released drag of `distance` (of `size`) finish? Past 40%, or flicked onward; never when
// flicked back. velocity: px/ms, positive onward.
export function finishes(distance, size, velocity) {
  if (velocity < -0.3) return false;
  return distance > size * 0.4 || (velocity > 0.45 && distance > 16);
}

// px/ms over the last 100 ms of samples [{ x, t }] (the finger's recent positions).
export function velocity(samples) {
  if (samples.length < 2) return 0;
  const last = samples.at(-1), first = samples.find((s) => last.t - s.t <= 100) ?? samples[0];
  return last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0;
}

// How long the rest of the way takes: the full time scaled by the distance left, faster after a
// flick (keeping the finger's speed), never under 160 ms so it still reads as motion.
export function remainingMs(distance, size, velocity, full = PAGE.ms) {
  const scaled = full * clamp(distance / size, 0, 1);
  const flung = velocity > 0.05 ? (distance / velocity) * 1.5 : Infinity;
  return Math.round(Math.max(160, Math.min(scaled, flung)));
}

// The Dock: n equal slots of slotW px after `pad` px. Which slot is under x (px from the Dock's left),
// and where the lens goes (px from the first slot) so that it is centred on the finger but stays
// over the slots.
export const slotAt = (x, pad, slotW, n) => clamp(Math.floor((x - pad) / slotW), 0, n - 1);
export const lensX = (x, pad, slotW, n) => clamp(x - pad - slotW / 2, 0, (n - 1) * slotW);

// What a swipe from the left edge does: closes 病例助手 when it is open ('close'), goes back when there
// is a page to go back to ('back'), or nothing — also when the touch started on a control that has its
// own drag (the Dock, a segmented control, a slider).
export function edgeSwipe({ x, edge, depth, overlay, onControl }) {
  if (onControl || x > edge) return null;
  if (overlay) return 'close';
  return depth > 1 ? 'back' : null;
}

// Work done while the visitor isn't touching (warming pages up): quiet when the last touch was at least
// `ms` before now.
export const quiet = (lastTouch, now, ms) => now - lastTouch >= ms;

// Runs f once the coming frame has been put on screen (a frame callback, then a task after it), so the
// work in f lands after that frame. Without frames (the app in the background) it runs after 100 ms.
export function afterFrame(f, { raf = (cb) => requestAnimationFrame(cb), later = (cb, ms) => setTimeout(cb, ms), cancel = (id) => clearTimeout(id) } = {}) {
  let done = false;
  const go = () => { if (!done) { done = true; f(); } };
  const fallback = later(go, 100);
  raf(() => later(() => { cancel(fallback); go(); }, 0));
}
