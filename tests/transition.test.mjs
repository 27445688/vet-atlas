import { test } from 'node:test';
import assert from 'node:assert/strict';
import { transition } from '../src/transition.js';

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const abort = () => Object.assign(new Error('Transition was skipped'), { name: 'AbortError' });

// A browser's view transition: the update callback runs later (or never, in a throttled tab), and
// `ready` rejects when the transition is skipped.
function fakeDoc({ callBack = true } = {}) {
  const doc = { cb: null, skipped: 0 };
  doc.startViewTransition = (cb) => {
    doc.cb = cb;
    if (callBack) queueMicrotask(cb);
    return { ready: Promise.reject(abort()), finished: Promise.resolve(), skipTransition: () => { doc.skipped++; } };
  };
  return doc;
}

async function unhandledDuring(fn) {
  const seen = [];
  const on = (e) => seen.push(e);
  process.on('unhandledRejection', on);
  try { await fn(); await tick(); } finally { process.off('unhandledRejection', on); }
  return seen;
}

test('a skipped view transition leaves no unhandled rejection', async () => {
  let swaps = 0;
  const seen = await unhandledDuring(() => transition(fakeDoc(), () => swaps++, { wait: 5 }));
  assert.deepEqual(seen.map((e) => e.name), []);
  assert.equal(swaps, 1);
});

test('swaps directly and skips the animation when the browser never runs the callback', async () => {
  const doc = fakeDoc({ callBack: false });
  let swaps = 0;
  await unhandledDuring(() => transition(doc, () => swaps++, { wait: 5 }));
  assert.equal(swaps, 1);
  assert.equal(doc.skipped, 1);
});

test('a late callback after the fallback does not swap twice', async () => {
  const doc = fakeDoc({ callBack: false });
  let swaps = 0;
  await unhandledDuring(() => transition(doc, () => swaps++, { wait: 5 }));
  doc.cb();
  assert.equal(swaps, 1);
});
