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
