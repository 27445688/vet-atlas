// Browser side of /api/ai: the config (memoized, retried after a failure) and a streaming ask().
import { ApiError, apiURL, aiHeaders } from '../kb.js';

// Server-sent events arrive in arbitrary chunks; `carry` holds an unfinished event between calls.
export function parseSSE(chunk, carry = '') {
  const parts = (carry + chunk).split('\n\n');
  const rest = parts.pop();
  const events = [];
  for (const block of parts) {
    let event = 'message';
    const data = [];
    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) data.push(line.slice(5).trim());
    }
    try { events.push({ event, data: data.length ? JSON.parse(data.join('\n')) : null }); } catch { /* skip a malformed event */ }
  }
  return { events, carry: rest };
}

// Readable text for failures the server didn't explain (never raw codes like server_error).
const STATUS_TEXT = { 400: '请求格式不对，请刷新页面后再试。', 403: '请在本站页面里提问。', 404: 'AI 接口不存在，请刷新页面。', 429: '提问太频繁，请稍等片刻再试。', 503: 'AI 暂未开通。' };

// A config that could not be read (network, 5xx) is not "AI 暂未开通": it carries error: true, so the
// page can say so and offer 重试; the failure is not memoized, so the next call asks again.
let config = null;
export function aiConfig() {
  config ||= fetch(apiURL('/api/ai/config'), { headers: { accept: 'application/json' } })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .catch(() => { config = null; return { enabled: false, error: true, models: [], default: null }; });
  return config;
}

// onEvent(event, data) for meta / thinking / delta / done / error. Rejects with ApiError(status)
// when the request itself fails (status 0 = network), and with an AbortError when aborted.
// images: the case's photos (data URLs), sent on every turn; omitted when there are none.
// provider: the chosen model's provider, whose key (if the front end has one) goes with the request.
export async function ask({ messages, model, provider, think, signal, images = [] }, onEvent) {
  let res;
  try {
    const headers = { 'content-type': 'application/json', ...(await aiHeaders(provider)) };
    res = await fetch(apiURL('/api/ai/chat'), { method: 'POST', headers, body: JSON.stringify({ messages, model, think, ...(images.length ? { images } : {}) }), signal });
  } catch (e) {
    if (e?.name === 'AbortError') throw e;
    throw new ApiError(0, '网络连接失败');
  }
  if (!res.ok) {
    let msg = '';
    try { msg = (await res.json()).message ?? ''; } catch { /* not JSON */ }
    throw new ApiError(res.status, msg || STATUS_TEXT[res.status] || (res.status >= 500 ? 'AI 服务暂时不可用，请稍后再试。' : '这次请求没有成功，请刷新页面后再试。'));
  }
  const reader = res.body.getReader(), dec = new TextDecoder();
  let carry = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const r = parseSSE(dec.decode(value, { stream: true }), carry);
    carry = r.carry;
    for (const e of r.events) onEvent(e.event, e.data);
  }
}
