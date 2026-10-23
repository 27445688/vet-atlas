// The visitor's own AI keys, one per provider. In the app they live in the iOS Keychain (the native
// plugin `Keychain`, ios/App/App/KeychainPlugin.swift); in a browser, during development, only in this
// page's memory: never on disk.
import { registerPlugin, Capacitor } from '@capacitor/core';
import { PROVIDERS_UI, cleanKey, maskKey } from './settings-model.js';

const Keychain = registerPlugin('Keychain');
const memory = new Map();
const slot = (provider) => `ai-key:${provider}`;

export const isNative = () => Capacitor.isNativePlatform();

export async function get(provider) {
  if (!isNative()) return memory.get(provider) ?? null;
  try { return (await Keychain.get({ key: slot(provider) }))?.value || null; } catch { return null; }
}
// An empty value removes the key.
export async function set(provider, value) {
  const v = cleanKey(value);
  if (!v) return remove(provider);
  if (isNative()) await Keychain.set({ key: slot(provider), value: v });
  else memory.set(provider, v);
}
export async function remove(provider) {
  if (isNative()) await Keychain.remove({ key: slot(provider) });
  else memory.delete(provider);
}

// { provider: '····末四位' | null } for every provider; the whole key never leaves this module except
// on its way into a request.
export async function status() {
  return Object.fromEntries(await Promise.all(PROVIDERS_UI.map(async (p) => [p.id, maskKey(await get(p.id))])));
}
export async function filled() {
  return new Set(Object.entries(await status()).filter(([, v]) => v).map(([k]) => k));
}
