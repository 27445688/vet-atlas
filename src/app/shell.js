// The app's frame: one layer per Dock tab, the overlay for 病例助手, the floating Dock (今天 · 3D ·
// 疾病 · 速查), the ✦ orb and the offline note.
import { icon } from '../util.js';

const DOCK = [['today', 'home', '今天'], ['atlas', 'cube', '3D'], ['diseases', 'book', '疾病'], ['reference', 'clip', '速查']];

export function buildShell(root) {
  root.innerHTML = `<div class="app">
    <div class="offline-banner" role="status" hidden>离线，显示上次的内容</div>
    <div class="tabs">${DOCK.map(([t]) => `<div class="tab-layer" data-tab="${t}" hidden></div>`).join('')}</div>
    <div class="overlay-layer" hidden></div>
    <nav class="dock glass" aria-label="主导航">${DOCK.map(([t, ic, name]) => `<button data-tab="${t}">${icon(ic)}<span>${name}</span></button>`).join('')}</nav>
    <button class="orb glass" aria-label="病例助手"><span aria-hidden="true">✦</span></button>
  </div>`;
  return root.querySelector('.app');
}
