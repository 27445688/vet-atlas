// Alibaba Cloud Model Studio (DashScope), OpenAI-compatible streaming chat. Yields
// { type: 'thinking' } once when the model starts reasoning, { type: 'delta', text } for answer
// text, then { type: 'done' }. Failures throw AiError with a short code the handler turns into
// a readable message.
export class AiError extends Error {
  constructor(code, message = '') { super(message || code); this.code = code; }
}

const MAX_TOKENS = 2400, THINKING_BUDGET = 4000;
const codeOf = (status) => (status === 401 || status === 403 ? 'auth' : status === 429 ? 'busy' : status === 400 ? 'bad_request' : 'upstream');

export async function* streamChat({ baseUrl, key, model, messages, think, fetchImpl = fetch, signal }) {
  const res = await fetchImpl(`${String(baseUrl).replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    // The current Qwen models think by default, so enable_thinking is always sent explicitly.
    body: JSON.stringify({
      model, messages, stream: true, stream_options: { include_usage: true },
      enable_thinking: !!think, max_tokens: MAX_TOKENS, ...(think ? { thinking_budget: THINKING_BUDGET } : {}),
    }),
    signal,
  });
  if (!res.ok) {
    let detail = '';
    try { const j = await res.json(); detail = j?.error?.message ?? j?.message ?? ''; } catch { /* not JSON */ }
    throw new AiError(codeOf(res.status), detail);
  }
  const reader = res.body.getReader(), dec = new TextDecoder();
  let buf = '', thinking = false;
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
      }
    }
  } finally { reader.cancel().catch(() => {}); }
  throw new AiError('interrupted'); // the connection closed before [DONE]
}
