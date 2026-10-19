// Motion helpers. Everything degrades to "just show it" when motion is reduced or APIs are missing.
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const canReveal = 'IntersectionObserver' in window && !reducedMotion();
if (canReveal) document.documentElement.classList.add('reveal-on');

let io = null;
function observer() {
  io ||= new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('in');
      io.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
  return io;
}

// A new page: elements of the old one that never scrolled into view are released (the observer
// would otherwise keep the detached page alive).
export function forgetReveals() { io?.disconnect(); io = null; }

// Elements marked [data-reveal] fade up when they enter the viewport; siblings get a stagger via --i.
export function reveal(root) {
  const els = root.querySelectorAll('[data-reveal]');
  if (!canReveal) { els.forEach((el) => el.classList.add('in')); return; }
  els.forEach((el) => observer().observe(el));
}

export function countUp(root) {
  root.querySelectorAll('[data-count]').forEach((el) => {
    const end = Number(el.dataset.count);
    const dec = Number(el.dataset.dec || 0);
    const fmt = (v) => (dec ? v.toFixed(dec) : Math.round(v).toLocaleString());
    if (reducedMotion() || !Number.isFinite(end)) { el.textContent = fmt(end) + (el.dataset.suffix || ''); return; }
    const t0 = performance.now(), dur = 1100;
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - t, 3);
      el.textContent = fmt(end * e) + (el.dataset.suffix || '');
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

// Images fade in once decoded; broken images collapse quietly.
export function imgFade(root) {
  root.querySelectorAll('img.img-fade').forEach((img) => {
    const ok = () => img.classList.add('ok');
    if (img.complete && img.naturalWidth) ok();
    else { img.addEventListener('load', ok, { once: true }); img.addEventListener('error', () => { img.style.visibility = 'hidden'; }, { once: true }); }
  });
}

export function enhance(root) { reveal(root); countUp(root); imgFade(root); }

// Stagger index helper for templates.
export const ri = (i) => `data-reveal style="--i:${Math.min(i, 8)}"`;
