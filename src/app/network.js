// 离线 means the phone itself has no network, as iOS reports it, not that one request failed: on a
// shaky connection a background refresh can fail while everything on screen is fine (src/kb.js keeps
// the cached copy quietly), and a page with nothing cached says so itself, with 重试.
export const isOffline = (nav) => nav?.onLine === false;

// Calls show(offline) now, whenever iOS reports a change, and on coming back to the foreground.
export function watchNetwork(show, win = globalThis) {
  const check = () => show(isOffline(win.navigator));
  win.addEventListener?.('online', check);
  win.addEventListener?.('offline', check);
  win.document?.addEventListener?.('visibilitychange', check);
  check();
}
