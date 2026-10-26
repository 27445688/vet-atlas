// 今天: where the app opens. The case in progress (or a way to start one), 病例历史, what was opened
// lately, the emergencies not to miss, and the data's version. Short enough to take in without scrolling far.
import { esc, icon, entryHref, diseaseHref, referenceHref, redFlagCard, PAW } from '../../util.js';
import { kb, api } from '../../kb.js';
import { TYPE_SHORT } from '../../kb/labels.js';
import { myCases } from '../my-cases.js';
import { caseTitle, counts } from '../cases.js';
import { loadRecent, saveRecent } from '../recent.js';
import { relTime } from '../time.js';
import { PAGE } from '../motion.js';

const SHOWN = 5, STARTERS = 3, SNIPPET = 40;
const store = () => globalThis.localStorage;
const cut = (s, n) => { const a = [...s]; return a.length > n ? `${a.slice(0, n).join('')}…` : s; };

// The case open in 病例助手 (its name or first question), or null.
function firstQuestion() {
  const s = myCases(), m = s.lib.cases[s.currentId()];
  return m ? caseTitle(m) : null;
}

export async function load() {
  // The red flags are optional: without them the page leaves the cards out, not the whole page.
  const ref = await api.reference().catch(() => null);
  const flags = ref?.blocks?.find((b) => b.id === 'flags')?.data?.flags ?? [];
  return { flags };
}

const row = (href, name, meta) => `<a class="row recent-row" href="${href}"><span class="row-main"><b>${esc(name)}</b><span class="sub">${esc(meta)}</span></span>${icon('chevron')}</a>`;

// chat: the first question or null; history: 病例历史's counts ({ cases, folders }; its card shows once
// there is a case); recent: [{ id, type, name, at }] newest first (entries no longer in the knowledge
// base are left out); flags: the 速查 block's.
export function todayHTML({ chat, history = null, recent, flags, meta, now = Date.now() }) {
  const seen = recent.filter((x) => kb.get(x.id)?.type === x.type).slice(0, SHOWN);
  const rows = seen.length
    ? seen.map((x) => row(entryHref({ type: x.type, id: x.id }), kb.get(x.id)?.name ?? x.name, `${TYPE_SHORT[x.type] ?? ''} · ${relTime(x.at, now)}`)).join('')
    : flags.filter((f) => f.id).slice(0, STARTERS).map((f) => row(diseaseHref(f.id), kb.get(f.id)?.name ?? f.title, f.title)).join('');
  const caseCard = chat
    ? `<a class="case-card" href="/ask"><span class="orb-mini" aria-hidden="true">${PAW}</span><span class="row-main"><span class="label">继续上次的病例</span><b class="case-q">${esc(cut(chat, SNIPPET))}</b></span>${icon('chevron')}</a>`
    : `<a class="case-card" href="/ask"><span class="orb-mini" aria-hidden="true">${PAW}</span><span class="row-main"><b>描述病例，问病例助手</b><span class="sub">症状、体征、化验结果，或者拍张照片</span></span>${icon('chevron')}</a>`;
  const historyCard = history?.cases
    ? `<a class="case-card history-card" href="/cases"><span class="orb-mini" aria-hidden="true">${icon('clock')}</span><span class="row-main"><span class="label">病例历史</span><b>${history.cases} 个病例${history.folders ? ` · ${history.folders} 个文件夹` : ''}</b></span>${icon('chevron')}</a>`
    : '';
  return `<header class="root-head">
      <div><p class="label">Vademecum</p><h1 class="title">今天</h1></div>
      <div class="head-acts"><button class="round" data-act="search" aria-label="搜索">${icon('search')}</button><a class="round" href="/settings" aria-label="设置">${icon('sliders')}</a></div>
    </header>
    ${caseCard}${historyCard}
    <section class="today-sec">
      <div class="sec-row"><h2 class="section-title">${seen.length ? '最近看过' : '从这几种急症开始'}</h2>${seen.length ? '<button class="linkish" data-act="clear">清空</button>' : ''}</div>
      <div class="list">${rows}</div>
    </section>
    ${flags.length ? `<section class="today-sec">
      <div class="sec-row"><h2 class="section-title">急诊红旗征</h2><a class="linkish" href="${referenceHref('flags')}">全部 →</a></div>
      <div class="flag-rail">${flags.map((f) => redFlagCard(f)).join('')}</div>
    </section>` : ''}
    <p class="today-foot">数据版本 ${esc(meta?.version ?? '—')} · 更新于 ${esc((meta?.builtAt ?? '').slice(0, 10) || '—')}</p>`;
}

// One 今天 page exists (the tab's root). The case, 病例历史 and the recent list change elsewhere, so
// show() brings it up to date when it comes back on screen: only if what it shows changed, and only
// after the slide that brings it back (a page rebuilt while it moves drops frames).
let current = null, pending = 0, unsub = null;
function draw() {
  const { el, flags } = current;
  const html = todayHTML({ chat: firstQuestion(), history: counts(myCases().lib), recent: loadRecent(store()), flags, meta: kb.meta });
  if (html !== current.html) { el.innerHTML = html; current.html = html; }
}

// The search panel's code is fetched with the page, so a tap opens it at once: iOS raises the keyboard
// only for a field focused within the tap itself.
let search = null;
export function render(el, r, data) {
  current = { el, flags: data?.flags ?? [] };
  draw();
  unsub?.();
  unsub = myCases().subscribe(() => show());
  import('../../search.js').then((m) => { search = m; });
  el.onclick = async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'clear') { saveRecent(store(), []); draw(); }
    if (b.dataset.act === 'search') (search ?? await import('../../search.js')).openSearch();
  };
}
export const show = () => { clearTimeout(pending); pending = setTimeout(() => { if (current?.el.isConnected) draw(); }, PAGE.ms + 60); };
export const destroy = () => { if (current) current.el.onclick = null; current = null; unsub?.(); unsub = null; };
