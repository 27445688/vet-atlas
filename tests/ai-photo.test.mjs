import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitSize, isPhoto, MAX_PHOTOS } from '../src/ai/photo.js';

test('照片压缩尺寸：长边不超过 1024，保持比例，不放大', () => {
  assert.deepEqual(fitSize(4032, 3024), { w: 1024, h: 768 });
  assert.deepEqual(fitSize(800, 600), { w: 800, h: 600 });
  assert.deepEqual(fitSize(1000, 3000), { w: 341, h: 1024 });
});

test('照片数据的格式检查与上限', () => {
  assert.equal(MAX_PHOTOS, 10);
  assert.equal(isPhoto('data:image/jpeg;base64,/9j/AAAA'), true);
  assert.equal(isPhoto('data:image/gif;base64,R0lG'), false);
  assert.equal(isPhoto('https://example.com/a.jpg'), false);
  assert.equal(isPhoto(5), false);
});

test('压缩到上限以内：先降质量，再缩尺寸，直到小于上限；细节多的相机照片也能进来', async () => {
  const { encodeWithin } = await import('../src/ai/photo.js');
  // a fake encoder: the size grows with the pixels and the quality
  const calls = [];
  const encode = (w, h, q) => { calls.push([w, h, q]); return 'x'.repeat(Math.round(w * h * q * 0.9)); };
  const bytes = (s) => s.length;
  const small = encodeWithin(encode, 1024, 768, 2_000_000, bytes);
  assert.deepEqual(calls[0], [1024, 768, 0.82], '先用最好的质量');
  assert.equal(calls.length, 1);
  calls.length = 0;
  const fitted = encodeWithin(encode, 1024, 768, 380_000, bytes);
  assert.ok(bytes(fitted) <= 380_000);
  assert.ok(calls.length > 1);
  assert.ok(calls.every(([w, h]) => w / h > 1.33 && w / h < 1.34), '一直保持比例');
  assert.ok(calls.at(-1)[2] >= 0.5, '质量不低于 0.5，宁可缩尺寸');
  assert.throws(() => encodeWithin(() => 'x'.repeat(10_000_000), 1024, 768, 380_000, bytes), /size/, '实在压不下去才报太大');
});

test('能打开的格式都收：JPEG、PNG、HEIC/HEIF、WebP、AVIF、GIF、TIFF、BMP（选文件时类型为空也认扩展名）', async () => {
  const { looksLikePhoto } = await import('../src/ai/photo.js');
  for (const name of ['a.jpg', 'a.JPEG', 'b.png', 'c.heic', 'c.HEIF', 'd.webp', 'e.avif', 'f.gif', 'g.tif', 'g.tiff', 'h.bmp']) assert.equal(looksLikePhoto({ type: '', name }), true, name);
  assert.equal(looksLikePhoto({ type: 'image/heic', name: 'x' }), true);
  assert.equal(looksLikePhoto({ type: 'application/pdf', name: 'a.pdf' }), false);
  assert.equal(looksLikePhoto({ type: '', name: 'notes.txt' }), false);
});
