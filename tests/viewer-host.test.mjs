import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getViewer, _setLoader, webglOK } from '../src/viewerHost.js';

test('3D 代码下载失败后，再次 getViewer() 会重新下载，而不是一直返回同一个失败', async () => {
  let calls = 0;
  class AnatomyViewer { constructor(o) { this.o = o; } }
  _setLoader(async () => { calls++; if (calls === 1) throw new TypeError('Failed to fetch dynamically imported module'); return { AnatomyViewer }; });
  await assert.rejects(getViewer(), /dynamically imported module/);
  const v = await getViewer();
  assert.ok(v instanceof AnatomyViewer);
  assert.equal(typeof v.o.nameOf, 'function');
  assert.equal(await getViewer(), v, '成功之后沿用同一个查看器');
  assert.equal(calls, 2);
});

test('WebGL 渲染器创建时报错后，再次 getViewer() 会重新创建', async () => {
  let made = 0;
  class AnatomyViewer { constructor() { if (++made === 1) throw new Error('Error creating WebGL context.'); } }
  _setLoader(async () => ({ AnatomyViewer }));
  await assert.rejects(getViewer(), /WebGL context/);
  assert.ok((await getViewer()) instanceof AnatomyViewer);
  assert.equal(made, 2);
});

test('加载器同步抛错也算一次失败，可以重试', async () => {
  let calls = 0;
  class AnatomyViewer {}
  _setLoader(() => { if (++calls === 1) throw new Error('boom'); return Promise.resolve({ AnatomyViewer }); });
  await assert.rejects(getViewer(), /boom/);
  assert.ok((await getViewer()) instanceof AnatomyViewer);
});

test('webglOK：检测成功后记住结果，检测用的 WebGL 上下文立即释放；失败不记住（下次再试）', () => {
  let made = 0, lost = 0, ok = false;
  const ctx = { getExtension: (n) => (n === 'WEBGL_lose_context' ? { loseContext: () => { lost++; } } : null) };
  globalThis.document = { createElement: () => { made++; return { getContext: () => (ok ? ctx : null) }; } };
  try {
    assert.equal(webglOK(), false); assert.equal(webglOK(), false);
    assert.equal(made, 2, '失败不记住');
    ok = true;
    assert.equal(webglOK(), true); assert.equal(webglOK(), true);
    assert.equal(made, 3, '成功后不再新建上下文');
    assert.equal(lost, 1, '检测用的上下文被释放');
  } finally { delete globalThis.document; }
});
