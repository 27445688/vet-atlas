// The iOS app: theme and text size, where the data comes from, then the shell (Task 6).
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import './styles/base.css';
import { applyTheme, fontScale, loadThemePref } from './theme.js';
import { configureApi } from '../kb.js';
import { configureChatStorage } from '../ai/session.js';
import { createCache } from './cache.js';

/* global __API_BASE__ */
const store = globalThis.localStorage;

// Light or dark: the visitor's choice (设置), else the system's, following it when it changes.
export function setupTheme() {
  const apply = () => applyTheme(loadThemePref(store));
  globalThis.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', apply);
  return apply();
}

// Dynamic Type: iOS reports the body size the visitor chose; the app's rem sizes follow it.
export function setupTextSize() {
  if (!globalThis.CSS?.supports?.('font', '-apple-system-body')) return 1;
  const probe = document.createElement('span');
  probe.style.cssText = 'font: -apple-system-body; position: absolute; visibility: hidden';
  probe.textContent = 'x';
  document.body.append(probe);
  const scale = fontScale(parseFloat(getComputedStyle(probe).fontSize));
  probe.remove();
  document.documentElement.style.fontSize = `${16 * scale}px`;
  return scale;
}

setupTheme();
setupTextSize();
configureApi({ base: __API_BASE__, cache: createCache(store) });
// The conversation of 病例助手 stays across launches (the website keeps it for the tab only).
configureChatStorage(() => store);
