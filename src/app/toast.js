// A line at the bottom after a change in 病例历史 (归档, 删除, 恢复…), with 撤销, for about 4 s.
// One at a time: a new one replaces the one on screen.
import { esc } from '../util.js';

let current = null;
export function showToast(text, { action = '', onAction = () => {}, ms = 4000 } = {}) {
  current?.close();
  const el = document.createElement('div');
  el.className = 'toast lg';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(text)}</span>${action ? `<button type="button">${esc(action)}</button>` : ''}`;
  document.body.append(el);
  void el.offsetWidth; // from below, by a transition
  el.classList.add('shown');
  let timer = 0;
  const me = {
    close() {
      clearTimeout(timer);
      if (current === me) current = null;
      el.classList.remove('shown');
      setTimeout(() => el.remove(), 300);
    },
  };
  el.querySelector('button')?.addEventListener('click', () => { me.close(); onAction(); });
  timer = setTimeout(() => me.close(), ms);
  current = me;
  return me;
}
