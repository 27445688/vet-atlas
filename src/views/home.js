import { icon, esc, diseaseHref, referenceHref, fmtPct, redFlagCard, ROMAN, axisMax } from '../util.js';
import { SPECIES_LABEL } from '../kb/labels.js';
import { kb, api } from '../kb.js';
import { plateSrc, PLATE_SEX } from '../images.js';
import { ri, imgFade, reducedMotion } from '../motion.js';
import { footer } from './footer.js';

let species = 'dog', cleanups = [];

// Filled from the API on render. SCALE: the end of the bar scale, shared by the dog and cat bars.
let DOG_PRECISE, CAT_PRECISE, DOG_META, CAT_META, RED_FLAGS, VITALS, SCALE = 16;
const countBySys = () => kb.all('structure').reduce((a, s) => ((a[s.system] = (a[s.system] || 0) + 1), a), {});

// Background loops are rendered from the site's own 3D models (tools/video.js → tools/encode.sh).
const vid = (name, cls = '', loop = true) => `<video class="${cls}" src="/video/${name}.mp4" poster="/video/${name}.jpg" muted playsinline preload="metadata" ${loop ? 'loop' : ''} aria-hidden="true" tabindex="-1"></video>`;

const rankCard = (sp, rows, meta) => `<div class="card rank-card" ${ri(sp === 'dog' ? 0 : 1)}>
  <h3><span class="badge ${sp}">${SPECIES_LABEL[sp]}</span>前 8 位精确诊断</h3>
  ${rows.slice(0, 8).map((r, i) => {
    const inner = `<span class="rk-n">${i + 1}</span><span class="rk-name">${esc(r[0])}</span><span class="rk-track"><span class="rk-bar" style="width:${(r[2] / SCALE) * 100}%;background:var(--${sp});--i:${i}"></span></span><span class="rk-v">${fmtPct(r[2], sp)}%</span>`;
    return r[5] ? `<a class="rank-row" href="${diseaseHref(r[5])}">${inner}</a>` : `<div class="rank-row">${inner}</div>`;
  }).join('')}
  <p class="note" style="margin-top:12px">VetCompass · 英国初级诊疗 ${meta.year} 年随机样本 · n = ${meta.n.toLocaleString()}</p>
</div>`;

const galleryHTML = () => kb.systems.map((s, i) => `<a class="card sys-card" href="/anatomy?sp=${species}&amp;sex=${s.id === 'reproductive' ? PLATE_SEX[species] : 'male'}&amp;sys=${s.id}" ${ri(i % 4)}>
  <div class="img"><img class="img-fade" src="${plateSrc(species, s.id)}" alt="${SPECIES_LABEL[species]}${esc(s.name)}系统示意图版" loading="lazy" width="1200" height="720"></div>
  <div class="meta"><div class="row"><h3><span class="dot" style="background:${esc(s.color)}"></span>${esc(s.name)}</h3><span class="no">${ROMAN[i]}</span></div>
  <span class="latin">${esc(s.latin)}</span><p>${esc(s.desc)} · ${countBySys()[s.id] || 0} 个结构</p></div></a>`).join('');

// Service-card "media" for the two pages that have no 3D footage: drawn from the real data.
const dataArt = () => {
  const rows = DOG_PRECISE.slice(0, 5).map((d, i) => [d[0], d[2], CAT_PRECISE.find((c) => c[0] === d[0])?.[2], i]);
  return `<div class="svc-art bars">${rows.map(([n, dv, cv, i]) => `<div class="b-row"><span>${esc(n)}</span>
    <i style="--w:${(dv / SCALE) * 100}%;--c:var(--dog);--i:${i}"></i><i style="--w:${((cv || 0) / SCALE) * 100}%;--c:var(--cat);--i:${i}"></i></div>`).join('')}
    <div class="b-key"><span><b class="dot" style="background:var(--dog)"></b>犬</span><span><b class="dot" style="background:var(--cat)"></b>猫</span><span>VetCompass · %</span></div></div>`;
};
const refArt = () => `<div class="svc-art vitals">${VITALS.map((v) => `<div class="v-row"><span class="k">${v.name}</span>
  <span class="v"><b>${v.dog.join('–')}</b><small>犬</small></span><span class="v"><b>${v.cat.join('–')}</b><small>猫</small></span><span class="u">${v.unit}</span></div>`).join('')}</div>`;

// Both are optional: without them the page leaves out the rank cards or the red flags, not the whole page.
export const load = () => Promise.all([api.epi().catch(() => null), api.reference().catch(() => null)]).then(([epi, ref]) => ({ epi, ref }));

export function render(el, r, { epi, ref }) {
  if (epi) {
    ({ precise: DOG_PRECISE, meta: DOG_META } = epi.dog);
    ({ precise: CAT_PRECISE, meta: CAT_META } = epi.cat);
    SCALE = axisMax([...DOG_PRECISE.slice(0, 8), ...CAT_PRECISE.slice(0, 8)].map((r) => r[2]));
  }
  const block = (id) => ref?.blocks.find((b) => b.id === id)?.data;
  RED_FLAGS = block('flags')?.flags ?? []; VITALS = block('vitals')?.vitals ?? [];
  const counts = kb.meta.counts ?? {};
  const nStruct = counts.structure, nSrc = counts.source, nDisease = counts.disease;
  el.innerHTML = `
  <section class="hero-v" aria-label="宠医图谱">
    ${vid('hero', 'bg', false)}
    <div class="shade"></div>
    <div class="content">
      <h1 ${ri(0)}>看透<em>每一层</em></h1>
      <span class="latin sub" ${ri(1)}>Atlas anatomiae canis et felis</span>
      <form class="hero-search liquid-glass" id="hero-search" role="search" ${ri(2)}>
        <input type="search" name="q" placeholder="搜索疾病、结构，或描述病例问 AI…" aria-label="搜索疾病、结构，或描述病例" autocomplete="off">
        <button type="submit" aria-label="搜索">${icon('arrow')}</button>
      </form>
      <p class="sub-text" ${ri(3)}>面向实习兽医的犬猫 3D 解剖与临床知识库：${nStruct} 个结构，含全身动静脉、神经与淋巴；${nDisease} 种常见病，每条知识注明出处。</p>
      <a class="btn liquid-glass" href="/anatomy" ${ri(4)}>进入 3D 解剖${icon('arrow', 'go')}</a>
    </div>
    <nav class="socials" aria-label="快速入口" ${ri(5)}>
      <a class="liquid-glass" href="/anatomy" title="3D 解剖" aria-label="3D 解剖">${icon('cube')}</a>
      <a class="liquid-glass" href="/diseases" title="疾病库" aria-label="疾病库">${icon('book')}</a>
      <a class="liquid-glass" href="/reference" title="临床速查" aria-label="临床速查">${icon('clip')}</a>
    </nav>
    <span class="scroll-cue" aria-hidden="true"></span>
  </section>

  <section class="about">
    <span class="label" ${ri(0)}>关于图谱</span>
    <h2 ${ri(1)}>把<em>解剖结构</em>和<em>临床知识</em><br>放进同一个 3D 空间里看</h2>
    <div class="about-stats" ${ri(2)}>
      <div><b data-count="${nStruct}">${nStruct}</b><span>3D 解剖结构</span></div>
      <div><b data-count="${nDisease}">${nDisease}</b><span>常见疾病</span></div>
      <div><b data-count="${nSrc}">${nSrc}</b><span>引用的权威来源</span></div>
    </div>
  </section>

  <section class="featured">
    <div class="frame" data-reveal style="--ry:60px">
      ${vid('featured')}
      <div class="overlay">
        <div class="note-card liquid-glass">
          <span class="label">我们的方法</span>
          <p>每个结构都能单独点选、拆解、剖切。犬与猫、公与母一键切换，方位罗盘始终标出头侧、尾侧、背侧与腹侧。</p>
        </div>
        <a class="btn liquid-glass grow" href="/anatomy">探索 3D${icon('arrow', 'go')}</a>
      </div>
    </div>
  </section>

  <section class="philo">
    <div class="in-wrap">
      <h2 ${ri(0)}>解剖 <em>×</em> 临床</h2>
      <div class="grid">
        <div class="media" data-reveal="left">${vid('philosophy')}</div>
        <div class="blocks" data-reveal="right">
          <div><span class="label">先看结构</span><p>从骨骼开始，一层层加上血管、神经与内脏。每个结构都写明犬猫差异和临床要点，例如心脏的听诊位置与 VHS 参考值。</p></div>
          <div class="rule"></div>
          <div><span class="label">再回到病例</span><p>常见病按“症状 → 诊断 → 治疗原则 → 实习要点”组织，并能直接定位到受累结构；流行病学数据来自 VetCompass，疫苗程序对照 WSAVA 2024。</p></div>
        </div>
      </div>
    </div>
  </section>

  <section class="services">
    <div class="in-wrap">
      <div class="sec-head" ${ri(0)}><div><span class="k">四个入口</span><h2>从结构到病例，再回到结构</h2></div></div>
      <div class="svc-grid">
        <a class="svc liquid-glass" href="/anatomy" ${ri(0)}><div class="media">${vid('card-atlas')}</div>
          <div class="body"><div class="top"><span class="label">I · Anatomia</span><span class="arrow liquid-glass">${icon('arrow')}</span></div>
          <h3>3D 解剖</h3><p>12 个系统分层显示，可拆解、剖切或只看一个结构；全身动静脉、门脉、神经与淋巴管都单独建模。</p></div></a>
        <a class="svc liquid-glass" href="/diseases" ${ri(1)}><div class="media">${vid('card-clinic')}</div>
          <div class="body"><div class="top"><span class="label">II · Morbi</span><span class="arrow liquid-glass">${icon('arrow')}</span></div>
          <h3>疾病库</h3><p>${nDisease} 种常见病，每种都配受累结构示意图，并能一键跳到 3D 模型中的对应器官。</p></div></a>
        <a class="svc liquid-glass" href="/data" ${ri(0)}><div class="media">${dataArt()}</div>
          <div class="body"><div class="top"><span class="label">III · Numeri</span><span class="arrow liquid-glass">${icon('arrow')}</span></div>
          <h3>数据</h3><p>英国 VetCompass 初级诊疗大样本：犬猫最常见的诊断是什么，置信区间多宽。</p></div></a>
        <a class="svc liquid-glass" href="/reference" ${ri(1)}><div class="media">${refArt()}</div>
          <div class="body"><div class="top"><span class="label">IV · Vademecum</span><span class="arrow liquid-glass">${icon('arrow')}</span></div>
          <h3>临床速查</h3><p>生命体征、WSAVA 2024 疫苗程序、体况与疼痛评分、中毒速查和急诊红旗征。</p></div></a>
      </div>
    </div>
  </section>

  <section class="home-sec">
    <div class="in-wrap">
      <div class="sec-head" ${ri(0)}><div><span class="k">系统图谱</span><h2>十二个系统，一张一张看</h2></div>
        <div class="seg" id="gal-sp" role="group" aria-label="图谱物种"><button data-sp="dog" aria-pressed="${species === 'dog'}">犬</button><button data-sp="cat" aria-pressed="${species === 'cat'}">猫</button></div></div>
      <div class="gallery" id="gallery">${galleryHTML()}</div>
    </div>
  </section>

  ${epi ? `<section class="home-sec">
    <div class="in-wrap">
      <div class="sec-head" ${ri(0)}><div><span class="k">初级诊疗数据</span><h2>门诊里最常见的诊断</h2></div><a href="/data">完整数据 →</a></div>
      <div class="two-col">${rankCard('dog', DOG_PRECISE, DOG_META)}${rankCard('cat', CAT_PRECISE, CAT_META)}</div>
    </div>
  </section>` : ''}

  ${RED_FLAGS.length ? `<section class="home-sec">
    <div class="in-wrap">
      <div class="sec-head" ${ri(0)}><div><span class="k">急诊信号</span><h2>遇到这些情况，不能等</h2></div><a href="${referenceHref('flags')}">全部红旗征 →</a></div>
      <div class="flags">${RED_FLAGS.slice(0, 6).map((f, i) => redFlagCard(f, ri(i))).join('')}</div>
    </div>
  </section>` : ''}
  ${footer()}`;

  el.querySelector('#gal-sp').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    species = b.dataset.sp;
    el.querySelectorAll('#gal-sp button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.sp === species)));
    el.querySelector('#gallery').innerHTML = galleryHTML();
    el.querySelectorAll('#gallery [data-reveal]').forEach((n) => n.classList.add('in'));
    imgFade(el.querySelector('#gallery'));
  });
  el.querySelector('#hero-search').addEventListener('submit', (e) => {
    e.preventDefault();
    window.dispatchEvent(new CustomEvent('va-search', { detail: e.target.q.value.trim() }));
  });
  cleanups.push(heroLoop(el.querySelector('.hero-v video')), playInView(el.querySelectorAll('video[loop]')));
}

// Hero video: fade in once playable, fade out just before the end, restart after a beat (no hard loop cut).
// The fade is a CSS transition, so a throttled background tab can never leave the video stuck invisible.
function heroLoop(video) {
  if (reducedMotion()) { video.style.opacity = 1; return () => {}; }
  let fadingOut = false, timer = 0;
  const show = (o) => { video.style.opacity = o; };
  const onCanPlay = () => { video.play().catch(() => {}); show(1); };
  const onTime = () => {
    if (!fadingOut && video.duration && video.duration - video.currentTime <= 0.55) { fadingOut = true; show(0); }
  };
  const onEnded = () => {
    show(0);
    timer = setTimeout(() => { video.currentTime = 0; fadingOut = false; video.play().catch(() => {}); show(1); }, 100);
  };
  video.preload = 'auto';
  video.addEventListener('canplay', onCanPlay, { once: true });
  video.addEventListener('timeupdate', onTime);
  video.addEventListener('ended', onEnded);
  if (video.readyState >= 3) onCanPlay();
  // canplay too: a slow video must not start playing after the visitor has left the page.
  return () => { clearTimeout(timer); video.removeEventListener('canplay', onCanPlay); video.removeEventListener('timeupdate', onTime); video.removeEventListener('ended', onEnded); video.pause(); };
}

// Section videos only decode while on screen.
function playInView(videos) {
  if (reducedMotion() || !('IntersectionObserver' in window)) return () => {};
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const v = e.target;
      if (e.isIntersecting) { v.preload = 'auto'; v.play().catch(() => {}); } else v.pause();
    }
  }, { rootMargin: '120px 0px' });
  videos.forEach((v) => io.observe(v));
  return () => { io.disconnect(); videos.forEach((v) => v.pause()); };
}

export function destroy() {
  cleanups.forEach((f) => f()); cleanups = [];
}
