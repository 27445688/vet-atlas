// Streaming chat over the OpenAI-compatible API that Alibaba Cloud (DashScope), Google Gemini and
// DeepSeek all offer; `extra` carries the provider's own fields (how thinking is switched, a larger
// output budget). Yields { type: 'thinking' } once when the model starts reasoning,
// { type: 'delta', text } for answer text, then { type: 'done' } — or
// { type: 'done', truncated: 'length' | 'content_filter' } when the provider cut the answer off.
// Failures throw AiError with a short code the handler turns into a readable message.
export class AiError extends Error {
  constructor(code, message = '', status = 0) { super(message || code); this.code = code; this.status = status; }
}

const MAX_TOKENS = 2400;
// What a provider's failure means, however it words it. A bad key is 401/403 for most, but a 400
// naming the API key for Gemini; 429 can mean "slow down" or "this project has no quota for the
// model" (e.g. a paid-only model on a free key); Anthropic answers an empty balance with a 400.
export function errorCode(status, detail = '') {
  if (status === 401 || status === 403 || (status === 400 && /api[ _-]?key/i.test(detail))) return 'auth';
  if (status === 402 || (status === 429 && /quota|billing|insufficient|balance/i.test(detail)) || (status === 400 && /credit balance/i.test(detail))) return 'quota';
  return status === 429 ? 'busy' : status === 400 ? 'bad_request' : 'upstream';
}

export async function* streamChat({ baseUrl, key, model, messages, extra = {}, fetchImpl = fetch, signal }) {
  const res = await fetchImpl(`${String(baseUrl).replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, messages, stream: true, stream_options: { include_usage: true }, max_tokens: MAX_TOKENS, ...extra }),
    signal,
  });
  if (!res.ok) {
    // Providers word errors differently: {error:{message}}, [{error:{message}}] (Gemini) or plain text.
    let detail = '';
    try {
      const text = await res.text();
      try { const j = JSON.parse(text), e = Array.isArray(j) ? j[0] : j; detail = e?.error?.message ?? e?.message ?? text; } catch { detail = text; }
    } catch { /* no body */ }
    detail = String(detail).slice(0, 300);
    throw new AiError(errorCode(res.status, detail), detail, res.status);
  }
  // A provider that ignores stream: true (or fails with a 200) answers with one JSON body.
  if (/application\/json/i.test(res.headers.get('content-type') ?? '')) {
    let j = null;
    try { j = await res.json(); } catch { /* not JSON after all */ }
    const e = Array.isArray(j) ? j[0] : j, choice = e?.choices?.[0], text = choice?.message?.content;
    if (!text) throw new AiError('upstream', String(e?.error?.message ?? e?.message ?? 'unexpected non-stream response').slice(0, 300), res.status);
    yield { type: 'delta', text };
    const reason = choice.finish_reason;
    yield reason === 'length' || reason === 'content_filter' ? { type: 'done', truncated: reason } : { type: 'done' };
    return;
  }
  const reader = res.body.getReader(), dec = new TextDecoder();
  let buf = '', thinking = false, finished = false, truncated = null;
  const end = () => (truncated ? { type: 'done', truncated } : { type: 'done' });
  // If the reader of this generator stops early (the visitor closed the page), cancel upstream too,
  // so generation and billing stop.
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') { yield end(); return; }
        let j;
        try { j = JSON.parse(data); } catch { continue; }
        if (j.error) throw new AiError('upstream', j.error.message ?? '');
        const d = j.choices?.[0]?.delta ?? {};
        if (d.reasoning_content && !thinking) { thinking = true; yield { type: 'thinking' }; }
        if (d.content) yield { type: 'delta', text: d.content };
        const reason = j.choices?.[0]?.finish_reason;
        if (reason) {
          finished = true;
          // Out of output budget, or stopped by the provider's safety filter: the answer is incomplete.
          if (reason === 'length' || reason === 'content_filter') truncated = reason;
        }
      }
    }
    // Gemini's compatible stream may close without [DONE]; a finish_reason means the answer ended.
    if (finished) { yield end(); return; }
  } finally { reader.cancel().catch(() => {}); }
  throw new AiError('interrupted'); // the connection closed before the answer finished
}
