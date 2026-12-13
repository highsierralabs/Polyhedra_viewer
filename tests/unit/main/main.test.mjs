// Unit tests of src/main.js on a stand-in page with no WebGL2: the fallback, the hook, the
// frame loop's start and stop, the address read on a hashchange. Owner: T06
// (plans/T06-integration.md). The browser cases (tests/browser/cases) test the wiring on
// the built file with WebGL2.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOOK, IDS } from '../../../src/contracts.js';

let loads = 0;

/** A stand-in page: elements, listeners, a frame queue, an address. */
function fakePage(hash = '') {
  const listeners = new Map();
  const target = (name) => ({
    addEventListener(type, fn) { listeners.set(`${name}:${type}`, [...(listeners.get(`${name}:${type}`) ?? []), fn]); },
    removeEventListener() {},
  });
  const fire = (name, type, event = {}) => { for (const fn of listeners.get(`${name}:${type}`) ?? []) fn(event); };
  const canvas = { ...target('canvas'), id: IDS.canvas, clientWidth: 640, clientHeight: 360, width: 0, height: 0, getContext: () => null };
  const root = { ...target('root'), id: IDS.ui, hidden: false };
  const fallback = { ...target('fallback'), id: IDS.fallback, hidden: true };
  const byId = { [IDS.canvas]: canvas, [IDS.ui]: root, [IDS.fallback]: fallback };
  const frames = [];
  const replaced = [];
  const doc = { ...target('document'), hidden: false, getElementById: (id) => byId[id] ?? null, documentElement: {}, body: { append() {} } };
  const location = { hash, href: `file:///x.html${hash}`, pathname: '/x.html', search: '' };
  const g = globalThis;
  g.document = doc;
  g.window = g;
  g.location = location;
  g.history = { state: null, replaceState(s, t, url) { replaced.push(url); } };
  g.requestAnimationFrame = (fn) => { frames.push(fn); return frames.length; };
  g.cancelAnimationFrame = () => {};
  g.devicePixelRatio = 1;
  const win = target('window');
  g.addEventListener = win.addEventListener;
  g.removeEventListener = win.removeEventListener;
  const runFrame = (now) => { const fn = frames.shift(); if (fn) fn(now); return Boolean(fn); };
  return { canvas, root, fallback, doc, location, frames, replaced, fire, runFrame };
}

async function load(hash) {
  const page = fakePage(hash);
  await import(`../../../src/main.js?load=${++loads}`);
  return { page, hook: globalThis[HOOK] };
}

test('without WebGL2 the fallback is shown, the controls are not, and the hook says so', async () => {
  const { page, hook } = await load('');
  assert.equal(page.fallback.hidden, false);
  assert.equal(page.root.hidden, true);
  assert.equal(hook.webgl2, false);
  assert.equal(hook.ready, false, 'not ready before the first frame');
  for (const name of ['settings', 'view', 'audio', 'info']) assert.equal(typeof hook[name], 'function');
});

test('the loop runs without WebGL2: ready after the first frame, frames keep counting', async () => {
  const { page, hook } = await load('');
  assert.ok(page.runFrame(16));
  assert.equal(hook.ready, true);
  assert.ok(page.runFrame(32));
  assert.ok(page.runFrame(48));
  assert.equal(hook.frames, 3);
  assert.equal(hook.audio().state, 'off');
});

test('the address is read before the first frame and the view starts there', async () => {
  const { hook } = await load('#s=cube&y=1.2&z=5&r=0');
  const s = hook.settings();
  assert.equal(s.solid, 'cube');
  assert.equal(s.dist, 5);
  assert.equal(s.spin, 0);
  const v = hook.view();
  const r = Math.hypot(...v.pos);
  assert.ok(Math.abs(r - 5) < 1e-6, `eye at distance ${r}, not 5: the camera did not snap to the address`);
  assert.equal(v.moving, false);
});

test('a hash typed in goes to the store and the camera snaps', async () => {
  const { page, hook } = await load('');
  page.runFrame(16);
  page.location.hash = '#s=tetra&z=6&r=0';
  page.fire('window', 'hashchange');
  assert.equal(hook.settings().solid, 'tetra');
  assert.equal(hook.settings().dist, 6);
  page.runFrame(32);
  const r = Math.hypot(...hook.view().pos);
  assert.ok(Math.abs(r - 6) < 1e-6, `eye at ${r}, not 6`);
  assert.deepEqual(page.replaced, [], 'an address opened is not written back');
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('R1 (findings 1 and 8): a press on the picture folds the turned angle into the address, written once the pointer is released anywhere', async () => {
  const { decode } = await import('../../../src/core/link.js');
  const { lookBasis } = await import('../../../src/core/vec.js');
  for (const release of ['pointerup on the window', 'pointercancel on the window', 'lost capture']) {
    const { page, hook } = await load('#s=cube&o=1&r=1&y=0.5');
    for (let i = 1; i <= 60; i++) page.runFrame(16 * i); // about a second of turning
    const shown = hook.view().back;
    page.fire('canvas', 'pointerdown', { pointerId: 7 });
    const atPress = hook.settings().yaw;
    assert.ok(Math.abs(atPress - 0.5) > 0.2, `${release}: the press folded nothing (yaw ${atPress})`);
    await wait(400);
    assert.deepEqual(page.replaced, [], `${release}: the address was written while the pointer was down`);
    if (release === 'lost capture') page.fire('canvas', 'lostpointercapture', { pointerId: 7 });
    else page.fire('window', release.split(' ')[0], { pointerId: 7 });
    await wait(400);
    assert.equal(page.replaced.length, 1, `${release}: the address was not written after the release`);
    const s = decode(page.replaced[0]);
    const back = lookBasis(s.yaw, s.pitch).back;
    const off = Math.max(...back.map((v, k) => Math.abs(v - shown[k])));
    assert.ok(off < 2e-3, `${release}: the address faces ${off} away from the picture`);
  }
});

test('R1 (finding 11): a frame that throws does not end the loop, and a run of failures logs one error', async () => {
  const { page, hook } = await load('#r=0');
  page.runFrame(16);
  page.runFrame(32);
  let throwing = true;
  Object.defineProperty(page.canvas, 'clientWidth', { get() { if (throwing) throw new Error('planted'); return 640; }, configurable: true });
  const errors = [];
  const was = console.error;
  console.error = (...a) => errors.push(a.join(' '));
  try {
    for (let i = 3; i <= 8; i++) assert.ok(page.runFrame(16 * i), `frame ${i} was not asked for after a failing frame`);
  } finally {
    console.error = was;
  }
  assert.equal(errors.length, 1, `errors logged: ${errors.length}`);
  const before = hook.frames;
  throwing = false;
  page.runFrame(200);
  page.runFrame(216);
  assert.equal(hook.frames, before + 2, 'the loop draws again once the fault is gone');
});

test('a hidden page asks for no frame, and showing it again starts the loop', async () => {
  const { page, hook } = await load('');
  page.runFrame(16);
  page.doc.hidden = true;
  page.fire('document', 'visibilitychange');
  page.runFrame(32); // the frame asked for before it was hidden
  assert.equal(page.frames.length, 0, 'a frame was asked for while hidden');
  const before = hook.frames;
  page.doc.hidden = false;
  page.fire('document', 'visibilitychange');
  assert.equal(page.frames.length, 1);
  page.runFrame(5000);
  assert.equal(hook.frames, before + 1);
});
