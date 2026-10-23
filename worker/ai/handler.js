// /api/ai/config and /api/ai/chat (病例助手). No passcode and no usage limits (owner's decision); only
// per-request bounds so one request can't run away: 256 KB of text in at most 100 messages, 2,000
// characters per question, up to 10 photos of 400 KB each (6 MB in all) for models that can see, the case card and the last two answers (src/ai/history.js), a capped
// answer length (stream.js, claude.js, models.js). Keys live only in env (DASHSCOPE_API_KEY,
// GEMINI_API_KEY, DEEPSEEK_API_KEY, ANTHROPIC_API_KEY). SSE events: meta, thinking, delta, then done ({} or
// { truncated: 'length' | 'content_filter' } when the answer was cut off) or error.
import { availableModels, catalogModels, PROVIDERS, providerOf, upstreamId } from './models.js';
import { retrieve } from './retrieve.js';
import { buildMessages } from './prompt.js';
import { trimHistory, retrievalText } from '../../src/ai/history.js';
import { streamChat, AiError, errorCode } from './stream.js';
import { streamClaude, checkClaudeKey } from './claude.js';
import { MAX_PHOTOS, MAX_PHOTO_BYTES, isPhoto, photoBytes } from '../../src/ai/photo-rules.js';
import { json as jsonOf, NO_STORE, originOk, readCapped, isAppOrigin, userKey } from '../http.js';

const MAX_CHARS = 2000, MAX_MESSAGES = 100, MAX_TEXT = 256 * 1024;
// Photos: base64 data URLs made by the page (src/ai/photo.js), checked against the rules both sides
// share (src/ai/photo-rules.js). 10 at the per-photo limit encode to about 5.5 MB, hence the 6 MB
// request cap. Never stored, never logged.
const MAX_REQUEST = 6 * 1024 * 1024;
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
    if (!isPhoto(img)) return 'bad_image';
    if (photoBytes(img) > MAX_PHOTO_BYTES) return 'image_too_large';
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
  workspace: 'Claude 的 key 没有绑定工作区：请在 Anthropic Console 的某个工作区里新建一个 key 再用。',
};

const json = (body, status = 200) => jsonOf(body, status, NO_STORE);
const mock = (env) => env.AI_MOCK === '1';
// The iOS app always brings the visitor's own key: a request from the app without one is refused,
// never answered with the server's keys.
export const KEY_REQUIRED = { error: 'key_required', message: '请先在设置里填写大模型的 key。' };

// POST /api/ai/check { provider } with x-ai-key: is this key usable? Asks the provider's model list
// (no conversation, no cost); a provider without that endpoint (404) gets one 1-token completion.
async function checkKey(request, env, deps) {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!originOk(request, env)) return json({ error: 'forbidden_origin' }, 403);
  const key = userKey(request);
  if (!key) return json(KEY_REQUIRED, 401);
  let body = null;
  try { body = JSON.parse((await readCapped(request, 4096)) ?? 'null'); } catch { /* bad body */ }
  const name = body?.provider, p = Object.hasOwn(PROVIDERS, name) ? PROVIDERS[name] : null;
  if (!p) return json({ error: 'bad_request' }, 400);
  if (p.sdk) return json(await checkClaudeKey(key, { fetchImpl: deps.fetchImpl ?? fetch, signal: request.signal }));
  const base = String(env[p.baseVar] || p.base).replace(/\/+$/, ''), fetchImpl = deps.fetchImpl ?? fetch;
  const auth = { authorization: `Bearer ${key}` };
  try {
    let res = await fetchImpl(`${base}/models`, { headers: auth, signal: request.signal });
    if (res.status === 404) {
      const model = catalogModels(env).find((m) => m.provider === name)?.id;
      res = await fetchImpl(`${base}/chat/completions`, {
        method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, signal: request.signal,
        body: JSON.stringify({ model: model ? upstreamId(model) : '', messages: [{ role: 'user', content: '1' }], max_tokens: 1, stream: false }),
      });
    }
    if (res.ok) return json({ ok: true });
    return json({ ok: false, code: errorCode(res.status, await res.text().catch(() => '')) });
  } catch { return json({ ok: false, code: 'network' }); }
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

export async function handleAi(request, env, deps = {}) {
  const { pathname } = new URL(request.url);
  if (pathname === '/api/ai/config') {
    const models = availableModels(env);
    return json({ enabled: models.length > 0, models, default: models[0]?.id ?? null, catalog: catalogModels(env) });
  }
  if (pathname === '/api/ai/check') return checkKey(request, env, deps);
  if (pathname !== '/api/ai/chat') return json({ error: 'not_found' }, 404);
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!originOk(request, env)) return json({ error: 'forbidden_origin' }, 403);
  // With the visitor's own key every model of the catalog is open, and only that key is used.
  const key = userKey(request);
  if (!key && isAppOrigin(request)) return json(KEY_REQUIRED, 401);
  const models = key ? catalogModels(env) : availableModels(env);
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
      const messages = buildMessages(history, refs, images), fetchImpl = deps.fetchImpl ?? fetch, apiKey = key ?? env[provider.keyVar];
      const events = mock(env)
        ? mockAnswer(refs, Number(env.AI_MOCK_DELAY ?? 25), images.length)
        : provider.sdk
          ? streamClaude({ key: apiKey, model: upstreamId(model), messages, think: !!body.think, fetchImpl, signal: request.signal })
          : streamChat({
            baseUrl: env[provider.baseVar] || provider.base, key: apiKey, model: upstreamId(model),
            messages, extra: provider.body(!!body.think), fetchImpl, signal: request.signal,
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
