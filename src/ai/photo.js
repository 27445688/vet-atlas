// Photos for 病例助手: shrunk in the browser (the original never leaves it) to a JPEG the Worker
// accepts (worker/ai/handler.js: JPEG/PNG/WebP data URLs, ≤ 400 KB each, ≤ 10 per case).
export const MAX_PHOTOS = 10;
const MAX_SIDE = 1024, LIMIT = 380 * 1024; // a little under the Worker's 400 KB

const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
export const isPhoto = (v) => typeof v === 'string' && PHOTO.test(v);

// Long side at most `max`, aspect ratio kept, never enlarged.
export function fitSize(w, h, max = MAX_SIDE) {
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

const bytesOf = (dataUrl) => Math.floor(((dataUrl.length - dataUrl.indexOf(',') - 1) * 3) / 4);

// File → JPEG data URL. Rejects with Error('decode') when the browser can't open the file (for example
// HEIC outside Safari). Phone photos are turned upright from their EXIF orientation.
export async function compressPhoto(file) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error('decode'); }
  const { w, h } = fitSize(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); // transparent PNGs get a white background, not black
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  let url = canvas.toDataURL('image/jpeg', 0.82);
  if (bytesOf(url) > LIMIT) url = canvas.toDataURL('image/jpeg', 0.7);
  if (bytesOf(url) > LIMIT) throw new Error('size');
  return url;
}
