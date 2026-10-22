// Where 病例助手 keeps its conversation (sessionStorage: this tab only) and how site search hands it a
// question. Shared by the page (views/ask.js) and the search dialog (search.js).
export const CHAT_KEY = 'va-ai';
const PENDING_KEY = 'va-ai-pending';

export const hasSavedChat = () => { try { return !!JSON.parse(sessionStorage.getItem(CHAT_KEY))?.turns?.length; } catch { return false; } };
// false when storage is unavailable; the caller then passes the text in the address (which only fills the box).
export const handOver = (text) => { try { sessionStorage.setItem(PENDING_KEY, text); return true; } catch { return false; } };
// The handed-over question, asked once.
export const takePending = () => { try { const q = sessionStorage.getItem(PENDING_KEY); sessionStorage.removeItem(PENDING_KEY); return q; } catch { return null; } };
