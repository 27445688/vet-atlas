// The iOS app's navigation model (no DOM): four Dock tabs, each with its own stack of pages, and
// 病例助手 as an overlay above them, with 病例历史's pages pushed onto it while it is open. Addresses
// are the website's (/disease/gdv, /anatomy?s=heart) plus 设置 and 病例历史 (/cases, /folder/<id>, /trash).
import { parsePath } from '../pages.js';

export const TABS = ['today', 'atlas', 'diseases', 'reference'];
export const ROOT = { today: '/', atlas: '/anatomy', diseases: '/diseases', reference: '/reference' };
const TAB_OF = {
  '/': 'today', '/settings': 'today', '/anatomy': 'atlas', '/diseases': 'diseases', '/disease': 'diseases',
  '/reference': 'reference', '/data': 'reference', '/sources': 'reference', '/guides': 'reference', '/topic': 'reference', '/ask': 'overlay',
  '/cases': 'today', '/folder': 'today', '/trash': 'today',
};
// Pages that open over 病例助手 while it is open (its 病例历史 button), and in 今天 otherwise.
const OVER_ASK = new Set(['/cases', '/folder', '/trash']);
export const tabOf = (path) => TAB_OF[path] ?? null;
// Addresses the app opens itself: the website's pages and 设置.
export const isAppPath = (pathname) => tabOf(parsePath(pathname).path) !== null;

const pathOf = (url) => parsePath(...String(url).split(/(?=\?)/)).path;
// The 3D atlas is one page whose query names what it shows; other roots are their bare address.
const isRoot = (url, tab) => (tab === 'atlas' ? pathOf(url) === ROOT.atlas : url === ROOT[tab]);

export function createTabs() {
  const stacks = Object.fromEntries(TABS.map((t) => [t, [ROOT[t]]]));
  let active = 'today', overlay = []; // 病例助手, then what was pushed onto it
  const top = (t) => stacks[t].at(-1);
  return {
    get active() { return active; },
    get overlay() { return overlay[0] ?? null; },
    stack: (t) => [...(t === 'overlay' ? overlay : stacks[t])],
    current: (t) => (t ? top(t) : overlay.at(-1) ?? top(active)),
    // A link or a search result: → { tab, action: 'push' | 'switch' | 'root' | 'overlay' | 'none' };
    // tab 'overlay' when it goes onto 病例助手.
    open(url) {
      const path = pathOf(url), t0 = tabOf(path);
      if (t0 === 'overlay') { overlay = [url]; return { tab: active, action: 'overlay' }; }
      if (overlay.length && OVER_ASK.has(path)) {
        if (overlay.at(-1) === url) return { tab: 'overlay', action: 'none' };
        overlay.push(url);
        return { tab: 'overlay', action: 'push' };
      }
      overlay = [];
      const t = t0 ?? active, switched = t !== active;
      active = t;
      if (isRoot(url, t)) { stacks[t] = [url]; return { tab: t, action: switched ? 'switch' : 'root' }; }
      if (top(t) === url) return { tab: t, action: switched ? 'switch' : 'none' };
      stacks[t].push(url);
      return { tab: t, action: switched ? 'switch' : 'push' };
    },
    // A Dock button: another tab keeps its stack; the current one goes back to its root.
    select(t) {
      overlay = [];
      if (t !== active) { active = t; return { tab: t, action: 'switch' }; }
      stacks[t] = [stacks[t][0]];
      return { tab: t, action: 'root' };
    },
    // ‹ 返回 or the edge swipe: → { tab, url, action: 'pop' | 'close-overlay' }, or null on a root page.
    back() {
      if (overlay.length > 1) { overlay.pop(); return { tab: 'overlay', url: overlay.at(-1), action: 'pop' }; }
      if (overlay.length) { overlay = []; return { tab: active, url: top(active), action: 'close-overlay' }; }
      if (stacks[active].length < 2) return null;
      stacks[active].pop();
      return { tab: active, url: top(active), action: 'pop' };
    },
    // The page on screen recorded its own state in the address (the 3D model, ?to=).
    replace(url) {
      if (overlay.length) { overlay[overlay.length - 1] = url; return; }
      stacks[active][stacks[active].length - 1] = url;
    },
  };
}
