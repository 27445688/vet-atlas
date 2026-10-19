// Every piece of prose in an entry, in the order the site displays it (so citation numbers run in
// reading order). Each item carries a label used in "missing citation" messages.
const isStr = (v) => typeof v === 'string' && v.trim() !== '';
const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function texts(type, e) {
  const out = [];
  const add = (label, v) => { if (isStr(v)) out.push({ label, text: v }); };
  const addList = (label, list) => (Array.isArray(list) ? list : []).forEach((v, i) => add(`${label}第 ${i + 1} 项`, v));
  if (type === 'structure') { add('摘要', e.summary); add('犬', e.dog); add('猫', e.cat); addList('临床要点', e.clinical); }
  if (type === 'disease') {
    add('summary', e.summary); add('risk', e.risk);
    for (const k of ['signs', 'dx', 'tx']) addList(k, e[k]);
    add('prognosis', e.prognosis); add('diff', e.diff); addList('tips', e.tips);
  }
  if (type === 'topic') {
    add('摘要', e.summary);
    (Array.isArray(e.sections) ? e.sections : []).forEach((s, i) => { add(`第 ${i + 1} 节正文`, s?.text); addList(`第 ${i + 1} 节`, s?.items); });
  }
  if (type === 'reference') {
    add('说明', e.note ?? (isRecord(e.data) ? e.data.note : undefined)); // the page shows note, else data.note
    const walk = (v) => (typeof v === 'string' ? add('数据', v) : Array.isArray(v) ? v.forEach(walk) : isRecord(v) ? Object.values(v).forEach(walk) : null);
    if (isRecord(e.data)) for (const [k, v] of Object.entries(e.data)) if (k !== 'note') walk(v);
    add('脚注', e.footnote);
  }
  return out;
}
