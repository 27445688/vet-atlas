// Selectable models. Set AI_MODELS in wrangler.toml as "id:label,id:label"; the first is the default.
// Initial list: Alibaba Cloud Model Studio's current Qwen flagship, balanced and fast models (2026-10).
export const DEFAULT_MODELS = 'qwen3.8-max:Qwen3.8-Max（最新旗舰）,qwen3.7-plus:Qwen3.7-Plus（均衡）,qwen3.8-flash:Qwen3.8-Flash（最快）';

export function parseModels(str) {
  const list = String(str || DEFAULT_MODELS).split(',').map((p) => p.trim()).filter(Boolean).map((p) => {
    const i = p.indexOf(':');
    return i < 0 ? { id: p, label: p } : { id: p.slice(0, i).trim(), label: p.slice(i + 1).trim() || p.slice(0, i).trim() };
  }).filter((m) => m.id);
  return list.length ? list : parseModels(DEFAULT_MODELS);
}
