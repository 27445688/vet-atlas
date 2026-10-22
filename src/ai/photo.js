// Photos for 病例助手: shrunk in the browser (the original never leaves it) to a JPEG within the rules
// the Worker checks too (photo-rules.js).
import { MAX_PHOTOS, MAX_PHOTO_BYTES, isPhoto, photoBytes } from './photo-rules.js';

export { MAX_PHOTOS, isPhoto };
const MAX_SIDE = 1024, LIMIT = MAX_PHOTO_BYTES - 20 * 1024; // a little under the Worker's limit

// Long side at most `max`, aspect ratio kept, never enlarged.
export function fitSize(w, h, max = MAX_SIDE) {
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * k), h: Math.round(h * k) };
}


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
  if (photoBytes(url) > LIMIT) url = canvas.toDataURL('image/jpeg', 0.7);
  if (photoBytes(url) > LIMIT) throw new Error('size');
  return url;
}
