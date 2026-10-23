// Light or dark, and the text size the visitor chose in iOS (Dynamic Type).
import { TOKENS } from './tokens.js';

export const THEME_KEY = 'va-theme';
export const THEMES = ['system', 'light', 'dark'];
export const resolveTheme = (pref, systemDark) => (pref === 'light' || pref === 'dark' ? pref : systemDark ? 'dark' : 'light');
export const loadThemePref = (storage) => { try { const v = storage.getItem(THEME_KEY); return THEMES.includes(v) ? v : 'system'; } catch { return 'system'; } };
export const saveThemePref = (storage, pref) => { try { storage.setItem(THEME_KEY, pref); } catch { /* memory only */ } };

// Writes the theme's colours as CSS variables on <html>, plus color-scheme and the theme colour.
// Returns 'light' or 'dark'.
export function applyTheme(pref, { doc = document, systemDark = globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true } = {}) {
  const theme = resolveTheme(pref, systemDark), root = doc.documentElement;
  for (const [k, v] of Object.entries(TOKENS[theme])) root.style.setProperty(`--${k}`, v);
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', TOKENS[theme].bg);
  doc.defaultView?.dispatchEvent?.(new Event('va-theme')); // charts redraw with the new colours (src/charts.js)
  return theme;
}

// The body size iOS reports for Dynamic Type (17 px by default) → the app's scale, kept between 0.85
// and 1.3 so layouts never break.
export const fontScale = (bodyPx) => (Number.isFinite(bodyPx) && bodyPx > 0 ? Math.min(1.3, Math.max(0.85, bodyPx / 17)) : 1);
