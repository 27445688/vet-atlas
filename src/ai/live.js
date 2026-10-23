// Painting an answer while it streams, shared by the website's 病例助手 and the app's. el is the turn's
// element, holding .ai-answer, .ask-dose and .ask-foot; foot(t) → the line under the answer.
// The finished lines are rendered only when another line completes, and only the line still being
// written is redrawn on every call, so links already on screen stay put. That line sits inside the
// 模型补充 box when the answer has reached it.
import { answerHTML, doseNoteHTML, splitLive, modelOnly } from './turn.js';

export function paintLiveTurn(el, t, foot) {
  const ans = el.querySelector('.ai-answer'), [done, tail] = splitLive(t.answer);
  const key = `${done.length}|${modelOnly(t)}`;
  if (ans.dataset.key !== key) {
    ans.dataset.key = key;
    ans.innerHTML = answerHTML(t, done);
    const last = ans.lastElementChild;
    (last?.classList.contains('ai-extra') ? last : ans).insertAdjacentHTML('beforeend', '<div class="ai-tail"></div>');
  }
  const tailEl = ans.querySelector('.ai-tail'), inBox = tailEl.parentElement !== ans;
  tailEl.innerHTML = answerHTML(t, tail, { bare: inBox, inBox });
  const dose = el.querySelector('.ask-dose'), note = doseNoteHTML(t);
  if (dose.vaHTML !== note) { dose.vaHTML = note; dose.innerHTML = note; }
  const f = el.querySelector('.ask-foot'), html = foot(t);
  if (f.vaHTML !== html) { f.vaHTML = html; f.innerHTML = html; } // unchanged: the spinner keeps turning
}
