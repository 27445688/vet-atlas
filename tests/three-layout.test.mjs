import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildAnimal } from '../src/three/animal.js';
import { explodeOffset, restBounds, cutPlane, meshCutPlane, cutAway } from '../src/three/layout.js';

// The model as the viewer builds it: one mesh per part under a root group, pushed out by `explode`.
const built = new Map();
function model(species, sex, explode) {
  const key = species + sex;
  if (!built.has(key)) {
    const root = new THREE.Group();
    built.set(key, buildAnimal(species, sex).map((p) => {
      const m = new THREE.Mesh(p.geo, new THREE.MeshBasicMaterial());
      p.geo.computeBoundingSphere();
      m.userData = { id: p.id, kind: p.kind, center: p.geo.boundingSphere.center.clone(), explode: explodeOffset(p.id, species) };
      root.add(m);
      return m;
    }));
  }
  const meshes = built.get(key);
  for (const m of meshes) m.position.copy(m.userData.explode).multiplyScalar(explode);
  meshes[0].parent.updateMatrixWorld(true);
  return meshes;
}

test('拆解后剖切：每个器官按自己的位移剖切，未拆解时保留的器官拆解后仍然保留', () => {
  for (const species of ['dog', 'cat']) {
    const rest = model(species, 'male', 0);
    const center = restBounds(rest).getCenter(new THREE.Vector3());
    for (const mode of ['sagittal', 'transverse', 'dorsal']) for (const value of [-0.5, 0, 0.5]) {
      const base = cutPlane(mode, value, center);
      const lost = [];
      for (const explode of [0.35, 1]) for (const m of model(species, 'male', explode)) {
        if (base.distanceToPoint(m.userData.center) < 0) continue; // cut away before exploding too
        const plane = meshCutPlane(base, m.position);
        const now = m.userData.center.clone().add(m.position);
        if (plane.distanceToPoint(now) < -1e-9) lost.push(`${m.userData.id}@${explode}`);
      }
      assert.deepEqual(lost, [], `${species} ${mode} ${value}: 拆解后被切掉的器官`);
    }
  }
});

test('剖切面随位移平移：同一个解剖位置的点到切面的距离不变', () => {
  const base = cutPlane('sagittal', 0.2, new THREE.Vector3());
  const offset = new THREE.Vector3(0.1, -0.3, -0.8);
  for (const p of [[0, 0, 0], [0.3, 0.5, 0.1], [-1, 0.2, -0.4]]) {
    const at = new THREE.Vector3(...p);
    const d0 = base.distanceToPoint(at);
    const d1 = meshCutPlane(base, offset).distanceToPoint(at.clone().add(offset));
    assert.ok(Math.abs(d0 - d1) < 1e-12, `${p}: ${d0} vs ${d1}`);
  }
  assert.equal(meshCutPlane(base, new THREE.Vector3()).constant, base.constant, '没有位移的结构（皮肤）用原切面');
});

test('模型的取景范围不受拆解程度影响（换模型时拆解着也不会取错景）', () => {
  for (const [species, sex] of [['dog', 'male'], ['cat', 'female']]) {
    const rest = restBounds(model(species, sex, 0));
    for (const explode of [0.5, 1]) {
      const box = restBounds(model(species, sex, explode));
      assert.ok(box.min.distanceTo(rest.min) < 1e-9 && box.max.distanceTo(rest.max) < 1e-9,
        `${species} 拆解 ${explode}: ${box.min.toArray()} ${box.max.toArray()} ≠ ${rest.min.toArray()} ${rest.max.toArray()}`);
    }
  }
});

test('剖切把一个结构整个切掉时能判断出来（这时不再显示它的名称标签）', () => {
  const keepFront = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0); // kept side: z >= 0
  assert.equal(cutAway(keepFront, new THREE.Vector3(0, 0, -1), 0.5), true);
  assert.equal(cutAway(keepFront, new THREE.Vector3(0, 0, -0.3), 0.5), false, '只切掉一部分');
  assert.equal(cutAway(keepFront, new THREE.Vector3(0, 0, 1), 0.5), false);
});
