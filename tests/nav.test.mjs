import { test } from 'node:test';
import assert from 'node:assert/strict';
import { navigate, onNavigate, replaceURL, routed, isShown } from '../src/nav.js';

// A minimal address bar: pushState/replaceState change location like a browser does.
function browser(start) {
  const pushed = [];
  const set = (href) => { const u = new URL(href, 'https://vet.test' + globalThis.location.pathname); Object.assign(globalThis.location, { pathname: u.pathname, search: u.search, hash: u.hash, href: u.href }); };
  globalThis.location = { pathname: '/', search: '', hash: '', href: 'https://vet.test/' };
  set(start);
  globalThis.history = { state: null, pushState(s, t, href) { pushed.push(href); this.state = s; set(href); }, replaceState(s, t, href) { this.state = s; set(href); } };
  return pushed;
}

test('navigate：换地址并通知路由；同一个地址不重复进历史，除非 force', () => {
  const pushed = browser('/diseases');
  let routes = 0;
  onNavigate(() => { routes++; routed(); });
  navigate('/disease/gdv');
  assert.deepEqual(pushed, ['/disease/gdv']); assert.equal(routes, 1);
  navigate('/disease/gdv');
  assert.equal(routes, 1, '点当前页的链接不做任何事');
  navigate('/disease/gdv', { force: true });
  assert.equal(routes, 2); assert.equal(pushed.length, 1);
});

test('replaceURL：页面记录自己的状态（3D 模型）后，后退前进仍认得这是同一页', () => {
  browser('/anatomy?sp=dog');
  routed();
  replaceURL('/anatomy?sp=dog&s=heart');
  assert.ok(isShown());
  globalThis.history.pushState(null, '', '/diseases');
  assert.ok(!isShown(), '地址换成了别的页面');
});
