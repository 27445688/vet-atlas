// Photos for 病例助手: shrunk in the browser (the original never leaves it) to a JPEG within the rules
// the Worker checks too (photo-rules.js). Any picture the browser can open goes in (on iPhone: JPEG,
// PNG, HEIC/HEIF, WebP, AVIF, GIF, TIFF, BMP): it is decoded and drawn again as a JPEG.
import { MAX_PHOTOS, MAX_PHOTO_BYTES, isPhoto, photoBytes } from './photo-rules.js';

export { MAX_PHOTOS, isPhoto };
const MAX_SIDE = 1024, LIMIT = MAX_PHOTO_BYTES - 20 * 1024; // a little under the Worker's limit

// Long side at most `max`, aspect ratio kept, never enlarged.
export function fitSize(w, h, max = MAX_SIDE) {
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * k), h: Math.round(h * k) };
}


// A file to try: an image type, or an image's extension (a file picked from Files may come untyped).
const IMAGE_NAME = /\.(jpe?g|png|heic|heif|webp|avif|gif|tiff?|bmp)$/i;
export const looksLikePhoto = (f) => !!f?.type?.startsWith('image/') || IMAGE_NAME.test(f?.name ?? '');

// The first encoding of a w × h picture within `limit` bytes: the best quality first, then lower
// qualities, then smaller sizes (each 80 % of the last, long side down to 480 px). A detailed camera
// photo goes in this way instead of being refused. Throws Error('size') only when nothing fits.
export function encodeWithin(encode, w, h, limit, bytes = photoBytes) {
  for (let k = 1; Math.max(w, h) * k >= 480; k *= 0.8) {
    for (const q of k === 1 ? [0.82, 0.72, 0.62] : [0.72, 0.62]) {
      const url = encode(Math.round(w * k), Math.round(h * k), q);
      if (bytes(url) <= limit) return url;
    }
  }
  throw new Error('size');
}

// The picture, upright (phone photos carry their turn in EXIF): createImageBitmap, or an <img> where
// that can't open the file. Rejects with Error('decode') when neither can (HEIC outside Safari).
async function decode(file) {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    return { source: bmp, w: bmp.width, h: bmp.height, done: () => bmp.close?.() };
  } catch { /* try an <img> */ }
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url;
    await img.decode();
    return { source: img, w: img.naturalWidth, h: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
  } catch { URL.revokeObjectURL(url); throw new Error('decode'); }
}

// File → JPEG data URL within the Worker's limit. Rejects with Error('decode') or Error('size').
export async function compressPhoto(file) {
  const pic = await decode(file);
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  const encode = (w, h, q) => {
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w; canvas.height = h;
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); // transparent PNGs get a white background, not black
      ctx.drawImage(pic.source, 0, 0, w, h);
    }
    return canvas.toDataURL('image/jpeg', q);
  };
  try {
    const { w, h } = fitSize(pic.w, pic.h);
    return encodeWithin(encode, w, h, LIMIT);
  } finally { pic.done(); }
}
