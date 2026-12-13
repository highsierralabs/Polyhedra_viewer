// Unit tests of src/input: the gesture arithmetic, and attachInput driven with synthetic
// events on a stand-in element (M2). Owner: T04 (plans/T04-camera-input.md).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SCHEMA } from '../../../src/contracts.js';
import { createStore } from '../../../src/core/store.js';
import { attachInput } from '../../../src/input/index.js';
import {
  EXIT_DIST, KEY_TURN, LOOK_TURN, OUT_TURN, PUSH_MS, ZOOM_STEP,
  createTaps, createVelocity, createZoom, dragPatch, keyAction, wheelNotches,
} from '../../../src/input/gestures.js';

const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

// ---- a stand-in page: an element, its window, a clock and animation frames -------------

function page({ width = 1000, height = 600 } = {}) {
  let clock = 1000;
  let frames = [];
  let nextId = 1;
  const win = new EventTarget();
  win.performance = { now: () => clock };
  win.requestAnimationFrame = (fn) => { const id = nextId++; frames.push({ id, fn }); return id; };
  win.cancelAnimationFrame = (id) => { frames = frames.filter((f) => f.id !== id); };
  const el = new EventTarget();
  el.ownerDocument = { defaultView: win };
  el.getBoundingClientRect = () => ({ width, height });
  el.captured = new Set();
  el.setPointerCapture = (id) => el.captured.add(id);
  el.releasePointerCapture = (id) => el.captured.delete(id);
  el.focus = () => { el.focused = true; };
  const fire = (target, type, props = {}) => {
    const e = new Event(type, { cancelable: true });
    for (const [k, v] of Object.entries(props)) Object.defineProperty(e, k, { value: v });
    target.dispatchEvent(e);
    return e;
  };
  const api = {
    el,
    win,
    tick(ms) { clock += ms; },
    /** Runs the animation frames that are waiting, `ms` apart, until none is left or n ran. */
    runFrames(n = 1000, ms = 16) {
      let ran = 0;
      while (frames.length && ran < n) {
        clock += ms;
        const now = frames;
        frames = [];
        for (const f of now) f.fn(clock);
        ran++;
      }
      return ran;
    },
    pending: () => frames.length,
    pointer(type, id, x, y, extra = {}) {
      return fire(el, type, { pointerId: id, clientX: x, clientY: y, pointerType: 'touch', button: 0, buttons: type === 'pointerup' ? 0 : 1, ...extra });
    },
    mouse(type, x, y, extra = {}) {
      return fire(el, type, { pointerId: 1, clientX: x, clientY: y, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1, ...extra });
    },
    /** A mouse drag in `steps` moves of `ms` each, released after `restMs`. */
    mouseDrag(from, to, { steps = 10, ms = 16, restMs = 0 } = {}) {
      api.mouse('pointerdown', from[0], from[1]);
      for (let s = 1; s <= steps; s++) {
        clock += ms;
        api.mouse('pointermove', from[0] + ((to[0] - from[0]) * s) / steps, from[1] + ((to[1] - from[1]) * s) / steps);
      }
      clock += restMs;
      api.mouse('pointerup', to[0], to[1]);
    },
    wheel(deltaY, deltaMode = 0) { clock += 30; return fire(el, 'wheel', { deltaY, deltaMode }); },
    key(key, extra = {}) { return fire(win, 'keydown', { key, ...extra }); },
    fire,
  };
  return api;
}

function setup(initial = {}, size) {
  const p = page(size);
  const store = createStore({ spin: 0, ...initial });
  const log = { sources: new Set(), activity: 0, double: 0 };
  store.subscribe((s, changed, source) => log.sources.add(source));
  const detach = attachInput(p.el, store, { onActivity: () => { log.activity++; }, onDouble: () => { log.double++; } });
  return { p, store, log, detach };
}

// ---- the arithmetic -------------------------------------------------------------------

test('wheelNotches: 100 px, 3 lines or a page is a notch; 50 px or more is at least one', () => {
  assert.equal(wheelNotches(100, 0), 1);
  assert.equal(wheelNotches(-100, 0), -1);
  assert.equal(wheelNotches(66.7, 0), 1);
  assert.equal(wheelNotches(-50, 0), -1);
  assert.equal(wheelNotches(250, 0), 2.5);
  assert.ok(near(wheelNotches(30, 0), 0.3));
  assert.equal(wheelNotches(3, 1), 1);
  assert.equal(wheelNotches(-1, 2), -1);
  assert.equal(wheelNotches(0, 0), 0);
  assert.equal(wheelNotches(NaN, 0), 0);
});

test('dragPatch: outside the lamp follows the finger; inside the room does', () => {
  const out = { yaw: 0, pitch: 0, inside: 0 };
  const a = dragPatch(out, 600, 0, 600);
  assert.ok(near(a.yaw, -OUT_TURN), 'a drag right across the shorter side: the eye goes left by OUT_TURN');
  assert.ok(dragPatch(out, 0, 10, 600).pitch > 0, 'a drag down raises the eye');
  const inn = { yaw: 0, pitch: 0, inside: 1 };
  assert.ok(near(dragPatch(inn, 600, 0, 600).yaw, LOOK_TURN), 'inside a drag right turns the gaze left (yaw up)');
  assert.ok(dragPatch(inn, 0, 10, 600).pitch < 0, 'inside a drag down tilts the gaze up (pitch down)');
});

test('zoom: by ratio outside; on past the nearest distance goes inside; out again comes out', () => {
  const z = createZoom();
  const s = { dist: 3.4, inside: 0 };
  const p = z.zoom(s, -ZOOM_STEP, 0);
  assert.ok(near(p.dist, 3.4 * Math.exp(-ZOOM_STEP)));
  assert.equal(p.inside, undefined);
  const min = SCHEMA.dist.min;
  // From just above the nearest: half a notch beyond it is not enough...
  const q = z.zoom({ dist: min * Math.exp(ZOOM_STEP / 2), inside: 0 }, -ZOOM_STEP, 100);
  assert.deepEqual(q, { dist: min });
  // ...the next notch is.
  assert.deepEqual(z.zoom({ dist: min, inside: 0 }, -ZOOM_STEP, 200), { dist: min, inside: 1 });
  // Inside: in does nothing; out comes out to at least EXIT_DIST.
  assert.equal(z.zoom({ dist: min, inside: 1 }, -ZOOM_STEP, 300), null);
  assert.deepEqual(z.zoom({ dist: min, inside: 1 }, ZOOM_STEP, 400), { inside: 0, dist: EXIT_DIST });
  // The push is forgotten after a pause.
  const y = createZoom();
  y.zoom({ dist: min, inside: 0 }, -ZOOM_STEP / 2, 0);
  assert.deepEqual(y.zoom({ dist: min, inside: 0 }, -ZOOM_STEP / 2, PUSH_MS + 10), { dist: min });
});

test('keyAction: arrows and plus and minus only; letters, digits and Escape are not ours', () => {
  assert.deepEqual(keyAction('ArrowLeft'), { turn: [KEY_TURN, 0] });
  assert.deepEqual(keyAction('ArrowUp'), { turn: [0, -KEY_TURN] });
  assert.deepEqual(keyAction('+'), { zoom: -ZOOM_STEP });
  assert.deepEqual(keyAction('-'), { zoom: ZOOM_STEP });
  for (const k of ['f', 'F', 'h', 'H', '1', '9', 'Escape', '?', ' ', 'Enter', 'Tab', 'constructor', 'toString']) assert.equal(keyAction(k), null, k);
});

test('taps: two quick taps close together are a double; slow, far or moved ones are not', () => {
  const t = createTaps();
  t.down(0, 10, 10); assert.equal(t.up(80, 10, 10), false);
  t.down(200, 12, 11); assert.equal(t.up(260, 12, 11), true);
  t.down(1000, 10, 10); assert.equal(t.up(1080, 10, 10), false);
  t.down(1700, 10, 10); assert.equal(t.up(1760, 10, 10), false, 'too slow');
  t.down(1800, 100, 10); assert.equal(t.up(1850, 100, 10), false, 'too far');
  t.down(1900, 100, 10); t.move(130, 10); assert.equal(t.up(1950, 100, 10), false, 'moved');
});

test('velocity: from the last moves; none after a rest', () => {
  const v = createVelocity();
  for (let i = 0; i <= 10; i++) v.add(i * 10, i * 5, 0);
  const [vx] = v.release(105);
  assert.ok(near(vx, 500, 1), `vx ${vx}`);
  assert.deepEqual(v.release(100 + 61), [0, 0]);
});

// ---- attachInput on a stand-in element ------------------------------------------------

test('a short mouse drag turns the view, from source input, and counts as activity', () => {
  const { p, store, log } = setup();
  const y0 = store.get().yaw;
  p.mouseDrag([500, 300], [560, 300], { restMs: 100 });
  const s = store.get();
  assert.ok(near(s.yaw, y0 - (60 * OUT_TURN) / 600, 1e-9), `yaw ${s.yaw}`);
  assert.deepEqual([...log.sources], ['input']);
  assert.ok(log.activity >= 10);
  assert.equal(p.pending(), 0, 'no momentum after a rest');
  assert.equal(p.el.focused, true);
});

test('a slow drag and a fast reversal come back to where they began', () => {
  const { p, store } = setup();
  const start = store.get();
  p.mouse('pointerdown', 400, 300);
  for (let x = 401; x <= 460; x++) { p.tick(30); p.mouse('pointermove', x, 300 + (x - 400) / 4); }
  for (let x = 455; x >= 400; x -= 5) { p.tick(16); p.mouse('pointermove', x, 300 + (x - 400) / 4); }
  p.tick(200);
  p.mouse('pointerup', 400, 300);
  const end = store.get();
  assert.ok(near(end.yaw, start.yaw, 1e-9) && near(end.pitch, start.pitch, 1e-9), `${end.yaw} ${end.pitch}`);
});

test('inside, a drag right turns the gaze left (yaw up)', () => {
  const { p, store } = setup({ inside: 1, dist: 1.6 });
  const y0 = store.get().yaw;
  p.mouseDrag([500, 300], [530, 300], { restMs: 100 });
  assert.ok(store.get().yaw > y0);
});

test('the pitch is held in its range and turns back at once from the limit', () => {
  const { p, store } = setup();
  p.mouse('pointerdown', 500, 10);
  p.tick(16); p.mouse('pointermove', 500, 3000);
  assert.equal(store.get().pitch, SCHEMA.pitch.max);
  p.tick(16); p.mouse('pointermove', 500, 2990);
  assert.ok(store.get().pitch < SCHEMA.pitch.max);
  p.tick(200); p.mouse('pointerup', 500, 2990);
});

test('a fast release keeps momentum that dies away; a new touch stops it', () => {
  const { p, store } = setup();
  p.mouseDrag([300, 300], [500, 300], { steps: 10, ms: 10 });
  const atRelease = store.get().yaw;
  assert.ok(p.pending() > 0, 'momentum is running');
  p.runFrames(5);
  const later = store.get().yaw;
  assert.ok(later < atRelease, 'it carries on the same way');
  const ran = p.runFrames(1000);
  assert.ok(ran < 200, `it dies away (${ran} more frames)`);
  const extra = Math.abs(store.get().yaw - atRelease);
  assert.ok(extra > 0.05 && extra < 1.2, `momentum turned ${extra}`);
  p.mouseDrag([300, 300], [500, 300], { steps: 10, ms: 10 });
  p.mouse('pointerdown', 500, 300);
  assert.equal(p.pending(), 0, 'a new press stops the momentum');
  p.tick(100); p.mouse('pointerup', 500, 300);
});

test('a drag cut off by pointercancel or a lost capture ends with no momentum', () => {
  for (const type of ['pointercancel', 'lostpointercapture']) {
    const { p, store } = setup();
    p.pointer('pointerdown', 7, 300, 300);
    for (let i = 1; i <= 10; i++) { p.tick(10); p.pointer('pointermove', 7, 300 + i * 20, 300); }
    p.pointer(type, 7, 500, 300);
    const y = store.get().yaw;
    assert.equal(p.pending(), 0, `${type}: no momentum`);
    p.pointer('pointermove', 7, 700, 300);
    assert.equal(store.get().yaw, y, `${type}: later moves are ignored`);
  }
});

test('a mouse move with no button down ends a drag whose release was missed', () => {
  const { p, store } = setup();
  p.mouse('pointerdown', 300, 300);
  p.tick(16); p.mouse('pointermove', 320, 300);
  const y = store.get().yaw;
  p.tick(200); p.mouse('pointermove', 400, 300, { buttons: 0 });
  p.tick(16); p.mouse('pointermove', 500, 300, { buttons: 0 });
  assert.equal(store.get().yaw, y);
});

test('a second finger mid-drag stops the drag and pinches; lifting it, the first drags on with no jump', () => {
  const { p, store } = setup();
  p.pointer('pointerdown', 1, 300, 300);
  p.tick(16); p.pointer('pointermove', 1, 320, 300);
  const afterDrag = store.get();
  p.pointer('pointerdown', 2, 500, 300); // gap 180
  p.tick(16); p.pointer('pointermove', 2, 560, 300); // gap 240: spread, zoom in
  p.tick(16); p.pointer('pointermove', 1, 260, 300); // gap 300
  const pinched = store.get();
  assert.equal(pinched.yaw, afterDrag.yaw, 'no turn while pinching');
  assert.ok(near(pinched.dist, afterDrag.dist * (180 / 300), 1e-9), `dist ${pinched.dist}`);
  p.tick(16); p.pointer('pointerup', 2, 560, 300);
  p.tick(16); p.pointer('pointermove', 1, 270, 300); // 10 px from where finger 1 was
  const after = store.get();
  assert.ok(near(after.yaw, pinched.yaw - (10 * OUT_TURN) / 600, 1e-9), `yaw moved ${after.yaw - pinched.yaw}`);
  p.tick(200); p.pointer('pointerup', 1, 270, 300);
});

test('a pinch that ends one finger at a time: no turn, no momentum, no double tap', () => {
  const { p, store, log } = setup();
  const before = store.get();
  p.pointer('pointerdown', 1, 450, 300);
  p.pointer('pointerdown', 2, 550, 300);
  for (let g = 100; g <= 200; g += 10) { p.tick(16); p.pointer('pointermove', 1, 500 - g / 2, 300); p.pointer('pointermove', 2, 500 + g / 2, 300); }
  p.tick(16); p.pointer('pointerup', 2, 600, 300);
  p.tick(16); p.pointer('pointerup', 1, 400, 300);
  const s = store.get();
  assert.equal(s.yaw, before.yaw);
  assert.ok(near(s.dist, before.dist / 2, 1e-9), `dist ${s.dist}`);
  assert.equal(p.pending(), 0);
  assert.equal(log.double, 0);
});

test('a pinch spread far goes inside, and closing it again comes out', () => {
  const { p, store } = setup({ dist: 2 });
  p.pointer('pointerdown', 1, 450, 300);
  p.pointer('pointerdown', 2, 550, 300);
  let g = 100;
  for (; g <= 400; g += 20) { p.tick(16); p.pointer('pointermove', 2, 450 + g, 300); }
  assert.equal(store.get().inside, 1);
  for (; g >= 100; g -= 20) { p.tick(16); p.pointer('pointermove', 2, 450 + g, 300); }
  assert.equal(store.get().inside, 0);
});

// R1 (review finding 3): the pinch is read from both fingers together.
function twoFingersTogether(initial) {
  const t = setup(initial);
  const dists = [];
  const insides = [];
  t.store.subscribe((s, changed) => {
    if (changed.includes('dist')) dists.push(s.dist);
    if (changed.includes('inside')) insides.push(s.inside);
  });
  t.p.pointer('pointerdown', 1, 460, 300);
  t.p.pointer('pointerdown', 2, 540, 300); // 80 px apart
  for (let i = 1; i <= 12; i++) {
    t.p.tick(16);
    t.p.pointer('pointermove', 1, 460 + 10 * i, 300);
    t.p.pointer('pointermove', 2, 540 + 10 * i, 300);
    t.p.runFrames(1);
  }
  t.p.tick(16); t.p.pointer('pointerup', 1, 580, 300);
  t.p.tick(16); t.p.pointer('pointerup', 2, 660, 300);
  return { ...t, dists, insides };
}

test('R1: two fingers moved together inside, 80 px apart, 10 px at a time: the view stays inside', () => {
  const { store, insides, dists } = twoFingersTogether({ inside: 1, dist: 1.6 });
  assert.equal(store.get().inside, 1);
  assert.deepEqual(insides, [], `inside was written: ${insides}`);
  assert.deepEqual(dists, [], `dist was written: ${dists}`);
});

test('R1: two fingers moved together outside: no zoom at all, not even for a moment', () => {
  const { store, dists } = twoFingersTogether({ dist: 3.4 });
  assert.deepEqual(dists, [], `dist was written: ${dists}`);
  assert.equal(store.get().dist, 3.4);
});

test('R1: a real pinch closing inside takes the view out; a real spread outside zooms in by its ratio', () => {
  const a = setup({ inside: 1, dist: 1.6 });
  a.p.pointer('pointerdown', 1, 400, 300);
  a.p.pointer('pointerdown', 2, 600, 300);
  for (let g = 190; g >= 120; g -= 10) {
    a.p.tick(16);
    a.p.pointer('pointermove', 1, 500 - g / 2, 300);
    a.p.pointer('pointermove', 2, 500 + g / 2, 300);
    a.p.runFrames(1);
  }
  assert.equal(a.store.get().inside, 0, 'closing the fingers inside comes out');
  assert.ok(a.store.get().dist >= EXIT_DIST);
  const b = setup({ dist: 4 });
  b.p.pointer('pointerdown', 1, 450, 300);
  b.p.pointer('pointerdown', 2, 550, 300);
  for (let g = 110; g <= 200; g += 10) {
    b.p.tick(16);
    b.p.pointer('pointermove', 2, 500 + g / 2, 300);
    b.p.pointer('pointermove', 1, 500 - g / 2, 300);
    b.p.runFrames(1);
  }
  assert.ok(near(b.store.get().dist, 2, 1e-9), `dist ${b.store.get().dist}, not 4 x 100 / 200`);
  assert.equal(b.store.get().inside, 0);
});

test('R1: one finger moving while the other is held still is read once a frame', () => {
  const { p, store } = setup({ dist: 4 });
  p.pointer('pointerdown', 1, 450, 300);
  p.pointer('pointerdown', 2, 550, 300);
  p.tick(16); p.pointer('pointermove', 2, 650, 300); // gap 100 to 200
  p.runFrames(1);
  assert.ok(near(store.get().dist, 2, 1e-9), `dist ${store.get().dist}`);
  p.tick(16); p.pointer('pointerup', 2, 650, 300);
  p.tick(16); p.pointer('pointerup', 1, 450, 300);
  assert.equal(p.pending(), 0);
});

test('R1 (finding 9): a flick\'s momentum stops when the view is set from elsewhere', () => {
  for (const source of ['link', 'show', 'ui', 'main']) {
    const { p, store } = setup();
    p.mouseDrag([300, 300], [500, 300], { steps: 10, ms: 10 });
    assert.ok(p.pending() > 0, 'momentum is running');
    p.runFrames(2);
    store.set({ yaw: 1.25, pitch: 0.1 }, source);
    p.runFrames(1000);
    assert.equal(store.get().yaw, 1.25, `${source}: the yaw set was pushed off by the momentum`);
    assert.equal(store.get().pitch, 0.1);
    assert.equal(p.pending(), 0);
  }
});

test('the wheel zooms by notches and is prevented; on in goes inside, out comes out', () => {
  const { p, store, log } = setup({ dist: 3.4 });
  const e = p.wheel(-100);
  assert.equal(e.defaultPrevented, true);
  assert.ok(near(store.get().dist, 3.4 * Math.exp(-ZOOM_STEP)));
  for (let i = 0; i < 12; i++) p.wheel(-100);
  assert.equal(store.get().inside, 1);
  p.wheel(66.7); // Firefox's notch
  assert.equal(store.get().inside, 0);
  assert.ok(store.get().dist >= EXIT_DIST);
  assert.ok(log.activity >= 14);
});

test('keys: arrows turn and plus and minus zoom, prevented; other keys and modified keys are left alone', () => {
  const { p, store, log } = setup();
  const s0 = store.get();
  const left = p.key('ArrowLeft');
  assert.equal(left.defaultPrevented, true);
  assert.ok(near(store.get().yaw, s0.yaw + KEY_TURN));
  p.key('ArrowDown');
  assert.ok(near(store.get().pitch, s0.pitch + KEY_TURN));
  p.key('+');
  assert.ok(near(store.get().dist, s0.dist * Math.exp(-ZOOM_STEP)));
  p.key('-');
  assert.ok(near(store.get().dist, s0.dist));
  const before = store.get();
  const activity = log.activity;
  for (const k of ['h', 'f', 'Escape', '?', '1']) assert.equal(p.key(k).defaultPrevented, false, k);
  assert.equal(p.key('+', { ctrlKey: true }).defaultPrevented, false, 'Ctrl + is the browser zoom');
  assert.equal(p.key('ArrowLeft', { altKey: true }).defaultPrevented, false, 'Alt Left is the browser back');
  const slider = { closest: (sel) => (sel.includes('[role="slider"]') ? slider : null) };
  assert.equal(p.key('ArrowLeft', { target: slider }).defaultPrevented, false, 'a slider keeps its arrows');
  const button = { closest: () => null };
  assert.equal(p.key('ArrowLeft', { target: button }).defaultPrevented, true, 'a button has no use for arrows');
  store.set({ yaw: before.yaw }, 'main');
  assert.deepEqual({ ...store.get(), yaw: 0 }, { ...before, yaw: 0 });
  assert.equal(log.activity, activity + 1);
});

test('a double click and a double tap call onDouble once; slow ones do not', () => {
  const { p, log } = setup();
  p.mouse('pointerdown', 400, 300); p.tick(60); p.mouse('pointerup', 400, 300);
  p.tick(120);
  p.mouse('pointerdown', 401, 300); p.tick(60); p.mouse('pointerup', 401, 300);
  assert.equal(log.double, 1);
  p.tick(2000);
  p.pointer('pointerdown', 3, 200, 200); p.tick(50); p.pointer('pointerup', 3, 200, 200);
  p.tick(100);
  p.pointer('pointerdown', 4, 205, 202); p.tick(50); p.pointer('pointerup', 4, 205, 202);
  assert.equal(log.double, 2);
  p.tick(2000);
  p.mouse('pointerdown', 400, 300); p.tick(60); p.mouse('pointerup', 400, 300);
  p.tick(700);
  p.mouse('pointerdown', 400, 300); p.tick(60); p.mouse('pointerup', 400, 300);
  assert.equal(log.double, 2);
});

test('the context menu, text selection and dragging are prevented; pointerdown is prevented', () => {
  const { p } = setup();
  for (const type of ['contextmenu', 'selectstart', 'dragstart']) assert.equal(p.fire(p.el, type).defaultPrevented, true, type);
  assert.equal(p.mouse('pointerdown', 10, 10).defaultPrevented, true);
  p.tick(100); p.mouse('pointerup', 10, 10);
});

test('the window losing focus ends a drag; detach removes every listener', () => {
  const { p, store, detach } = setup();
  p.mouse('pointerdown', 300, 300);
  p.tick(16); p.mouse('pointermove', 310, 300);
  p.fire(p.win, 'blur');
  const y = store.get().yaw;
  p.tick(16); p.mouse('pointermove', 400, 300);
  assert.equal(store.get().yaw, y);
  detach();
  p.mouseDrag([300, 300], [500, 300]);
  p.wheel(-100);
  assert.equal(p.key('ArrowLeft').defaultPrevented, false);
  assert.equal(store.get().yaw, y);
  assert.equal(p.pending(), 0);
});
