// Browser side of /api/ai: the config (memoized, retried after a failure) and a streaming ask().
import { ApiError } from '../kb.js';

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

let config = null;
export function aiConfig() {
  config ||= fetch('/api/ai/config', { headers: { accept: 'application/json' } })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .catch(() => { config = null; return { enabled: false, models: [], default: null }; });
  return config;
}

// onEvent(event, data) for meta / thinking / delta / done / error. Rejects with ApiError(status)
// when the request itself fails (status 0 = network), and with an AbortError when aborted.
export async function ask({ messages, model, think, signal }, onEvent) {
  let res;
  try {
    res = await fetch('/api/ai/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages, model, think }), signal });
  } catch (e) {
    if (e?.name === 'AbortError') throw e;
    throw new ApiError(0, '网络连接失败');
  }
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try { const j = await res.json(); msg = j.message || j.error || msg; } catch { /* not JSON */ }
    throw new ApiError(res.status, msg);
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
