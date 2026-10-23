// The visitor's own AI keys, one per provider. In the app they live in the iOS Keychain, or, when the
// installed build's signature has no keychain rights, in a protected file in the app's own container
// (the native plugin `Keychain`, ios/App/App/KeychainPlugin.swift, decides and says which). In a
// browser, during development, only in this page's memory: never on disk.
import { registerPlugin, Capacitor } from '@capacitor/core';
import { PROVIDERS_UI, cleanKey, maskKey } from './settings-model.js';

let native = registerPlugin('Keychain'), override = null;
const memory = new Map();
const where = new Map(); // provider → 'keychain' | 'file' | 'memory', for the keys that are filled in
const slot = (provider) => `ai-key:${provider}`;

// Tests stand in for the native plugin (null: back to the real one).
export function _setNative(plugin) { override = plugin; where.clear(); }
const plugin = () => override ?? native;
export const isNative = () => !!override || Capacitor.isNativePlatform();

export async function get(provider) {
  if (!isNative()) return memory.get(provider) ?? null;
  try {
    const r = await plugin().get({ key: slot(provider) });
    if (r?.value) where.set(provider, r.storage ?? 'keychain'); else where.delete(provider);
    return r?.value || null;
  } catch { return null; }
}
// An empty value removes the key. → where it was stored ('keychain' | 'file' | 'memory'); throws with
// the native error (its code: the Keychain's status) when it couldn't be stored.
export async function set(provider, value) {
  const v = cleanKey(value);
  if (!v) { await remove(provider); return null; }
  let storage = 'memory';
  if (isNative()) storage = (await plugin().set({ key: slot(provider), value: v }))?.storage ?? 'keychain';
  else memory.set(provider, v);
  where.set(provider, storage);
  return storage;
}
export async function remove(provider) {
  if (isNative()) await plugin().remove({ key: slot(provider) });
  else memory.delete(provider);
  where.delete(provider);
}

// { provider: '····末四位' | null } for every provider; the whole key never leaves this module except
// on its way into a request.
export async function status() {
  return Object.fromEntries(await Promise.all(PROVIDERS_UI.map(async (p) => [p.id, maskKey(await get(p.id))])));
}
export async function filled() {
  return new Set(Object.entries(await status()).filter(([, v]) => v).map(([k]) => k));
}
// Where the filled-in keys are kept (for 设置's note).
export async function storages() {
  await status();
  return new Set(where.values());
}
