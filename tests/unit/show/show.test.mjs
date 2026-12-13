// Unit tests of src/show/index.js: the auto show's sequencing, driven by step(dt) as the
// clock (no timers). Owner: T05 (plans/T05-ui-show.md, M3).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PALETTES, PATTERNS, SOLIDS } from '../../../src/contracts.js';
import { createStore } from '../../../src/core/store.js';
import { createShow, SHOW_FADE, SHOW_IDLE } from '../../../src/show/index.js';

const DT = 1 / 60;
const LOOK = ['solid', 'pattern', 'palette', 'hue', 'style', 'inside', 'yaw', 'pitch', 'dist'];

/** A store, a show on it and a log of every change the show made, with the time. */
function rig(initial = {}, options = {}) {
  const store = createStore(initial);
  const show = createShow(store, { seed: 7, ...options });
  const log = [];
  let t = 0;
  store.subscribe((s, changed, source) => { if (source === 'show') log.push({ t, s, changed }); });
  const run = (seconds) => {
    let fade = 1;
    let min = 1;
    const end = t + seconds;
    while (t < end - 1e-9) {
      const dt = Math.min(DT, end - t);
      t += dt;
      fade = show.step(dt);
      min = Math.min(min, fade);
    }
    return { fade, min };
  };
  return { store, show, log, run, now: () => t };
}

test('off by default: no change and full fade for a minute', () => {
  const r = rig();
  const { fade, min } = r.run(60);
  assert.equal(r.log.length, 0);
  assert.equal(fade, 1);
  assert.equal(min, 1);
});

test('on: the first change comes at the period, at the bottom of a dip, and the fade comes back', () => {
  const r = rig({ show: 1, period: 5 });
  let out = r.run(5 - SHOW_FADE - 0.05);
  assert.equal(r.log.length, 0);
  assert.equal(out.min, 1, 'full fade before the dip');
  out = r.run(SHOW_FADE);
  assert.ok(out.min < 0.05, `dipped to ${out.min}`);
  assert.equal(r.log.length, 0, 'no change before the period');
  r.run(0.1);
  assert.equal(r.log.length, 1);
  assert.ok(Math.abs(r.log[0].t - 5) < 2 * DT, `changed at ${r.log[0].t}`);
  out = r.run(SHOW_FADE + 0.05);
  assert.equal(out.fade, 1, 'fade back to full');
  for (const key of ['solid', 'pattern', 'palette']) assert.ok(r.log[0].changed.includes(key), `${key} changed`);
});

test('changes every period while left alone', () => {
  const r = rig({ show: 1, period: 5 });
  r.run(29.5);
  assert.equal(r.log.length, 5);
  r.log.forEach((e, i) => assert.ok(Math.abs(e.t - 5 * (i + 1)) < 2 * DT, `change ${i} at ${e.t}`));
});

for (const source of ['ui', 'input']) {
  test(`a '${source}' change pauses it at once and it resumes after the idle time`, () => {
    const r = rig({ show: 1, period: 5 });
    r.run(4.6); // inside the dip
    r.store.set({ bright: 1.5 }, source);
    const at = r.now();
    const out = r.run(DT);
    assert.equal(out.fade, 1, 'fade back to full at once');
    r.run(SHOW_IDLE + 5 - 0.2);
    assert.equal(r.log.length, 0, 'no change while paused, and the period starts again on resume');
    r.run(0.4);
    assert.equal(r.log.length, 1);
    assert.ok(Math.abs(r.log[0].t - (at + SHOW_IDLE + 5)) < 3 * DT, `resumed change at ${r.log[0].t}`);
  });
}

test('poke() pauses it', () => {
  const r = rig({ show: 1, period: 5 });
  r.run(3);
  r.show.poke();
  r.run(SHOW_IDLE + 4.5);
  assert.equal(r.log.length, 0);
  r.run(1);
  assert.equal(r.log.length, 1);
});

test('use keeps it paused while it goes on, and the idle time counts from the last use', () => {
  const r = rig({ show: 1, period: 5 });
  r.show.poke();
  for (let i = 0; i < 6; i++) {
    r.run(SHOW_IDLE - 1);
    r.show.poke();
  }
  assert.equal(r.log.length, 0);
});

test('switching the show, its period or the controls is not use; link and main changes are not use', () => {
  const r = rig({ show: 0, period: 20 });
  r.store.set({ show: 1 }, 'ui');
  r.store.set({ period: 5 }, 'ui');
  r.store.set({ ui: 0 }, 'ui');
  r.store.set({ solid: 'cube' }, 'link');
  r.store.set({ sound: 0, hue: 0.3 }, 'main');
  r.run(5.2);
  assert.equal(r.log.length, 1);
});

test('switched off mid-dip: fade full at once and no change', () => {
  const r = rig({ show: 1, period: 5 });
  r.run(4.7);
  r.store.set({ show: 0 }, 'ui');
  const out = r.run(DT);
  assert.equal(out.fade, 1);
  r.run(30);
  assert.equal(r.log.length, 0);
});

test('switched on again: the period starts from the switch', () => {
  const r = rig({ show: 1, period: 5 });
  r.run(3);
  r.store.set({ show: 0 }, 'ui');
  r.run(1);
  r.store.set({ show: 1 }, 'ui');
  const at = r.now();
  r.run(5.3);
  assert.equal(r.log.length, 1);
  assert.ok(Math.abs(r.log[0].t - (at + 5)) < 2 * DT);
});

function walk(initial, cuts) {
  const r = rig({ show: 1, period: 5, ...initial });
  r.run(5 * cuts + 1);
  assert.equal(r.log.length, cuts);
  return { r, seq: (key) => r.log.map((e) => e.s[key]) };
}

const distinct = (a) => new Set(a).size === a.length;

test('no repeat of a solid, a preset or a palette before all have been seen', () => {
  const { seq } = walk({}, 40);
  const solids = seq('solid');
  const patterns = seq('pattern');
  const palettes = seq('palette');
  for (let i = 0; i + SOLIDS.length <= 40; i += SOLIDS.length) assert.ok(distinct(solids.slice(i, i + SOLIDS.length)), `solids ${i}: ${solids.slice(i, i + 5)}`);
  for (let i = 0; i + PALETTES.length <= 40; i += PALETTES.length) assert.ok(distinct(palettes.slice(i, i + PALETTES.length)), `palettes ${i}`);
  const animated = PATTERNS.filter((p) => !p.sound).length;
  for (let i = 0; i + animated <= 40; i += animated) assert.ok(distinct(patterns.slice(i, i + animated)), `patterns ${i}`);
  // never the same twice in a row, the first against the starting look too
  for (const [key, list] of [['solid', solids], ['pattern', patterns], ['palette', palettes]]) {
    const all = [walk({}, 0).r.store.get()[key], ...list];
    for (let i = 1; i < all.length; i++) assert.notEqual(all[i], all[i - 1], `${key} repeated at cut ${i}`);
  }
  assert.ok(!patterns.includes('spectrum'), 'the sound preset is left out while sound is off');
});

test('with sound on, the sound preset is in the walk', () => {
  const { seq } = walk({ sound: 1 }, 18);
  assert.ok(seq('pattern').includes('spectrum'));
});

test('leaves the setting, brightness, sound, controls, period and the rest alone', () => {
  const start = { scene: 'space', bright: 1.7, sound: 1, ui: 0, period: 5, speed: 0.4, depth: 0.3, leds: 22, turn: 1, spin: -0.5, sens: 0.9 };
  const { r } = walk(start, 30);
  for (const e of r.log) for (const key of e.changed) assert.ok(LOOK.includes(key), `the show changed ${key}`);
  const end = r.store.get();
  for (const [k, v] of Object.entries(start)) assert.equal(end[k], v, k);
});

test('goes inside sometimes, for one period, and comes out', () => {
  const { r, seq } = walk({}, 60);
  const inside = seq('inside');
  assert.ok(inside.includes(1), 'went inside at least once in 60 cuts');
  assert.ok(inside.filter((v) => v === 0).length > 30, 'mostly outside');
  for (let i = 0; i + 1 < inside.length; i++) if (inside[i] === 1) assert.equal(inside[i + 1], 0, `came out after cut ${i}`);
  assert.ok(new Set(seq('style')).size === 2, 'the LED style changes sometimes');
  assert.ok(r.log.every((e) => e.changed.includes('yaw')), 'the viewpoint changes at every cut');
});

test('the order follows the seed', () => {
  const a = walk({}, 10).seq('solid').join();
  const b = walk({}, 10).seq('solid').join();
  assert.equal(a, b);
  const r = rig({ show: 1, period: 5 }, { seed: 12345 });
  r.run(51);
  const c = r.log.map((e) => `${e.s.solid}/${e.s.pattern}/${e.s.palette}`).join();
  const d = walk({}, 10).r.log.map((e) => `${e.s.solid}/${e.s.pattern}/${e.s.palette}`).join();
  assert.notEqual(c, d);
});

test('a bad dt does no harm', () => {
  const r = rig({ show: 1, period: 5 });
  const s = r.show;
  assert.equal(s.step(NaN), 1);
  assert.equal(s.step(-1), 1);
  assert.equal(s.step(undefined), 1);
  assert.equal(r.log.length, 0);
  r.run(5.1);
  assert.equal(r.log.length, 1, 'the clock still runs after bad steps');
});
