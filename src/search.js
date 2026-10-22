// Global search (⌘K): a modal combobox over /api/search. The first row always hands the text to
// 病例助手; the owner's notes (extras/search-notes.js) replace the results for their two phrases.
import { icon, entryHref, searchResultsHTML, searchOptionId } from './util.js';
import { kb, api } from './kb.js';
import { looksLikeAsk } from './ai/intent.js';
import { hasSavedChat, handOver } from './ai/session.js';
import { navigate } from './nav.js';
import { matchNote, noteHTML, fetchCheer, waitHTML } from './extras/search-notes.js';

const searchRoot = document.getElementById('search-root');
let cancelSearch = () => {}, prevFocus = null;

export const isSearchOpen = () => !!searchRoot.innerHTML;
// While the dialog is open the rest of the page is inert: Tab, Shift+Tab and screen readers stay inside it.
const setInert = (on) => { for (const el of document.body.children) if (el !== searchRoot && el.tagName !== 'SCRIPT') el.inert = on; };
// Every way of closing (Esc, the backdrop, opening a result) ends here, and focus goes back to where it
// was before the dialog opened (when a new page opens, the router then moves it to the content).
export function closeSearch() {
  if (!isSearchOpen()) return;
  cancelSearch(); searchRoot.innerHTML = ''; document.body.style.overflow = ''; setInert(false);
  const back = prevFocus; prevFocus = null;
  if (back?.isConnected) back.focus({ preventScroll: true });
}
// A question for 病例助手 travels in sessionStorage (not the address), so only this site can start one;
// without storage it goes in ?q=, which only fills the box.
function go(href, pending) {
  if (pending && !handOver(pending)) href = `/ask?q=${encodeURIComponent(pending)}`;
  closeSearch();
  navigate(href, { force: true });
}

export function openSearch(initial = '') {
  if (isSearchOpen()) { const box = searchRoot.querySelector('#sd-q'); box.focus(); box.select(); return; } // already open (⌘K again): keep it, and where focus came from
  prevFocus = document.activeElement;
  searchRoot.innerHTML = `<div class="sd-back" role="dialog" aria-modal="true" aria-label="全站搜索"><div class="sd">
    <div class="search-field">${icon('search')}<input type="search" id="sd-q" placeholder="搜索疾病、结构，或描述病例、直接提问…" autocomplete="off" role="combobox" aria-label="搜索疾病、结构，或描述病例" aria-autocomplete="list" aria-expanded="false" aria-controls="sd-res"><button type="button" class="sd-close" aria-label="关闭搜索">${icon('close')}</button></div>
    <div class="sd-res" id="sd-res" role="listbox" aria-label="搜索结果"></div>
    <div class="sd-foot"><span><kbd>↑</kbd><kbd>↓</kbd>选择</span><span><kbd>Enter</kbd>打开</span><span><kbd>Esc</kbd>关闭</span><span class="sd-hint">支持中英文、缩写与症状，多个词用空格分开</span></div></div></div>`;
  document.body.style.overflow = 'hidden';
  setInert(true);
  const back = searchRoot.firstElementChild, q = back.querySelector('#sd-q'), res = back.querySelector('#sd-res');
  let sel = 0, hits = [], seq = 0, timer = 0, shown = null, pendingEnter = false, note = '';
  cancelSearch = () => { ++seq; clearTimeout(timer); pendingEnter = false; }; // closing drops a pending search and Enter
  const open = (h) => go(h.href ?? entryHref(h), h.pending);
  const defaults = () => [...kb.all('reference'), ...kb.all('disease').slice(0, 8)].map((e) => ({ ...e, sub: e.type === 'reference' ? '' : e.en }));
  // The first row hands the text to 病例助手 (/ask); it is preselected when the text reads like a case or question.
  const aiRow = (text) => ({ type: 'ai', href: '/ask', name: text, pending: text });
  const resume = { type: 'ai', href: '/ask', name: '', resume: true };
  // note: a status line under the first row (the search failed); kept while the selection moves.
  const paint = (items, empty = '', n = '') => {
    hits = items; note = n;
    sel = Math.min(sel, Math.max(hits.length - 1, 0));
    q.setAttribute('aria-expanded', String(hits.length > 0));
    if (!hits.length) { q.removeAttribute('aria-activedescendant'); res.innerHTML = empty ? `<div class="sd-empty">${empty}</div>` : ''; return; }
    res.innerHTML = searchResultsHTML(hits, sel, { note });
    q.setAttribute('aria-activedescendant', searchOptionId(sel)); // screen readers announce the selection
    res.querySelector('.sd-item.on')?.scrollIntoView({ block: 'nearest' });
  };
  const draw = (now = false) => {
    const text = q.value.trim();
    if (!text) { clearTimeout(timer); ++seq; shown = ''; paint([...(hasSavedChat() ? [resume] : []), ...defaults()], ''); return; }
    // The owner's notes replace the results; nothing is searched or opened.
    const n = matchNote(text);
    if (n) {
      clearTimeout(timer); ++seq; shown = text; hits = []; sel = 0; pendingEnter = false;
      q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant');
      res.scrollTop = 0;
      if (n.kind !== 'cheer') { res.innerHTML = noteHTML(n); return; }
      // Two fresh paragraphs from the AI each time; this note's own two if the AI can't answer.
      res.innerHTML = waitHTML();
      const mine = seq;
      fetchCheer().then((r) => { if (mine === seq) res.innerHTML = noteHTML({ kind: 'cheer', paragraphs: r ? [r.text, r.extra ?? n.paragraphs[1]] : n.paragraphs }); });
      return;
    }
    const mine = ++seq;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try {
        const j = await api.search(text);
        if (mine !== seq) return;
        const items = j.groups.flatMap((g) => g.items);
        // An entry whose name is exactly the text (猫哮喘, 心脏) wins; otherwise a lookup selects the first
        // entry and a case or question keeps the AI row.
        const exact = items.findIndex((i) => i.exact);
        if (sel === 0 && items.length && (exact >= 0 || !looksLikeAsk(text))) sel = exact >= 0 ? exact + 1 : 1;
        shown = text;
        paint([aiRow(text), ...items], '');
        if (pendingEnter) { pendingEnter = false; if (hits[sel]) open(hits[sel]); }
      } catch (e) { if (mine === seq) { shown = text; paint([aiRow(text)], '', '搜索暂时不可用，可以直接问 AI，或稍后再试。'); if (pendingEnter) { pendingEnter = false; if (looksLikeAsk(text)) open(hits[0]); } } }
    }, now ? 0 : 150);
  };
  q.addEventListener('input', () => { sel = 0; draw(); });
  q.addEventListener('keydown', (e) => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && hits.length) {
      sel = e.key === 'ArrowDown' ? Math.min(sel + 1, hits.length - 1) : Math.max(sel - 1, 0);
      paint(hits, '', note); e.preventDefault();
    }
    if (e.key === 'Enter' && !e.isComposing) { // Enter while the IME is composing only confirms the characters
      e.preventDefault();
      // Results still belong to earlier text (typing or paste within the debounce): search now, then open.
      if (q.value.trim() !== shown) { pendingEnter = true; draw(true); return; }
      if (hits[sel]) open(hits[sel]);
    }
  });
  back.addEventListener('click', (e) => {
    if (e.target.closest('.sd-close')) { closeSearch(); return; }
    const item = e.target.closest('.sd-item');
    if (item) { e.preventDefault(); const h = hits[Number(item.dataset.i)]; if (h) open(h); else go(item.getAttribute('href')); return; }
    if (e.target === back) closeSearch();
  });
  q.value = initial;
  draw();
  q.focus();
}

// The dialog's keys: ⌘K / Ctrl+K and / open it, Esc closes it. True when the key was the dialog's.
export function searchKeys(e) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); return true; }
  if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement?.tagName || '') && !isSearchOpen()) { e.preventDefault(); openSearch(); return true; }
  if (e.key === 'Escape' && isSearchOpen()) { closeSearch(); return true; }
  return false;
}
