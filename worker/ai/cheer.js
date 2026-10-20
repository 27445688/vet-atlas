// One paragraph of encouragement and praise, written fresh by Qwen for every search of the owner's
// note (src/search-notes.js → POST /api/ai/cheer). Only “你” is used: the name searched for is never
// sent to the provider. A random theme and tone keep the paragraphs from repeating.
import { PROVIDERS } from './models.js';
import { streamChat, AiError } from './stream.js';

export const CHEER_MODEL = 'qwen3.8-flash'; // the fastest Qwen; CHEER_MODEL in env overrides it

const THEMES = ['认真生活', '温柔', '勇气', '坚持', '笑容', '好好休息', '成长', '善良', '自信', '把平凡的日子过得有滋味', '面对困难', '做自己', '小小的进步', '值得被喜欢', '照顾好自己', '对未来的期待', '工作里的努力', '独处时的从容', '真诚待人', '今天也辛苦了'];
const TONES = ['像朋友之间的轻声鼓励', '像一封短信里的一句话', '带一点诗意', '简单直接、真诚', '带一点轻松的幽默'];
const pick = (list, random) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

export function cheerMessages(random = Math.random) {
  const theme = pick(THEMES, random), tone = pick(TONES, random);
  return [
    { role: 'system', content: '你是一位温暖、真诚的朋友，擅长写简短的鼓励和夸赞。' },
    { role: 'user', content: `写一段给一位女生的鼓励和夸赞的话，围绕“${theme}”，语气${tone}。要求：用“你”称呼她；简体中文；只写一段，1 到 3 句，40 到 90 字；真诚、具体、不肉麻；不要标题、引号、表情符号，也不要提到 AI。` },
  ];
}

// The first paragraph, without quotes, headings or list marks.
export const cleanCheer = (s) => (String(s ?? '').replace(/[“”"「」『』]/g, '').replace(/^\s*(?:#+|[-*•])\s*/gm, '')
  .split(/\n+/).map((x) => x.trim()).find(Boolean) ?? '').slice(0, 200);

export async function writeCheer(env, { fetchImpl = fetch, random = Math.random, signal } = {}) {
  const p = PROVIDERS.dashscope;
  let text = '';
  const events = streamChat({
    baseUrl: env[p.baseVar] || p.base, key: env[p.keyVar], model: env.CHEER_MODEL || CHEER_MODEL,
    messages: cheerMessages(random), extra: { ...p.body(false), max_tokens: 200, temperature: 1 }, fetchImpl, signal,
  });
  for await (const ev of events) if (ev.type === 'delta') text += ev.text;
  const out = cleanCheer(text);
  if (!out) throw new AiError('empty');
  return out;
}
