// The keyboard. Capacitor's Keyboard plugin only reports it (capacitor.config: resize "none"): resizing
// the web view natively waits for the keyboard's whole animation plus 0.2 s, so the box one types in
// sat under the keyboard and then jumped up. The page moves with the keyboard instead, by transform,
// on its duration and curve (base.css --t-kb, --ease-kb):
// - 病例助手: the box rises with the keyboard, the conversation as far as it must to stay above it, and
//   it can then scroll all the way up past the box (--kb-room);
// - any other page or sheet gets the keyboard's height as room at its end (--kb), and a field the
//   keyboard would cover scrolls into view.

// How far the box rises: the keyboard's height less the strip the box already keeps for the home
// indicator (which the keyboard covers).
export const keyboardLift = (height, safeBottom) => Math.max(0, Math.round(height - safeBottom));
// How far the conversation goes up with the box (rising by lift, its top at barTop): as far as its end
// would otherwise be under the box, never more than the box moves.
export const conversationShift = ({ lift, end, barTop }) => Math.min(Math.max(lift, 0), Math.max(0, Math.round(end - (barTop - lift))));

const safeBottom = (doc) => {
  const p = doc.createElement('div');
  p.style.cssText = 'position:fixed;visibility:hidden;padding-bottom:var(--safe-b)';
  doc.body.append(p);
  const v = parseFloat(getComputedStyle(p).paddingBottom) || 0;
  p.remove();
  return v;
};

// The vertical offset in a computed transform ('none', matrix(…) or matrix3d(…)).
export function matrixY(m) {
  const v = /^matrix(3d)?\(([^)]*)\)$/.exec(m ?? '')?.[2]?.split(',').map(Number);
  return v ? (v.length === 16 ? v[13] : v[5]) || 0 : 0;
}
const shiftOf = (el) => matrixY(getComputedStyle(el).transform);

// 病例助手's box to `to` px up (from `from`). It starts from where the box and the conversation are on
// screen right now, partway through the last move when the keyboard changes its height while still
// rising (the candidate bar comes up), so nothing jumps. The scroll the conversation needs happens at
// once and is hidden by a transform the same size (FLIP); then both transforms ease to their places.
export function moveBox(bar, from, to) {
  if (!bar?.isConnected || from === to) return;
  const page = bar.closest('.page'), body = bar.closest('.page-body'), host = bar.parentElement;
  const bodyNow = shiftOf(body), barNow = shiftOf(bar), rise = to + bodyNow + barNow;
  let need = 0;
  if (rise > 0) {
    const ends = [...host.children].filter((c) => c !== bar && c.offsetParent && c.lastElementChild).map((c) => c.lastElementChild.getBoundingClientRect().bottom);
    need = conversationShift({ lift: rise, end: Math.max(0, ...ends), barTop: bar.getBoundingClientRect().top });
  }
  page.classList.remove('kb-anim');
  host.style.setProperty('--kb-room', `${to}px`);
  const top = page.scrollTop;
  if (need) page.scrollTop = top + need;
  const d = page.scrollTop - top; // the content went up by d (down, when the room shrank under it)
  body.style.transform = bodyNow + d ? `translate3d(0,${bodyNow + d}px,0)` : '';
  bar.style.transform = `translate3d(0,${barNow - d}px,0)`;
  void page.offsetHeight;
  page.classList.add('kb-anim');
  body.style.transform = '';
  bar.style.transform = to ? `translate3d(0,${-to}px,0)` : '';
}

const FIELD = 'input, textarea, select, [contenteditable="true"]';
const HIDE_WAIT = 180; // ms: how long a hide may be undone by the keyboard coming straight back
// A field the keyboard would cover (a key in 设置, a search) scrolls into the middle of the screen.
function reveal(doc, height) {
  const el = doc.activeElement;
  if (!el?.matches?.(FIELD) || el.closest('.composer')) return;
  if (el.getBoundingClientRect().bottom > (doc.defaultView?.innerHeight ?? 0) - height - 12) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

export function watchKeyboard({ win = globalThis, doc = win.document } = {}) {
  let lifted = 0, bar = null;
  const to = (height) => {
    const lift = height ? keyboardLift(height, safeBottom(doc)) : 0;
    doc.documentElement.style.setProperty('--kb', `${lift}px`);
    // Going down, the box it lifted comes down with it, even when its page is closing (返回 hides the
    // keyboard); going up, the box of the 病例助手 on screen.
    if (lift > lifted || !bar) bar = doc.querySelector('.overlay-layer .page:not(.leaving) .composer');
    moveBox(bar, lifted, lift);
    lifted = lift;
    if (!lift) bar = null;
    if (lift) reveal(doc, height);
  };
  const inBox = (el) => !!el?.matches?.(FIELD) && !!el.closest?.('.composer');
  let shown = 0, hiding = 0; // shown: the keyboard's height while the plugin says it is up
  win.addEventListener?.('keyboardWillShow', (e) => { clearTimeout(hiding); hiding = 0; shown = e.keyboardHeight || 0; to(shown); });
  // With the focus still in the box, a hide may be undone at once: closing the photo button's menu, iOS
  // drops the keyboard and raises it again within ~150 ms. The box waits that long rather than falling
  // and coming back; a keyboard that stays down (the photo library opened) takes the box down after.
  win.addEventListener?.('keyboardWillHide', () => {
    shown = 0;
    clearTimeout(hiding);
    if (inBox(doc.activeElement)) hiding = setTimeout(() => { hiding = 0; if (!shown) to(0); }, HIDE_WAIT);
    else to(0);
  });
  // Leaving the box for something that isn't a field (发送, a pill, 返回) closes the keyboard, which
  // starts down at once: the box goes with it then, not when the plugin's event arrives (a frame or
  // two later, and the two would part). Decided once the tap is over: a tap that puts the focus
  // straight back (an example question filled in) leaves the keyboard up, and the box with it.
  doc.addEventListener?.('focusout', (e) => {
    if (!lifted || !e.target?.closest?.('.composer') || e.relatedTarget?.matches?.(FIELD)) return;
    setTimeout(() => { if (lifted && !inBox(doc.activeElement)) to(0); }, 0);
  });
  // Back in the box while the keyboard never went down (iOS sends no keyboardWillShow then): the box
  // goes back above it.
  doc.addEventListener?.('focusin', (e) => { if (shown && !lifted && inBox(e.target)) to(shown); });
}
