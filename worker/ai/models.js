// Selectable models and the providers behind them. The list lives in one place: AI_MODELS in
// wrangler.toml ("id:label,id:label"); ids starting with "gemini/" go to Google, "deepseek/" to
// DeepSeek, "anthropic/" to Claude, the rest to Alibaba Cloud. A model is offered only when its provider's key is set; the
// first offered model is the default. Without AI_MODELS no model is offered (AI 暂未开通).

// The first three use the OpenAI-compatible chat API (stream.js); they differ in address, key and how
// thinking is set. Claude has its own API, called through Anthropic's SDK (claude.js).
// Gemini and DeepSeek count reasoning against max_tokens, so their cap is raised: Gemini still
// reasons at low effort (6000), and with thinking on both get 16000. DashScope has its own
// thinking_budget and keeps the default cap (stream.js).
export const PROVIDERS = {
  dashscope: {
    group: '通义千问 · 阿里云', keyVar: 'DASHSCOPE_API_KEY', baseVar: 'DASHSCOPE_BASE_URL', base: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    // The current Qwen models think by default, so thinking is always set explicitly.
    body: (think) => ({ enable_thinking: !!think, ...(think ? { thinking_budget: 4000 } : {}) }),
  },
  gemini: {
    group: 'Gemini · Google', keyVar: 'GEMINI_API_KEY', baseVar: 'GEMINI_BASE_URL', base: 'https://generativelanguage.googleapis.com/v1beta/openai',
    body: (think) => ({ reasoning_effort: think ? 'high' : 'low', max_tokens: think ? 16000 : 6000 }),
  },
  deepseek: {
    group: 'DeepSeek', keyVar: 'DEEPSEEK_API_KEY', baseVar: 'DEEPSEEK_BASE_URL', base: 'https://api.deepseek.com',
    // V4 models think by default; the thinking parameter switches it explicitly.
    body: (think) => (think ? { thinking: { type: 'enabled' }, reasoning_effort: 'high', max_tokens: 16000 } : { thinking: { type: 'disabled' } }),
  },
  anthropic: { group: 'Claude · Anthropic', keyVar: 'ANTHROPIC_API_KEY', sdk: true },
};
export const providerOf = (id) => (id.startsWith('gemini/') ? 'gemini' : id.startsWith('deepseek/') ? 'deepseek' : id.startsWith('anthropic/') ? 'anthropic' : 'dashscope');
export const upstreamId = (id) => id.replace(/^(gemini|deepseek|anthropic)\//, '');

export function parseModels(str) {
  return String(str ?? '').split(',').map((p) => p.trim()).filter(Boolean).map((p) => {
    const i = p.indexOf(':');
    return i < 0 ? { id: p, label: p } : { id: p.slice(0, i).trim(), label: p.slice(i + 1).trim() || p.slice(0, i).trim() };
  }).filter((m) => m.id);
}

// Each offered model carries its platform name (the page groups the list by platform) and whether it
// can see photos: AI_VISION lists those model ids, comma-separated (set from a live test, not from
// the providers' marketing). In local mock mode every model can.
const visionIds = (env) => new Set(String(env.AI_VISION ?? '').split(',').map((s) => s.trim()).filter(Boolean));
// Every model in AI_MODELS with its provider, whatever keys the server has (the iOS app brings its own).
export const catalogModels = (env) => {
  const vision = visionIds(env);
  return parseModels(env.AI_MODELS).map((m) => {
    const provider = providerOf(m.id);
    return { ...m, group: PROVIDERS[provider].group, provider, vision: env.AI_MOCK === '1' || vision.has(m.id) };
  });
};
// The models the server can answer with its own keys (the website's list).
export const availableModels = (env) => catalogModels(env).filter((m) => env.AI_MOCK === '1' || !!env[PROVIDERS[m.provider].keyVar]);
