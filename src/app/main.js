// The iOS app: theme and text size, where the data comes from, the frame and the router.
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import './styles/base.css';
import './styles/shell.css';
import './styles/today.css';
import './styles/settings.css';
import './styles/content.css';
import './styles/reference.css';
import './styles/atlas.css';
import './styles/ask.css';
import './styles/cases.css';
import './styles/search.css';
import './styles/glass.css';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { applyTheme, fontScale, loadThemePref } from './theme.js';
import { configureApi, kb } from '../kb.js';
import { configureChatStorage } from '../ai/session.js';
import { createCache } from './cache.js';
import * as keys from './keys.js';
import { buildShell } from './shell.js';
import { watchNetwork } from './network.js';
import { watchKeyboard } from './keyboard.js';
import { startRouter } from './router.js';
import { PAGE } from './motion.js';
import { configureCharts } from '../chart-queue.js';
import { recordVisit, loadRecent, saveRecent } from './recent.js';
import { parsePath, entryOf } from '../pages.js';
import { myCases } from './my-cases.js';
import { aiConfig } from '../ai/client.js';

/* global __API_BASE__ */
const store = globalThis.localStorage;

// Light or dark: the visitor's choice (设置), else the system's, following it when it changes. On the
// phone the status bar's text follows (light text on dark).
const statusBar = (theme) => { if (Capacitor.isNativePlatform()) StatusBar.setStyle({ style: theme === 'dark' ? Style.Dark : Style.Light }).catch(() => {}); };
export function setupTheme() {
  const apply = () => applyTheme(loadThemePref(store));
  globalThis.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', apply);
  globalThis.addEventListener?.('va-theme', () => statusBar(document.documentElement.dataset.theme)); // applyTheme announces every change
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
// AI requests carry the visitor's own key for the chosen provider (设置); the app never uses the server's.
configureApi({ base: __API_BASE__, cache: createCache(store), aiKey: keys.get });
configureCharts({ delay: PAGE.ms + 40, fade: true }); // charts appear after the page has slid in, one per frame, faded in
setTimeout(() => import('../charts.js').then((m) => m.warmCharts()).catch(() => {}), 2500); // ECharts' one-time set-up, while idle
// A question handed to 病例助手 (search → 问 AI) waits in localStorage; each conversation is a case of
// 病例历史 (its own storage, case-store.js), read at start (the bin's expired cases go then) and
// written out whenever the app goes to the background.
configureChatStorage(() => store);
const cases = myCases();
document.addEventListener('visibilitychange', () => { if (document.hidden) cases.flush(); });
aiConfig().then((c) => cases.useLabels(c.catalog)).catch(() => {}); // the models' names, for cases saved before they were known

// Screens, one per page of src/pages.js plus 设置.
const ROUTES = {
  '/': () => import('./views/today.js'), '/settings': () => import('./views/settings.js'), '/anatomy': () => import('./views/atlas.js'), '/diseases': () => import('./views/diseases.js'), '/disease': () => import('./views/disease.js'),
  '/reference': () => import('./views/reference.js'), '/data': () => import('./views/data.js'),
  '/sources': () => import('./views/pages.js').then((m) => m.sources), '/guides': () => import('./views/pages.js').then((m) => m.guides), '/topic': () => import('./views/pages.js').then((m) => m.topic), '/ask': () => import('./views/ask.js'),
  // 病例历史: a new page object each time (the history can be open in 今天 and over 病例助手 at once)
  '/cases': () => import('./views/cases.js').then((m) => m.historyView()), '/folder': () => import('./views/cases.js').then((m) => m.folderView()), '/trash': () => import('./views/cases.js').then((m) => m.trashView()),
};

// 最近看过: every entry page opened (a disease, a structure, a guide, a 速查 block).
function visited(url) {
  const r = parsePath(...url.split(/(?=\?)/));
  const ref = entryOf(r) ?? (r.path === '/reference' && r.params.get('to') ? { type: 'reference', id: r.params.get('to') } : null);
  const e = ref && kb.get(ref.id);
  if (!e || e.type !== ref.type) return;
  saveRecent(store, recordVisit(loadRecent(store), { id: e.id, type: e.type, name: e.name }));
}

const shell = buildShell(document.getElementById('app'));
watchNetwork((off) => { shell.querySelector('.offline-banner').hidden = !off; });
watchKeyboard();
// Built once off screen while idle, so their first visit opens at once: the data page, and a disease
// (every disease page shares one layout).
const warm = () => ['/data', ...(kb.all('disease')[0] ? [`/disease/${kb.all('disease')[0].id}`] : [])];
export const router = startRouter({ shell, routes: ROUTES, onShow: (url) => visited(url), warm });
