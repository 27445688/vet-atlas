// Claude (Anthropic) for 病例助手, through the official SDK. The other providers share the OpenAI-
// compatible API (stream.js); Claude has its own Messages API, so this file turns the shared message
// list into its shape and its stream back into the same events: { type: 'thinking' } once when the
// model starts reasoning, { type: 'delta', text }, then { type: 'done' } or
// { type: 'done', truncated: 'length' | 'content_filter' }. Failures throw AiError like stream.js.
import Anthropic from '@anthropic-ai/sdk';
import { AiError, errorCode } from './stream.js';

// Thinking counts against max_tokens; a long case with photos still fits well inside.
const MAX_TOKENS = 16000;

// The shared list ([system, …user/assistant], photos as OpenAI image_url parts with data URLs) →
// { system, messages } for the Messages API, photos as base64 image blocks.
export function toClaude(list) {
  const system = list.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
  const part = (p) => {
    if (p.type !== 'image_url') return p;
    const [, mediaType, data] = /^data:([^;]+);base64,(.*)$/s.exec(p.image_url.url) ?? [];
    return { type: 'image', source: { type: 'base64', media_type: mediaType, data } };
  };
  const messages = list.filter((m) => m.role !== 'system').map((m) => ({ role: m.role, content: Array.isArray(m.content) ? m.content.map(part) : m.content }));
  return { system, messages };
}

// The SDK's typed errors → the site's error codes (handler.js words them for the visitor). Two 400s
// have no class of their own and are read from the message: an empty balance (errorCode), and a key
// made outside any workspace, which the API refuses unless told which workspace to bill.
function codeOf(e) {
  if (e instanceof Anthropic.BadRequestError && /scoped to a workspace|anthropic-workspace-id/i.test(e.message)) return 'workspace';
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return 'auth';
  if (e instanceof Anthropic.RateLimitError) return 'busy';
  if (e instanceof Anthropic.APIConnectionError) return 'upstream';
  if (e instanceof Anthropic.APIError) return errorCode(e.status ?? 0, e.message);
  return 'upstream';
}

// key: the server's ANTHROPIC_API_KEY or the visitor's own; think: 深度思考 (higher effort).
// Thinking is adaptive (the model decides how much); its text isn't shown, only that it started.
// fallbacks: 'default' — if a safety classifier declines, the API answers with a fallback model in
// the same request instead of stopping.
export async function* streamClaude({ key, model, messages, think = false, fetchImpl = fetch, signal }) {
  const client = new Anthropic({ apiKey: key, fetch: fetchImpl, maxRetries: 0 });
  const { system, messages: msgs } = toClaude(messages);
  let thinking = false, stop = null;
  try {
    const stream = client.beta.messages.stream({
      model, max_tokens: MAX_TOKENS, system, messages: msgs,
      thinking: { type: 'adaptive' },
      output_config: { effort: think ? 'high' : 'low' },
      cache_control: { type: 'ephemeral' }, // a follow-up reuses the case card and its photos
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    }, { signal });
    for await (const ev of stream) {
      if (ev.type === 'content_block_start' && ev.content_block.type === 'thinking' && !thinking) { thinking = true; yield { type: 'thinking' }; }
      else if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta' && ev.delta.text) yield { type: 'delta', text: ev.delta.text };
      else if (ev.type === 'message_delta' && ev.delta.stop_reason) stop = ev.delta.stop_reason;
    }
  } catch (e) {
    if (e instanceof Anthropic.APIUserAbortError) throw new AiError('interrupted');
    throw new AiError(codeOf(e), String(e?.message ?? '').slice(0, 300), e?.status ?? 0);
  }
  if (!stop) throw new AiError('interrupted'); // the connection closed before the answer finished
  yield stop === 'max_tokens' ? { type: 'done', truncated: 'length' } : stop === 'refusal' ? { type: 'done', truncated: 'content_filter' } : { type: 'done' };
}

// Is this key usable? Lists the models: no conversation, no cost.
export async function checkClaudeKey(key, { fetchImpl = fetch, signal } = {}) {
  try {
    await new Anthropic({ apiKey: key, fetch: fetchImpl, maxRetries: 0 }).models.list({ limit: 1 }, { signal });
    return { ok: true };
  } catch (e) {
    return { ok: false, code: e instanceof Anthropic.APIConnectionError ? 'network' : codeOf(e) };
  }
}
