// 病例历史's files: the native plugin `CaseFiles` (ios/App/App/CaseFilesPlugin.swift), every write
// atomic, under Application Support/cases. In a browser, during development, only in this page's memory.
import { registerPlugin, Capacitor } from '@capacitor/core';

const native = registerPlugin('CaseFiles');
const memory = new Map();
const inMemory = {
  read: async (path) => memory.get(path) ?? null,
  write: async (path, data) => { memory.set(path, data); },
  remove: async (path) => { for (const p of [...memory.keys()]) if (p === path || p.startsWith(`${path}/`)) memory.delete(p); },
  list: async (dir) => ({ names: [...new Set([...memory.keys()].filter((p) => p.startsWith(`${dir}/`)).map((p) => p.slice(dir.length + 1).split('/')[0]))] }),
};

export function caseFiles() {
  if (!Capacitor.isPluginAvailable('CaseFiles')) {
    return { read: inMemory.read, write: inMemory.write, readPhoto: inMemory.read, writePhoto: inMemory.write, remove: inMemory.remove, list: async (dir) => (await inMemory.list(dir)).names };
  }
  return {
    read: async (path) => (await native.read({ path })).data ?? null,
    write: (path, data) => native.write({ path, data }),
    readPhoto: async (path) => (await native.read({ path, base64: true })).data ?? null,
    writePhoto: (path, data) => native.write({ path, data, base64: true }),
    remove: (path) => native.remove({ path }),
    list: async (path) => (await native.list({ path })).names ?? [],
  };
}
