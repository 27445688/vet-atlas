// Page swaps inside a view transition.
export function transition(doc, swap, { wait = 400 } = {}) {
  // A view transition waits for a rendering step; in a throttled background tab that may never come,
  // so if the swap hasn't happened shortly, skip the animation and swap directly.
  let ran = false;
  const once = () => { if (!ran) { ran = true; swap(); } };
  const vt = doc.startViewTransition(once);
  // `ready` rejects whenever the animation is skipped (quick successive navigations, a hidden tab);
  // the swap itself still happens, so that is not an error.
  vt.ready?.catch(() => {});
  setTimeout(() => { if (!ran) { vt.skipTransition?.(); once(); } }, wait);
}
