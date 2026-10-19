import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { fitDistance, focusDistance } from '../src/three/fit.js';

// A dog-shaped box: long, low, narrow; viewed obliquely like the default 3D view.
const box = new THREE.Box3(new THREE.Vector3(-1.1, 0.1, -0.25), new THREE.Vector3(1.0, 1.1, 0.25));
const center = box.getCenter(new THREE.Vector3());
const dir = new THREE.Vector3(-0.55, 0.35, 1).normalize();
const extent = (dist, aspect) => {
  const cam = new THREE.PerspectiveCamera(30, aspect, 0.01, 100);
  cam.position.copy(center).addScaledVector(dir, dist); cam.lookAt(center); cam.updateMatrixWorld();
  const pts = [];
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) pts.push(new THREE.Vector3(x, y, z).project(cam));
  return Math.max(...pts.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y))));
};

test('竖屏手机：模型完整落在画面里（不再切掉鼻子），横屏不比原来更远', () => {
  for (const aspect of [0.46, 0.67, 0.8]) {
    const d = fitDistance(box, center, dir, 30, aspect);
    assert.ok(extent(d, aspect) <= 0.93, `aspect ${aspect}: ${extent(d, aspect).toFixed(2)}`);
  }
  const wide = fitDistance(box, center, dir, 30, 1.6), size = box.getSize(new THREE.Vector3()).length();
  assert.ok(Math.abs(wide - size * 1.55) < 1e-6, '宽屏保持原来的取景距离');
  assert.ok(fitDistance(box, center, dir, 30, 0.67) > wide);
});

test('聚焦一个结构时按屏幕宽高比退后：竖屏手机上大结构（皮肤）不再被切掉头尾，上限是可缩放的最远距离', () => {
  const fov = 30;
  const wide = focusDistance(0.5, fov, 1.6), tall = focusDistance(0.5, fov, 0.46);
  assert.ok(tall > wide * 1.5, `竖屏 ${tall.toFixed(2)}，横屏 ${wide.toFixed(2)}`);
  assert.ok(tall > 5, '不再限死在 5');
  assert.equal(focusDistance(3, fov, 0.46), 9, '最远不超过可缩放的距离');
  assert.equal(focusDistance(0.01, fov, 1.6), 0.75, '很小的结构保持最近距离');
  assert.ok(Math.abs(wide - (0.5 / Math.tan((fov * Math.PI) / 360)) * 1.9) < 1e-9, '横屏的取景不变');
});
