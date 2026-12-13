// Unit tests of src/core/store.js: notifications only on change, normalisation, sources.
// Owner: T00.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULTS } from '../../../src/contracts.js';
import { createStore } from '../../../src/core/store.js';

test('starts from the defaults and the initial patch, normalised', () => {
  const s = createStore({ solid: 'cube', leds: 99, bogus: 1 });
  assert.deepEqual(s.get(), { ...DEFAULTS, solid: 'cube', leds: 40 });
  assert.deepEqual(createStore().get(), DEFAULTS);
});

test('get returns a copy', () => {
  const s = createStore();
  const a = s.get();
  a.solid = 'cube';
  assert.equal(s.get().solid, 'dodeca');
});

test('set returns the changed keys and notifies once, with the source', () => {
  const s = createStore();
  const calls = [];
  s.subscribe((settings, changed, source) => calls.push({ solid: settings.solid, changed, source }));
  assert.deepEqual(s.set({ solid: 'cube', hue: 0.5 }, 'ui'), ['solid', 'hue']);
  assert.deepEqual(calls, [{ solid: 'cube', changed: ['solid', 'hue'], source: 'ui' }]);
});

test('no notification when nothing changed', () => {
  const s = createStore();
  let n = 0;
  s.subscribe(() => n++);
  assert.deepEqual(s.set({ solid: 'dodeca' }), []);
  assert.deepEqual(s.set({ bogus: 3 }), []);
  assert.deepEqual(s.set({ leds: 14.2 }), []);
  assert.deepEqual(s.set(null), []);
  assert.equal(n, 0);
});

test('set normalises: a bad value becomes the default, a range is clamped', () => {
  const s = createStore({ solid: 'cube' });
  s.set({ solid: 'nope', dist: 100 }, 'link');
  assert.equal(s.get().solid, 'dodeca');
  assert.equal(s.get().dist, 8);
});

test('the default source is main; unsubscribe stops calls', () => {
  const s = createStore();
  const seen = [];
  const off = s.subscribe((_, __, source) => seen.push(source));
  s.set({ hue: 0.1 });
  off();
  s.set({ hue: 0.2 });
  assert.deepEqual(seen, ['main']);
});

test('a set made inside a subscriber is delivered after the round, not nested', () => {
  const s = createStore();
  const order = [];
  s.subscribe((st, changed) => {
    order.push(`a:${changed.join(',')}`);
    if (changed.includes('solid')) s.set({ pattern: 'chase' }, 'show');
  });
  s.subscribe((st, changed) => order.push(`b:${changed.join(',')}:${st.pattern}`));
  s.set({ solid: 'cube' });
  assert.deepEqual(order, ['a:solid', 'b:solid:rainbow', 'a:pattern', 'b:pattern:chase']);
  assert.equal(s.get().pattern, 'chase');
});
