// /api/ai/config and /api/ai/chat. No passcode and no usage limits (owner's decision); only
// per-request bounds so one request can't run away: 256 KB of text in at most 100 messages, 2,000
// characters per question, up to 10 photos of 400 KB each (6 MB in all) for models that can see, the case card and the last two answers (src/ai/history.js), a capped
// answer length (stream.js, models.js). Keys live only in env (DASHSCOPE_API_KEY,
// GEMINI_API_KEY, DEEPSEEK_API_KEY). SSE events: meta, thinking, delta, then done ({} or
// { truncated: 'length' | 'content_filter' } when the answer was cut off) or error.
import { availableModels, PROVIDERS, providerOf, upstreamId } from './models.js';
import { retrieve } from './retrieve.js';
import { buildMessages } from './prompt.js';
import { trimHistory, retrievalText } from '../../src/ai/history.js';
import { streamChat, AiError } from './stream.js';
import { writeCheer } from './cheer.js';
import { QUOTES, formatQuote } from '../../src/quotes.js';

const MAX_CHARS = 2000, MAX_MESSAGES = 100, MAX_TEXT = 256 * 1024;
// Photos: base64 data URLs made by the page (src/ai/photo.js). 10 at the per-photo limit encode to
// about 5.5 MB, hence the 6 MB request cap. Never stored, never logged.
const MAX_PHOTOS = 10, MAX_PHOTO = 400 * 1024, MAX_REQUEST = 6 * 1024 * 1024;
const PHOTO = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;
const photoBytes = (b64) => Math.floor((b64.length * 3) / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
const PHOTO_ERRORS = {
  too_many_images: [400, `每个病例最多 ${MAX_PHOTOS} 张照片。`],
  bad_image: [400, '照片格式不支持，请用 JPG、PNG 或 WebP。'],
  image_too_large: [413, '照片太大了，请删掉后重新添加（页面会自动压缩）。'],
};
function checkPhotos(images) {
  if (images === undefined) return null;
  if (!Array.isArray(images)) return 'bad_image';
  if (images.length > MAX_PHOTOS) return 'too_many_images';
  for (const img of images) {
    const m = typeof img === 'string' && img.match(PHOTO);
    if (!m) return 'bad_image';
    if (photoBytes(m[2]) > MAX_PHOTO) return 'image_too_large';
  }
  return null;
}
const MESSAGES = {
  auth: 'AI 服务拒绝了访问：密钥无效或已过期，或这个模型需要开通付费。可以换一个模型试试。',
  busy: 'AI 服务暂时繁忙，请稍等片刻再试。',
  quota: '这个模型在服务商那边额度或余额不足（可能需要充值或开通付费），请先换一个模型。',
  bad_request: 'AI 服务没有接受这次请求，换个说法再试试。',
  upstream: 'AI 服务暂时不可用，请稍后再试。',
  interrupted: '回答中途断开了，可以重试。',
  empty: '这次没有生成回答。可以关闭“深度思考”，或换一个模型再试。',
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const mock = (env) => env.AI_MOCK === '1';

// Only pages of this site may call the chat endpoint. In local development the page (Vite) runs on
// another port; `npm run dev` sets LOCAL_DEV for the local Worker (wrangler dev rewrites the request
// URL to the live host, so the URL can't tell), and the live site never accepts a localhost page.
const LOCAL = ['localhost', '127.0.0.1'];
function originOk(request, env) {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    const o = new URL(origin);
    return o.host === new URL(request.url).host || (env.LOCAL_DEV === '1' && LOCAL.includes(o.hostname));
  } catch { return false; }
}

// The body as text, or null once it passes `max` bytes (stops reading instead of buffering it all).
async function readCapped(request, max) {
  if (Number(request.headers.get('content-length')) > max) return null;
  if (!request.body) return '';
  const reader = request.body.getReader(), chunks = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { reader.cancel().catch(() => {}); return null; }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { all.set(c, at); at += c.byteLength; }
  return new TextDecoder().decode(all);
}

// Questions must be real text; earlier answers may be long or empty (a stopped answer) and are tidied
// rather than rejected, so one long answer never blocks every later follow-up.
const validMessages = (m) => Array.isArray(m) && m.length > 0 && m.at(-1)?.role === 'user'
  && m.every((x) => (x?.role === 'user' && typeof x.content === 'string' && x.content.trim()) || (x?.role === 'assistant' && typeof x.content === 'string'));

// Local development without a key: a canned answer that exercises every part of the answer view.
async function* mockAnswer(refs, delay, photos = 0) {
  const [a, b] = refs;
  const text = [
    ...(photos ? ['### 照片所见', `- 本地模拟回答：收到 ${photos} 张照片。真实模型会在这里逐条写出看得到的发现。`] : []),
    '### 先排除的急症',
    `- 这是本地模拟回答，用来测试界面。${a ? `需要先排除 **${a.name}** [[${a.id}]]。` : '暂无明显急症信号。'}`,
    '### 可能的诊断',
    `- ${b ? `${b.name} [[${b.id}]]` : '资料不足'}——支持：症状吻合；不支持：缺少化验结果。`,
    '- 一个不存在的条目 [[notInRefs]] 应显示为普通文字。',
    '### 建议的检查',
    '- 体格检查、血常规、生化、尿检。',
    '### 处理建议',
    '- 示例：美洛昔康 0.05 mg/kg PO q24h（剂量仅供参考），用来检查页面上的剂量标记。',
    '### 还需要向主人问清的问题',
    '- 最后一次正常排尿是什么时候？',
    '【模型补充】这里是模型自身知识补充的示例，页面会标明未经本站核对。',
  ].join('\n');
  for (let i = 0; i < text.length; i += 6) {
    if (delay) await new Promise((r) => setTimeout(r, delay));
    yield { type: 'delta', text: text.slice(i, i + 6) };
  }
  yield { type: 'done' };
}

// POST /api/ai/cheer → { text, extra }: a fresh paragraph of encouragement and a classic line or a
// short book review (cheer.js). Any failure is a 502/503 and the page shows its own two paragraphs.
// The paragraphs the visitor saw lately (sent by the page, so a new one can differ): at most 6, each cut short.
async function recentOf(request) {
  let body = null;
  try { body = JSON.parse((await readCapped(request, 16 * 1024)) ?? 'null'); } catch { return []; }
  if (!Array.isArray(body?.recent)) return [];
  const str = (v) => (typeof v === 'string' ? v.trim().slice(0, 160) : '');
  return body.recent.slice(0, 6).map((r) => ({ text: str(r?.text), extra: str(r?.extra) })).filter((r) => r.text);
}

async function cheer(request, env, deps) {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!originOk(request, env)) return json({ error: 'forbidden_origin' }, 403);
  const random = deps.random ?? Math.random;
  if (mock(env)) return json({ text: `本地模拟：你认真生活的样子，本身就很动人（第 ${1 + Math.floor(random() * 99)} 句）。`, extra: formatQuote(QUOTES[Math.floor(random() * QUOTES.length)]) });
  if (!env.DASHSCOPE_API_KEY) return json({ error: 'not_configured' }, 503);
  try {
    return json(await writeCheer(env, { fetchImpl: deps.fetchImpl ?? fetch, random, signal: request.signal, recent: await recentOf(request) }));
  } catch (e) {
    console.error('ai_cheer', e instanceof AiError ? e.code : e?.name ?? 'unknown', e?.status || '');
    return json({ error: e instanceof AiError ? e.code : 'upstream' }, 502);
  }
}

export async function handleAi(request, env, deps = {}) {
  const { pathname } = new URL(request.url);
  const models = availableModels(env);
  if (pathname === '/api/ai/config') return json({ enabled: models.length > 0, models, default: models[0]?.id ?? null });
  if (pathname === '/api/ai/cheer') return cheer(request, env, deps);
  if (pathname !== '/api/ai/chat') return json({ error: 'not_found' }, 404);
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!originOk(request, env)) return json({ error: 'forbidden_origin' }, 403);
  if (!models.length) return json({ error: 'not_configured', message: 'AI 暂未开通' }, 503);
  const tooLarge = () => json({ error: 'too_large', message: '这次对话太长了，请点“新对话”重新开始。' }, 413);
  const text = await readCapped(request, MAX_REQUEST);
  if (text === null) return tooLarge();
  let body;
  try { body = JSON.parse(text); } catch { return json({ error: 'bad_request' }, 400); }
  const photoError = checkPhotos(body?.images);
  if (photoError) { const [status, message] = PHOTO_ERRORS[photoError]; return json({ error: photoError, message }, status); }
  const images = body?.images ?? [];
  if (new TextEncoder().encode(text).length - images.reduce((n, s) => n + s.length, 0) > MAX_TEXT) return tooLarge();
  if (Array.isArray(body?.messages) && body.messages.length > MAX_MESSAGES) return json({ error: 'too_many', message: '这次对话太长了，请点“新对话”重新开始。' }, 400);
  if (!validMessages(body?.messages)) return json({ error: 'bad_request' }, 400);
  if (body.messages.some((m) => m.role === 'user' && m.content.length > MAX_CHARS)) return json({ error: 'too_long', message: `每条消息最多 ${MAX_CHARS} 字` }, 400);

  const history = trimHistory(body.messages);
  const chosen = models.find((m) => m.id === body.model) ?? models[0], model = chosen.id;
  // Photos only go to a model that can see them; never answer as if they had been looked at.
  if (images.length && !chosen.vision) return json({ error: 'model_cannot_see', message: '这个模型不能看图片，请换一个能看图的模型。' }, 400);
  const provider = PROVIDERS[providerOf(model)];
  // Follow-ups ("那需要做什么检查？") are searched with the whole case's questions.
  const query = retrievalText(history);
  // Without the knowledge base the model still answers; the page then marks the whole answer as the model's own.
  const refs = await retrieve(env.DB, query).catch((e) => { console.error('ai_retrieve', e?.message ?? 'unknown'); return []; });

  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter(), enc = new TextEncoder();
  const send = (event, data) => writer.write(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
  const run = async () => {
    try {
      await send('meta', { model, refs: refs.map((r) => ({ id: r.id, type: r.type, name: r.name, urgency: r.urgency, species: r.species, summary: r.summary })) });
      const events = mock(env)
        ? mockAnswer(refs, Number(env.AI_MOCK_DELAY ?? 25), images.length)
        : streamChat({
          baseUrl: env[provider.baseVar] || provider.base, key: env[provider.keyVar], model: upstreamId(model),
          messages: buildMessages(history, refs, images), extra: provider.body(!!body.think), fetchImpl: deps.fetchImpl ?? fetch, signal: request.signal,
        });
      let wrote = false;
      for await (const ev of events) {
        if (ev.type === 'delta') { wrote = true; await send('delta', { t: ev.text }); }
        else if (ev.type === 'thinking') await send('thinking', {});
        else if (ev.type === 'done') { if (!wrote) throw new AiError('empty'); await send('done', ev.truncated ? { truncated: ev.truncated } : {}); }
      }
    } catch (e) {
      const code = e instanceof AiError ? e.code : 'upstream';
      // Log what an operator needs (code, HTTP status, the provider's own message) — never the question,
      // the answer or the key.
      if (e instanceof AiError) console.error('ai_upstream', e.code, e.status || '', model, String(e.message).slice(0, 300));
      else console.error('ai_error', e?.name ?? 'unknown');
      await send('error', { code, message: MESSAGES[code] ?? MESSAGES.upstream }).catch(() => {});
    } finally {
      await writer.close().catch(() => {});
    }
  };
  const done = run();
  deps.waitUntil?.(done);
  return new Response(readable, { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' } });
}
