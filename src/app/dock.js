// The Dock: tap a tab, or press and drag along it (lens.js); a tap on the tab on screen goes back to
// its first page.
import { lensSelect } from './lens.js';

export function createDock(el, { onSelect }) {
  const sel = lensSelect(el, { pad: 6, attr: 'aria-current', repeatTap: true, onPick: onSelect });
  return { setActive: (tab) => sel.set(tab) };
}
