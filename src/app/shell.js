// The app's frame: one layer per Dock tab, the overlay for 病例助手, the floating Dock (今天 · 3D ·
// 疾病 · 速查), the orb that opens 病例助手 and the offline note.
import { icon, PAW } from '../util.js';

const DOCK = [['today', 'home', '今天'], ['atlas', 'cube', '3D'], ['diseases', 'book', '疾病'], ['reference', 'clip', '速查']];

// The frame's markup. The orb carries the app's own mark, the paw, in the text colour (black on light,
// white on dark); the Dock's lens marks the tab on screen and follows a finger dragged along it.
export const shellHTML = () => `<div class="app">
    <div class="offline-banner" role="status" hidden>离线，显示上次的内容</div>
    <div class="tabs">${DOCK.map(([t]) => `<div class="tab-layer" data-tab="${t}" hidden></div>`).join('')}</div>
    <div class="overlay-layer" hidden></div>
    <nav class="dock lg" aria-label="主导航" style="--lens-x:0%"><span class="dock-lens" aria-hidden="true"></span>${DOCK.map(([t, ic, name]) => `<button type="button" data-tab="${t}" data-v="${t}">${icon(ic)}<span>${name}</span></button>`).join('')}</nav>
    <button class="orb lg" aria-label="病例助手">${PAW}</button>
  </div>`;

export function buildShell(root) {
  root.innerHTML = shellHTML();
  return root.querySelector('.app');
}
