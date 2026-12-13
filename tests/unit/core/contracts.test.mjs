// Unit tests of src/contracts.js: the lists, the schema, normalize. Owner: T00.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as C from '../../../src/contracts.js';

const { SCHEMA, DEFAULTS, defaults, normalize, normalizeValue, SOLIDS, STYLES, PATTERNS, PALETTES, SCENES } = C;

test('the lists hold the ids of the plan, each with a name', () => {
  assert.deepEqual(SOLIDS.map((s) => s.id), ['tetra', 'cube', 'octa', 'dodeca', 'icosa', 'cubocta', 'icosid', 'trunci', 'rhombc', 'ssd', 'gd', 'gsd', 'gi']);
  assert.deepEqual(SOLIDS.map((s) => s.family), [...Array(5).fill('platonic'), ...Array(4).fill('archimedean'), ...Array(4).fill('star')]);
  assert.deepEqual(STYLES.map((s) => s.id), ['strip', 'dots']);
  assert.deepEqual(PATTERNS.map((s) => s.id), ['rainbow', 'cycle', 'chase', 'pulse', 'sparkle', 'duo', 'solid', 'aurora', 'spectrum']);
  assert.deepEqual(PALETTES.map((s) => s.id), ['neon', 'rainbow', 'ice', 'ember', 'synth', 'forest', 'gold', 'white']);
  assert.deepEqual(SCENES.map((s) => s.id), ['studio', 'void', 'space']);
  for (const list of [SOLIDS, STYLES, PATTERNS, PALETTES, SCENES]) {
    for (const item of list) assert.ok(typeof item.name === 'string' && item.name.length > 1);
    assert.equal(new Set(list.map((i) => i.id)).size, list.length);
  }
  assert.deepEqual(PATTERNS.filter((p) => p.sound).map((p) => p.id), ['spectrum']);
});

test('the schema: keys, kinds, defaults, links', () => {
  assert.deepEqual(Object.keys(SCHEMA), ['solid', 'style', 'pattern', 'palette', 'hue', 'speed', 'bright', 'depth', 'leds', 'scene', 'yaw', 'pitch', 'dist', 'inside', 'turn', 'spin', 'show', 'period', 'ui', 'sound', 'sens']);
  const letters = Object.values(SCHEMA).map((s) => s.link).filter(Boolean);
  assert.equal(new Set(letters).size, letters.length, 'link letters are distinct');
  for (const l of letters) assert.match(l, /^[a-z]$/);
  assert.equal(SCHEMA.sound.link, null);
  assert.equal(SCHEMA.sens.link, null);
  for (const [k, s] of Object.entries(SCHEMA)) {
    assert.ok(['list', 'number', 'int', 'switch'].includes(s.kind), k);
    assert.equal(normalizeValue(k, s.default), s.default, `${k}: the default is valid`);
    if (s.kind === 'number' || s.kind === 'int') assert.ok(s.min < s.max, k);
    if (s.kind === 'list') assert.ok(Array.isArray(s.list), k);
    assert.ok(typeof s.name === 'string', k);
  }
  assert.equal(DEFAULTS.solid, 'dodeca');
  assert.equal(DEFAULTS.leds, 14);
  assert.deepEqual(defaults(), DEFAULTS);
  assert.notEqual(defaults(), defaults(), 'defaults() returns a fresh object');
});

test('normalize keeps good values', () => {
  const good = { solid: 'cube', style: 'dots', pattern: 'chase', palette: 'ice', hue: 0.3, speed: 1.5, bright: 0.5, depth: 0.2, leds: 20, scene: 'space', yaw: -1, pitch: 0.5, dist: 5, inside: 1, spin: -0.5, show: 1, period: 60, ui: 0, sound: 1, sens: 0.9 };
  assert.deepEqual(normalize(good), good);
});

test('normalize drops unknown keys and fixes bad values', () => {
  assert.deepEqual(normalize({ nope: 1, __proto__: { solid: 'x' } }), {});
  assert.deepEqual(normalize(null), {});
  assert.deepEqual(normalize('solid=cube'), {});
  const out = normalize({ solid: 'sphere', style: 3, hue: 'abc', speed: NaN, inside: 2, ui: 'yes', leds: Infinity });
  assert.deepEqual(out, { solid: 'dodeca', style: 'strip', hue: 0, speed: 1, inside: 0, ui: 1, leds: 14 });
});

test('normalize clamps, rounds and wraps', () => {
  assert.deepEqual(normalize({ hue: 5, bright: 0, depth: -1, leds: 100, pitch: -3, dist: 0, period: 1 }), { hue: 1, bright: 0.2, depth: 0, leds: 40, pitch: -1.4, dist: 1.6, period: 5 });
  assert.equal(normalize({ leds: 7.6 }).leds, 8);
  assert.equal(normalize({ leds: '12' }).leds, 12);
  assert.equal(normalize({ inside: true }).inside, 1);
  assert.equal(normalize({ inside: '0' }).inside, 0);
  const TAU = Math.PI * 2;
  for (const y of [0, 1, -1, 3.2, -3.2, 10, -10, Math.PI, -Math.PI, 1000.5]) {
    const w = normalize({ yaw: y }).yaw;
    assert.ok(w >= -Math.PI && w < Math.PI, `yaw ${y} -> ${w}`);
    const d = Math.abs(((w - y) % TAU + TAU) % TAU);
    assert.ok(Math.min(d, TAU - d) < 1e-9, `yaw ${y} wraps to the same angle`);
  }
});

test('SILENCE is a frame of no sound', () => {
  assert.equal(C.SILENCE.on, false);
  assert.equal(C.SILENCE.bands.length, 16);
  for (const k of ['level', 'bass', 'mid', 'treble', 'beat']) assert.equal(C.SILENCE[k], 0);
});

test('the shared constants', () => {
  assert.equal(C.HOOK, '__psv');
  assert.deepEqual(C.IDS, { canvas: 'psv-canvas', ui: 'psv-ui', fallback: 'psv-fallback' });
  assert.equal(C.CONTEXT_ATTRIBUTES.preserveDrawingBuffer, true);
  assert.equal(C.MAX_PLANES, 32);
  assert.equal(C.EDGE_ID_STRIDE, 32);
  assert.equal(C.STANDARD_UNIFORMS.length, 15);
});
