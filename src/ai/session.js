// Where 病例助手 keeps its conversation and how site search hands it a question. Shared by the page
// (views/ask.js), the search dialog (search.js) and the iOS app, which keeps the conversation across
// launches (localStorage) where the website keeps it for the tab (sessionStorage).
export const CHAT_KEY = 'va-ai';
const PENDING_KEY = 'va-ai-pending';

let getStorage = () => globalThis.sessionStorage;
export const configureChatStorage = (fn) => { getStorage = fn; };
export const chatStorage = () => getStorage();

export const hasSavedChat = () => { try { return !!JSON.parse(chatStorage().getItem(CHAT_KEY))?.turns?.length; } catch { return false; } };
// false when storage is unavailable; the caller then passes the text in the address (which only fills the box).
export const handOver = (text) => { try { chatStorage().setItem(PENDING_KEY, text); return true; } catch { return false; } };
// The handed-over question, asked once.
export const takePending = () => { try { const s = chatStorage(), q = s.getItem(PENDING_KEY); s.removeItem(PENDING_KEY); return q; } catch { return null; } };
