import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepExplode } from '../src/three/anim.js';

test('拆解滑块：平时逐帧缓动到目标值', () => {
  let x = 0, frames = 0;
  const first = stepExplode(0, 1, 1 / 60);
  assert.ok(first > 0 && first < 0.5, `第一帧只走一小步：${first}`);
  while (x !== 1 && frames < 600) { x = stepExplode(x, 1, 1 / 60); frames++; }
  assert.equal(x, 1, '最终正好停在目标值');
  assert.ok(frames > 10, `缓动用了 ${frames} 帧`);
});

test('减少动态效果（prefers-reduced-motion）时，拆解一步到位', () => {
  assert.equal(stepExplode(0, 1, 1 / 60, true), 1);
  assert.equal(stepExplode(0.8, 0.2, 1 / 60, true), 0.2);
});
