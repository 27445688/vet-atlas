// What a case photo may be. Checked by the page before sending (photo.js) and again by the Worker on
// arrival (worker/ai/handler.js): JPEG/PNG/WebP base64 data URLs, at most MAX_PHOTOS per case and
// MAX_PHOTO_BYTES each.
export const MAX_PHOTOS = 10;
export const MAX_PHOTO_BYTES = 400 * 1024;
export const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
export const isPhoto = (v) => typeof v === 'string' && PHOTO.test(v);
// Decoded size of a data URL's base64 payload, in bytes.
export function photoBytes(dataUrl) {
  const s = String(dataUrl), b64 = s.slice(s.indexOf(',') + 1);
  return Math.floor((b64.length * 3) / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
}
