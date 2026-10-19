// Streaming chat over the OpenAI-compatible API that Alibaba Cloud (DashScope) and Google Gemini
// both offer; `extra` carries the provider's own fields (how thinking is switched). Yields
// { type: 'thinking' } once when the model starts reasoning, { type: 'delta', text } for answer
// text, then { type: 'done' }. Failures throw AiError with a short code the handler turns into
// a readable message.
export class AiError extends Error {
  constructor(code, message = '', status = 0) { super(message || code); this.code = code; this.status = status; }
}

const MAX_TOKENS = 2400;
const codeOf = (status) => (status === 401 || status === 403 ? 'auth' : status === 402 ? 'quota' : status === 429 ? 'busy' : status === 400 ? 'bad_request' : 'upstream');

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
    // 429 can mean "slow down" or "this project has no quota for the model" (e.g. a paid-only model on a free key).
    const code = res.status === 429 && /quota|billing/i.test(detail) ? 'quota' : codeOf(res.status);
    throw new AiError(code, detail, res.status);
  }
  const reader = res.body.getReader(), dec = new TextDecoder();
  let buf = '', thinking = false, finished = false;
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
        if (data === '[DONE]') { yield { type: 'done' }; return; }
        let j;
        try { j = JSON.parse(data); } catch { continue; }
        if (j.error) throw new AiError('upstream', j.error.message ?? '');
        const d = j.choices?.[0]?.delta ?? {};
        if (d.reasoning_content && !thinking) { thinking = true; yield { type: 'thinking' }; }
        if (d.content) yield { type: 'delta', text: d.content };
        if (j.choices?.[0]?.finish_reason) finished = true;
      }
    }
    // Gemini's compatible stream may close without [DONE]; a finish_reason means the answer is complete.
    if (finished) { yield { type: 'done' }; return; }
  } finally { reader.cancel().catch(() => {}); }
  throw new AiError('interrupted'); // the connection closed before the answer finished
}
