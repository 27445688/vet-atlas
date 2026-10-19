// /api/ai/config and /api/ai/chat. No passcode and no usage limits (owner's decision); only
// per-request bounds so one request can't run away: a 256 KB body of at most 100 messages, 2,000
// characters per question, the last 12 messages, a capped answer length (stream.js, models.js). Keys live only in env (DASHSCOPE_API_KEY,
// GEMINI_API_KEY, DEEPSEEK_API_KEY). SSE events: meta, thinking, delta, then done ({} or
// { truncated: 'length' | 'content_filter' } when the answer was cut off) or error.
import { availableModels, PROVIDERS, providerOf, upstreamId } from './models.js';
import { retrieve } from './retrieve.js';
import { buildMessages } from './prompt.js';
import { streamChat, AiError } from './stream.js';

const MAX_CHARS = 2000, MAX_ANSWER = 4000, MAX_HISTORY = 12, MAX_MESSAGES = 100, MAX_BODY = 256 * 1024;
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
function tidy(messages) {
  const kept = messages.filter((m) => m.role === 'user' || m.content.trim())
    .map((m) => (m.role === 'assistant' && m.content.length > MAX_ANSWER ? { ...m, content: m.content.slice(0, MAX_ANSWER) + '…' } : m))
    .slice(-MAX_HISTORY);
  while (kept[0]?.role === 'assistant') kept.shift(); // some OpenAI-compatible APIs want a user turn first
  // A failed or stopped question leaves two user turns in a row; providers expect them to alternate.
  return kept.reduce((out, m) => {
    const prev = out.at(-1);
    if (prev?.role === 'user' && m.role === 'user') out[out.length - 1] = { ...prev, content: `${prev.content}\n${m.content}` };
    else out.push(m);
    return out;
  }, []);
}

// Local development without a key: a canned answer that exercises every part of the answer view.
async function* mockAnswer(refs, delay) {
  const [a, b] = refs;
  const text = [
    '### 先排除的急症',
    `- 这是本地模拟回答，用来测试界面。${a ? `需要先排除 **${a.name}** [[${a.id}]]。` : '暂无明显急症信号。'}`,
    '### 可能的诊断',
    `- ${b ? `${b.name} [[${b.id}]]` : '资料不足'}——支持：症状吻合；不支持：缺少化验结果。`,
    '- 一个不存在的条目 [[notInRefs]] 应显示为普通文字。',
    '### 建议的检查',
    '- 体格检查、血常规、生化、尿检。',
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
  const models = availableModels(env);
  if (pathname === '/api/ai/config') return json({ enabled: models.length > 0, models, default: models[0]?.id ?? null });
  if (pathname !== '/api/ai/chat') return json({ error: 'not_found' }, 404);
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!originOk(request, env)) return json({ error: 'forbidden_origin' }, 403);
  if (!models.length) return json({ error: 'not_configured', message: 'AI 暂未开通' }, 503);
  const text = await readCapped(request, MAX_BODY);
  if (text === null) return json({ error: 'too_large', message: '这次对话太长了，请点“新对话”重新开始。' }, 413);
  let body;
  try { body = JSON.parse(text); } catch { return json({ error: 'bad_request' }, 400); }
  if (Array.isArray(body?.messages) && body.messages.length > MAX_MESSAGES) return json({ error: 'too_many', message: '这次对话太长了，请点“新对话”重新开始。' }, 400);
  if (!validMessages(body?.messages)) return json({ error: 'bad_request' }, 400);
  if (body.messages.some((m) => m.role === 'user' && m.content.length > MAX_CHARS)) return json({ error: 'too_long', message: `每条消息最多 ${MAX_CHARS} 字` }, 400);

  const history = tidy(body.messages);
  const model = models.find((m) => m.id === body.model)?.id ?? models[0].id;
  const provider = PROVIDERS[providerOf(model)];
  // Follow-ups ("那需要做什么检查？") lean on the previous question for retrieval.
  const query = history.filter((m) => m.role === 'user').slice(-2).map((m) => m.content).join('\n');
  // Without the knowledge base the model still answers; the page then marks the whole answer as the model's own.
  const refs = await retrieve(env.DB, query).catch((e) => { console.error('ai_retrieve', e?.message ?? 'unknown'); return []; });

  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter(), enc = new TextEncoder();
  const send = (event, data) => writer.write(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
  const run = async () => {
    try {
      await send('meta', { model, refs: refs.map((r) => ({ id: r.id, type: r.type, name: r.name, urgency: r.urgency, species: r.species, summary: r.summary })) });
      const events = mock(env)
        ? mockAnswer(refs, Number(env.AI_MOCK_DELAY ?? 25))
        : streamChat({
          baseUrl: env[provider.baseVar] || provider.base, key: env[provider.keyVar], model: upstreamId(model),
          messages: buildMessages(history, refs), extra: provider.body(!!body.think), fetchImpl: deps.fetchImpl ?? fetch, signal: request.signal,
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
