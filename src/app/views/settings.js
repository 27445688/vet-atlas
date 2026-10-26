// 设置: the visitor's own AI keys (one per provider), the model asked first, light or dark, what this
// device keeps (最近看过, 病例历史 and its size), and what the app is. Keys are never filled in for the visitor.
import { esc, icon } from '../../util.js';
import { kb, apiURL } from '../../kb.js';
import { aiConfig } from '../../ai/client.js';
import { myCases } from '../my-cases.js';
import { counts } from '../cases.js';
import * as keys from '../keys.js';
import { PROVIDERS_UI, modelsForKeys, defaultModel, loadModelPref, saveModelPref, checkText, saveErrorText, keyNote } from '../settings-model.js';
import { THEMES, loadThemePref, saveThemePref, applyTheme } from '../theme.js';
import { lensSegHTML, lensSelect } from '../lens.js';
import { saveRecent } from '../recent.js';

/* global __APP_VERSION__ */
const VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
const store = () => globalThis.localStorage;
const APPEARANCE = { system: '跟随系统', light: '浅色', dark: '深色' };
const DEV_NOTE = '开发模式：浏览器里没有钥匙串，key 只存在这一页的内存里，刷新就没了。';
const BOUNDARY = '仅供学习，不能代替执业兽医；知识库不提供剂量，AI 回答中的剂量仅供参考。';

export const title = () => '设置';

export async function load() {
  const [status, config, storages] = await Promise.all([keys.status(), aiConfig(), keys.storages()]);
  return { status, catalog: config.catalog ?? [], storages };
}

// Is this key usable? The typed one if there is one, else the saved one.
async function check(provider, typed) {
  const key = typed || await keys.get(provider);
  if (!key) return null;
  try {
    const res = await fetch(apiURL('/api/ai/check'), { method: 'POST', headers: { 'content-type': 'application/json', 'x-ai-key': key }, body: JSON.stringify({ provider }) });
    const j = await res.json().catch(() => null);
    return j && typeof j.ok === 'boolean' ? j : { ok: false, code: res.status === 401 || res.status === 403 ? 'auth' : 'upstream' };
  } catch { return { ok: false, code: 'network' }; }
}

const keyItem = (p, masked, open) => `<div class="key-item${open ? ' open' : ''}" data-p="${p.id}">
    <button class="row" data-act="open" aria-expanded="${open}"><span class="row-main"><b>${esc(p.name)}</b></span><span class="key-state${masked ? ' set' : ''}">${masked ? esc(`已填写 ${masked}`) : '未填写'}</span>${icon('chevron')}</button>
    <div class="key-edit"${open ? '' : ' hidden'}>
      <input class="field" type="password" placeholder="${masked ? '输入新的 key 替换' : '粘贴或输入 key'}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="${esc(p.name)} 的 key">
      <div class="key-acts"><button class="btn sm" data-act="paste">粘贴</button><button class="btn sm" data-act="test">测试连接</button><button class="btn sm primary" data-act="save">保存</button>${masked ? '<button class="btn sm danger" data-act="delete">删除</button>' : ''}</div>
      <p class="key-msg" role="status"></p>
    </div>
  </div>`;

function modelPicker(catalog, status) {
  const models = modelsForKeys(catalog, new Set(Object.keys(status).filter((k) => status[k])));
  if (!models.length) return `<div class="row"><span class="row-main"><span class="sub">${catalog.length ? '填写 key 后可选' : '暂时读不到模型列表'}</span></span></div>`;
  const chosen = defaultModel(loadModelPref(store()), models);
  const groups = PROVIDERS_UI.map((p) => [p, models.filter((m) => m.provider === p.id)]).filter(([, ms]) => ms.length);
  return `<label class="row"><b class="row-lead">提问时先用</b><select class="pick" data-act="model">${groups.map(([p, ms]) => `<optgroup label="${esc(p.name)}">${ms.map((m) => `<option value="${esc(m.id)}"${m.id === chosen ? ' selected' : ''}>${esc(m.label)}</option>`).join('')}</optgroup>`).join('')}</select>${icon('chevron')}</label>`;
}

// 病例历史's row: how many cases, and the room they (and their photos, the bin's too) take. Only
// information: 病例历史 opens from 病例助手's top right.
export const sizeLabel = (bytes) => (bytes < 0.1 * 1048576 ? '不到 0.1 MB' : `${(bytes / 1048576).toFixed(1)} MB`);
const historyRow = (lib, bytes) => `<div class="row"><span class="row-main"><b>病例历史</b><span class="sub">${counts(lib).cases} 个病例 · 占用 ${sizeLabel(bytes)} · 在病例助手右上角打开</span></span></div>`;

function settingsHTML({ status, catalog, open, storages }) {
  const theme = loadThemePref(store()), meta = kb.meta ?? {};
  return `<section class="set-group">
      <h2 class="group-title">大模型 key</h2>
      <div class="list">${PROVIDERS_UI.map((p) => keyItem(p, status[p.id], open === p.id)).join('')}</div>
      <p class="group-note">${keyNote(storages)}</p>
      ${keys.isNative() ? '' : `<p class="group-note warn">${DEV_NOTE}</p>`}
    </section>
    <section class="set-group">
      <h2 class="group-title">默认模型</h2>
      <div class="list">${modelPicker(catalog, status)}</div>
    </section>
    <section class="set-group">
      <h2 class="group-title">外观</h2>
      ${lensSegHTML({ label: '外观', options: THEMES.map((t) => [t, APPEARANCE[t]]), value: theme, cls: 'theme' })}
    </section>
    <section class="set-group">
      <h2 class="group-title">数据</h2>
      <div class="list"><button class="row" data-act="clear-recent"><span class="row-main"><b class="danger-text">清空最近看过</b></span></button>${historyRow(myCases().lib, myCases().usage())}</div>
    </section>
    <section class="set-group">
      <h2 class="group-title">关于</h2>
      <div class="list">
        <div class="row"><span class="row-main"><b>App 版本</b></span><span class="sub">${esc(VERSION)}</span></div>
        <div class="row"><span class="row-main"><b>数据版本</b></span><span class="sub">${esc(meta.version ?? '—')} · ${esc((meta.builtAt ?? '').slice(0, 10) || '—')}</span></div>
        <a class="row" href="/sources"><span class="row-main"><b>来源与方法</b></span>${icon('chevron')}</a>
      </div>
      <p class="group-note">${BOUNDARY}</p>
    </section>`;
}

export function render(el, r, data) {
  const state = { status: data?.status ?? {}, catalog: data?.catalog ?? [], storages: data?.storages ?? new Set(), open: null };
  // 外观 changes the theme from its own control (its lens slides; the page isn't redrawn for it).
  const draw = () => {
    el.innerHTML = settingsHTML(state);
    lensSelect(el.querySelector('.lseg.theme'), { onPick: (v) => { saveThemePref(store(), v); applyTheme(v); } });
  };
  const itemOf = (b) => b.closest('.key-item');
  const say = (item, text, tone = '') => { const m = item.querySelector('.key-msg'); m.textContent = text; m.dataset.tone = tone; };
  const refresh = async (open) => { state.status = await keys.status(); state.storages = await keys.storages(); state.open = open; draw(); };

  const act = {
    open(b) {
      const p = itemOf(b).dataset.p;
      state.open = state.open === p ? null : p;
      draw();
      if (state.open) el.querySelector(`.key-item[data-p="${p}"] .field`)?.focus();
    },
    async paste(b) {
      const item = itemOf(b), field = item.querySelector('.field');
      try { field.value = (await navigator.clipboard.readText()).trim(); say(item, field.value ? '已粘贴，点“保存”存下。' : '剪贴板是空的。'); } catch { field.focus(); say(item, '长按输入框，选“粘贴”。'); }
    },
    async test(b) {
      const item = itemOf(b), p = item.dataset.p;
      say(item, '正在测试…');
      b.disabled = true;
      const res = await check(p, item.querySelector('.field').value.trim());
      b.disabled = false;
      if (!res) say(item, '先填写 key。', 'warn');
      else say(item, checkText(res), res.ok ? 'ok' : 'warn');
    },
    async save(b) {
      const item = itemOf(b), p = item.dataset.p, value = item.querySelector('.field').value;
      if (!value.trim()) { say(item, '先填写 key。', 'warn'); return; }
      try { await keys.set(p, value); } catch (e) { say(item, saveErrorText(e), 'warn'); return; }
      await refresh(null);
    },
    async delete(b) {
      const p = itemOf(b).dataset.p, name = PROVIDERS_UI.find((x) => x.id === p).name;
      if (!confirm(`删除 ${name} 的 key？`)) return;
      await keys.remove(p).catch(() => {});
      await refresh(null);
    },
    'clear-recent'() { if (confirm('清空最近看过？')) saveRecent(store(), []); },
  };
  draw();
  el.onclick = (e) => { const b = e.target.closest('[data-act]'); if (b && b.dataset.act !== 'model') act[b.dataset.act]?.(b); };
  el.onchange = (e) => { if (e.target.dataset.act === 'model') saveModelPref(store(), e.target.value); };
  el.onkeydown = (e) => { if (e.key === 'Enter' && e.target.classList.contains('field')) act.save(e.target); };
}
