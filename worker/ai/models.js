// Selectable models and the providers behind them. Set AI_MODELS in wrangler.toml as
// "id:label,id:label"; ids starting with "gemini/" go to Google, the rest to Alibaba Cloud.
// A model is offered only when its provider's key is set; the first offered model is the default.
export const DEFAULT_MODELS = 'qwen3.8-max:Qwen3.8-Max（最新旗舰）,qwen3.7-plus:Qwen3.7-Plus（均衡）,qwen3.8-flash:Qwen3.8-Flash（最快）,gemini/gemini-4-argon:Gemini 4 Argon（Google 最新）';

// Both use the OpenAI-compatible chat API; they differ in address, key and how thinking is set.
export const PROVIDERS = {
  dashscope: {
    keyVar: 'DASHSCOPE_API_KEY', baseVar: 'DASHSCOPE_BASE_URL', base: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    // The current Qwen models think by default, so thinking is always set explicitly.
    body: (think) => ({ enable_thinking: !!think, ...(think ? { thinking_budget: 4000 } : {}) }),
  },
  gemini: {
    keyVar: 'GEMINI_API_KEY', baseVar: 'GEMINI_BASE_URL', base: 'https://generativelanguage.googleapis.com/v1beta/openai',
    body: (think) => ({ reasoning_effort: think ? 'high' : 'low' }),
  },
};
export const providerOf = (id) => (id.startsWith('gemini/') ? 'gemini' : 'dashscope');
export const upstreamId = (id) => id.replace(/^gemini\//, '');

export function parseModels(str) {
  const list = String(str || DEFAULT_MODELS).split(',').map((p) => p.trim()).filter(Boolean).map((p) => {
    const i = p.indexOf(':');
    return i < 0 ? { id: p, label: p } : { id: p.slice(0, i).trim(), label: p.slice(i + 1).trim() || p.slice(0, i).trim() };
  }).filter((m) => m.id);
  return list.length ? list : parseModels(DEFAULT_MODELS);
}

export const availableModels = (env) => parseModels(env.AI_MODELS).filter((m) => env.AI_MOCK === '1' || !!env[PROVIDERS[providerOf(m.id)].keyVar]);
