// What 设置 decides, without a screen: the providers whose keys the visitor can fill in, which models
// those keys open, the default model, and how a key test reads.
export const PROVIDERS_UI = [
  { id: 'dashscope', name: '阿里云百炼（通义千问）' },
  { id: 'gemini', name: 'Google Gemini' },
  { id: 'deepseek', name: 'DeepSeek' },
  { id: 'anthropic', name: 'Anthropic Claude' },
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
const CHECK_TEXT = { auth: 'key 无效或已过期', quota: '额度或余额不足', network: '网络连接失败', busy: '服务商繁忙，稍后再试', upstream: '服务商暂时不可用', workspace: '这个 key 没有绑定工作区，请在 Console 的工作区里新建一个' };
export const checkText = (res) => (res?.ok ? '可用' : CHECK_TEXT[res?.code] ?? CHECK_TEXT.upstream);

// Why a key couldn't be saved. code: the Keychain's status, passed on by the native plugin.
const SAVE_TEXT = { '-34018': '这个安装包的签名没有钥匙串权限', '-25308': '设备锁屏时不能写入，解锁后再试' };
export function saveErrorText(e) {
  const code = e?.code != null ? String(e.code) : '';
  if (!/^-?\d+$/.test(code)) return '没能保存，再试一次。';
  return SAVE_TEXT[code] ? `没能保存：${SAVE_TEXT[code]}（错误 ${code}）。` : `没能保存，再试一次（错误 ${code}）。`;
}

// 设置's note under the keys, saying where they are actually kept.
const NOTE_TAIL = '提问时随请求经本站服务器转发给服务商，不保存、不记录。费用记在你自己的账户上。';
export const keyNote = (storages) => (storages.has('file')
  ? `key 只存在这台手机上：这个安装包的签名不支持钥匙串，key 存在 App 自己的受保护存储里（锁屏加密、不进备份）；${NOTE_TAIL}`
  : `key 只存在本机钥匙串；${NOTE_TAIL}`);
