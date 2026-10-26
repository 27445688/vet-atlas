// The phone's 病例历史: one store for the whole app (case-store.js), its files through the native
// plugin, the open case's id in localStorage, entry links in answers named from the knowledge.
import { createCaseStore } from './case-store.js';
import { caseFiles } from './case-files.js';
import { kb } from '../kb.js';

let store = null;
export const myCases = () => (store ??= createCaseStore({ files: caseFiles(), prefs: globalThis.localStorage, nameOf: (id) => kb.get(id)?.name }));
// Tests use a store of their own (null: the real one again).
export const _useCases = (s) => { store = s; };
