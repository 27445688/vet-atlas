import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TapTracker, pickCandidates, skinAlpha, SKIN_PICK_MIN } from '../src/three/input.js';

const ev = (pointerId, x, y, extra = {}) => ({ pointerId, clientX: x, clientY: y, pointerType: 'touch', button: 0, buttons: 1, isPrimary: pointerId === 1, ...extra });

test('单指轻点、鼠标左键单击算点选', () => {
  const t = new TapTracker();
  t.down(ev(1, 100, 100)); t.move(ev(1, 102, 101));
  assert.equal(t.up(ev(1, 103, 102, { buttons: 0 })), true);
  const mouse = { pointerType: 'mouse', isPrimary: true };
  t.down(ev(1, 50, 50, mouse));
  assert.equal(t.up(ev(1, 50, 50, { ...mouse, buttons: 0 })), true);
});

test('双指缩放永远不算点选，无论哪根手指先抬起、抬起时离按下点多近', () => {
  // Pinch: both fingers barely move relative to their own start points.
  for (const order of [[1, 2], [2, 1]]) {
    const t = new TapTracker();
    t.down(ev(1, 100, 100)); t.down(ev(2, 200, 200));
    t.move(ev(1, 101, 100)); t.move(ev(2, 199, 200));
    const results = order.map((id) => t.up(ev(id, id === 1 ? 101 : 199, id === 1 ? 100 : 200, { buttons: 0 })));
    assert.deepEqual(results, [false, false], `抬起顺序 ${order}`);
  }
  // The second finger lands after the first one already moved a little, then lifts last near its own start.
  const t = new TapTracker();
  t.down(ev(1, 100, 100)); t.down(ev(2, 300, 300));
  assert.equal(t.up(ev(1, 100, 100, { buttons: 0 })), false);
  assert.equal(t.up(ev(2, 300, 300, { buttons: 0, isPrimary: false })), false);
  // A fresh single tap afterwards works again.
  t.down(ev(3, 50, 50, { isPrimary: true }));
  assert.equal(t.up(ev(3, 50, 50, { buttons: 0, isPrimary: true })), true);
});

test('鼠标右键、中键不算点选', () => {
  for (const button of [1, 2]) {
    const t = new TapTracker();
    const m = { pointerType: 'mouse', isPrimary: true, button, buttons: button === 1 ? 4 : 2 };
    t.down(ev(1, 10, 10, m));
    assert.equal(t.up(ev(1, 10, 10, { ...m, buttons: 0 })), false, `button ${button}`);
  }
});

test('拖动超过阈值不算点选，即使最后回到按下的位置', () => {
  const t = new TapTracker();
  t.down(ev(1, 100, 100)); t.move(ev(1, 107, 100));
  assert.equal(t.up(ev(1, 107, 100, { buttons: 0 })), false);
  t.down(ev(1, 100, 100)); t.move(ev(1, 160, 140)); t.move(ev(1, 101, 100));
  assert.equal(t.up(ev(1, 101, 100, { buttons: 0 })), false, '拖出去又拖回来是旋转，不是点选');
});

test('被系统取消的触摸不算点选', () => {
  const t = new TapTracker();
  t.down(ev(1, 100, 100)); t.cancel(ev(1, 100, 100));
  assert.equal(t.up(ev(1, 100, 100, { buttons: 0 })), false);
});

const mesh = (kind, opacity = 1, visible = true) => ({ visible, userData: { kind, id: kind }, material: kind === 'skin' ? { uniforms: { opacity: { value: opacity } } } : { opacity } });

test('皮肤轮廓调到看不见时，皮肤不再接收点选和悬停', () => {
  const heart = mesh('organ'), skin = mesh('skin', skinAlpha(0, false, 0));
  const [, solid, skins] = pickCandidates([heart, skin]);
  assert.deepEqual(solid, [heart]);
  assert.deepEqual(skins, [], '0% 皮肤不应可点');
  assert.deepEqual(pickCandidates([mesh('skin', skinAlpha(1, false, 0))])[2].length, 1, '100% 皮肤可点');
  assert.ok(skinAlpha(0.04, false, 0) < SKIN_PICK_MIN && skinAlpha(0.5, false, 0) >= SKIN_PICK_MIN);
});
