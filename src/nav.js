// Moving between pages without reloading. Links (main.js) and code (charts, search) call navigate();
// the router registers itself with onNavigate. A page that only records its own state in the address
// (the 3D model shown, 病例助手) calls replaceURL, so the router knows that address is the page on screen.
let handler = () => {}, replaced = () => {};
let shown = null;

const here = () => `${location.pathname}${location.search}`;
export const onNavigate = (fn) => { handler = fn; };
// Told when a page replaced its own address (the router updates the canonical link).
export const onReplace = (fn) => { replaced = fn; };
// Called by the router whenever it shows the address now in the bar.
export const routed = () => { shown = here(); };
// After back/forward: is the page on screen still the one this address names (only the #fragment changed)?
export const isShown = () => shown === here();

// force: route again even when the address doesn't change (a question handed to 病例助手 while it is open).
export function navigate(href, { force = false } = {}) {
  const url = new URL(href, location.href), to = url.pathname + url.search + url.hash;
  if (to !== here() + location.hash) history.pushState(null, '', to);
  else if (!force) return;
  handler();
}
export function replaceURL(href) {
  history.replaceState(history.state, '', href);
  shown = here();
  replaced();
}
