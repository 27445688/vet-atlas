// Picks the knowledge-base entries an AI answer should rest on, and turns each into plain context
// text headed by its [[id]] so the model can cite it.
import { entryIndex, fullEntry } from '../api.js';
import { stripMarkup } from '../../src/kb/text.js';
import { texts } from '../../kb/fields.mjs';

const URGENCY = { emergency: '急症', urgent: '尽快处理', routine: '常规' };
const TYPE = { structure: '解剖结构', topic: '临床指引', reference: '临床速查' };
const SP = { dog: '犬', cat: '猫' };
const LABEL = { summary: '概述', risk: '易感因素', signs: '症状', dx: '诊断', tx: '治疗原则', prognosis: '预后', tips: '要点', diff: '犬猫差异' };
const MAX_CONTEXT = 900, MAX_OTHER = 2;
const parse = (v, f) => { try { return v == null ? f : JSON.parse(v); } catch { return f; } };

function context(e, nameOf) {
  const plain = (t) => stripMarkup(t, nameOf).trim();
  const tag = e.type === 'disease' ? [(e.species ?? []).map((s) => SP[s]).join('/'), URGENCY[e.urgency]].filter(Boolean).join('；') : TYPE[e.type];
  const lines = [`[[${e.id}]] ${e.name}${tag ? `（${tag}）` : ''}`];
  if (e.type === 'disease') {
    for (const k of Object.keys(LABEL)) {
      const v = e[k];
      if (Array.isArray(v) && v.length) lines.push(`${LABEL[k]}：${v.map(plain).join('；')}`);
      else if (typeof v === 'string' && v.trim()) lines.push(`${LABEL[k]}：${plain(v)}`);
    }
  } else {
    lines.push(texts(e.type, e).map((t) => plain(t.text)).filter(Boolean).join('；'));
  }
  const text = lines.join('\n');
  return text.length > MAX_CONTEXT ? text.slice(0, MAX_CONTEXT) + '…' : text;
}

export async function retrieve(db, text, { limit = 8 } = {}) {
  const { index, rows } = await entryIndex(db);
  const cat = /猫/.test(text), dog = /犬|狗/.test(text);
  // A question about one species pushes conditions of the other species down (not out).
  const weight = (id) => {
    const sp = parse(rows.get(id)?.species, []);
    if (cat && !dog && sp.length && !sp.includes('cat')) return 0.3;
    if (dog && !cat && sp.length && !sp.includes('dog')) return 0.3;
    return 1;
  };
  const nameOf = (id) => rows.get(id)?.name;
  const out = [];
  let other = 0;
  for (const h of index.search(text, { limit: 40, weight })) {
    const row = rows.get(h.id);
    if (row.type !== 'disease') { if (other >= MAX_OTHER) continue; other++; }
    const e = fullEntry(row);
    out.push({ id: e.id, type: e.type, name: e.name, urgency: e.urgency ?? null, species: e.species ?? [], summary: stripMarkup(e.summary ?? '', nameOf), context: context(e, nameOf) });
    if (out.length >= limit) break;
  }
  return out;
}
