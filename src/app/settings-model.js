// What 设置 decides, without a screen: the providers whose keys the visitor can fill in, which models
// those keys open, the default model, and how a key test reads.
export const PROVIDERS_UI = [
  { id: 'dashscope', name: '阿里云百炼（通义千问）' },
  { id: 'gemini', name: 'Google Gemini' },
  { id: 'deepseek', name: 'DeepSeek' },
];

// A pasted key often carries a space or a line break at either end.
export const cleanKey = (s) => String(s ?? '').trim();
export const maskKey = (v) => (v ? `····${v.slice(-4)}` : null);

// The catalog's models whose provider has a key here; the default is the visitor's choice while it
// is still among them, else the first.
export const modelsForKeys = (catalog, filled) => (catalog ?? []).filter((m) => filled.has(m.provider));
export const defaultModel = (pref, models) => (models.some((m) => m.id === pref) ? pref : models[0]?.id ?? null);

export const MODEL_KEY = 'va-model';
export const loadModelPref = (storage) => { try { return storage.getItem(MODEL_KEY); } catch { return null; } };
export const saveModelPref = (storage, id) => { try { storage.setItem(MODEL_KEY, id); } catch { /* memory only */ } };

// POST /api/ai/check → { ok } or { ok: false, code }.
const CHECK_TEXT = { auth: 'key 无效或已过期', quota: '额度或余额不足', network: '网络连接失败', busy: '服务商繁忙，稍后再试', upstream: '服务商暂时不可用' };
export const checkText = (res) => (res?.ok ? '可用' : CHECK_TEXT[res?.code] ?? CHECK_TEXT.upstream);
