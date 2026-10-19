import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderView } from '../src/render.js';

test('页面渲染出错时换成错误页，而不是留下空白或半截页面', () => {
  const el = { innerHTML: '' };
  let destroyed = false;
  const bad = { render(el) { el.innerHTML = '<p>半截'; throw new TypeError('data.flags is undefined'); }, destroy() { destroyed = true; } };
  const failed = { render(el) { el.innerHTML = 'FAILED'; } };
  const orig = console.error; console.error = () => {};
  try { assert.equal(renderView(bad, el, {}, {}, failed), failed); } finally { console.error = orig; }
  assert.equal(el.innerHTML, 'FAILED'); assert.ok(destroyed);
  const ok = { render(el) { el.innerHTML = 'OK'; } };
  assert.equal(renderView(ok, el, {}, {}, failed), ok); assert.equal(el.innerHTML, 'OK');
});
