// Unit tests of the pure parts of src/ui: the key map (keys.js) and the words and numbers
// (format.js). The DOM side is checked in a browser (plans/T05-ui-show.md §8). Owner: T05.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULTS, PATTERNS, SCHEMA, SOLIDS } from '../../../src/contracts.js';
import { cycle, keepsNavKey, keyAction, ownsKeys, SHORTCUTS } from '../../../src/ui/keys.js';
import { formatValue, hiddenNotice, micText, sliderStep } from '../../../src/ui/format.js';

const k = (key, extra = {}) => ({ key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, repeat: false, ...extra });
const S = { ...DEFAULTS };

test('digits 1 to 9 choose the first nine solids in list order; 0 does nothing; N and Shift+N step through all', () => {
  SOLIDS.slice(0, 9).forEach((s, i) => assert.deepEqual(keyAction(k(String(i + 1)), S).set, { solid: s.id }));
  assert.equal(keyAction(k('0'), S), null);
  assert.deepEqual(keyAction(k('n'), { ...S, solid: 'rhombc' }).set, { solid: 'ssd' });
  assert.deepEqual(keyAction(k('N', { shiftKey: true }), { ...S, solid: 'tetra' }).set, { solid: 'gi' });
  assert.deepEqual(keyAction(k('r'), { ...S, turn: 0 }).set, { turn: 1 });
  assert.deepEqual(keyAction(k('R'), { ...S, turn: 1 }).set, { turn: 0 });
});

test('P steps the presets forward, Shift+P back, both wrapping', () => {
  assert.equal(keyAction(k('p'), S).set.pattern, PATTERNS[1].id);
  assert.equal(keyAction(k('P', { shiftKey: true }), S).set.pattern, PATTERNS[PATTERNS.length - 1].id);
  const last = { ...S, pattern: PATTERNS[PATTERNS.length - 1].id };
  assert.equal(keyAction(k('p'), last).set.pattern, PATTERNS[0].id);
  assert.equal(keyAction(k('P'), S).set.pattern, PATTERNS[1].id, 'caps lock without shift is forward');
});

test('the switches toggle and the cycles cycle', () => {
  assert.deepEqual(keyAction(k('l'), S).set, { style: 'dots' });
  assert.deepEqual(keyAction(k('l'), { ...S, style: 'dots' }).set, { style: 'strip' });
  assert.deepEqual(keyAction(k('b'), S).set, { scene: 'void' });
  assert.deepEqual(keyAction(k('b'), { ...S, scene: 'space' }).set, { scene: 'studio' });
  assert.deepEqual(keyAction(k('i'), S).set, { inside: 1 });
  assert.deepEqual(keyAction(k('i'), { ...S, inside: 1 }).set, { inside: 0 });
  assert.deepEqual(keyAction(k('a'), S).set, { show: 1 });
  assert.deepEqual(keyAction(k('A'), { ...S, show: 1 }).set, { show: 0 });
  assert.deepEqual(keyAction(k('h'), S).set, { ui: 0 });
  assert.deepEqual(keyAction(k('H'), { ...S, ui: 0 }).set, { ui: 1 });
});

test('the action keys name their action; ? and Escape are the UI\'s', () => {
  assert.deepEqual(keyAction(k('m'), S), { action: 'sound' });
  assert.deepEqual(keyAction(k('f'), S), { action: 'fullscreen' });
  assert.deepEqual(keyAction(k('s'), S), { action: 'still' });
  assert.deepEqual(keyAction(k('c'), S), { action: 'copyLink' });
  assert.deepEqual(keyAction(k('?', { shiftKey: true }), S), { ui: 'help' });
  assert.deepEqual(keyAction(k('Escape'), S), { ui: 'escape' });
});

test('nothing with Ctrl, Meta or Alt, nothing on repeat, nothing for the view\'s keys', () => {
  for (const mod of ['ctrlKey', 'metaKey', 'altKey', 'repeat']) {
    for (const key of ['c', 's', 'f', '1', 'h', 'Escape']) assert.equal(keyAction(k(key, { [mod]: true }), S), null, `${mod}+${key}`);
  }
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '-', '=', ' ', 'Enter', 'Tab', 'x', 'z']) {
    assert.equal(keyAction(k(key), S), null, key);
  }
  assert.equal(keyAction(null, S), null);
});

test('every shortcut on the help card does something, and every letter bound is on the card', () => {
  const listed = SHORTCUTS.flatMap((s) => s.keys);
  for (const key of listed) {
    const e = key === 'Esc' ? k('Escape') : k(key);
    assert.notEqual(keyAction(e, S), null, key);
  }
  for (const c of 'abcdefghijklmnopqrstuvwxyz') {
    if (keyAction(k(c), S)) assert.ok(listed.includes(c.toUpperCase()), `${c} is bound but not on the card`);
  }
});

test('text fields and list boxes keep their keys; sliders and buttons do not', () => {
  assert.equal(ownsKeys({ tagName: 'INPUT', type: 'text' }), true);
  assert.equal(ownsKeys({ tagName: 'input' }), true);
  assert.equal(ownsKeys({ tagName: 'TEXTAREA' }), true);
  assert.equal(ownsKeys({ tagName: 'SELECT' }), true);
  assert.equal(ownsKeys({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(ownsKeys({ tagName: 'INPUT', type: 'range' }), false);
  assert.equal(ownsKeys({ tagName: 'BUTTON' }), false);
  assert.equal(ownsKeys(null), false);
});

test('a focused slider or list box keeps the arrow keys from the picture', () => {
  assert.equal(keepsNavKey({ tagName: 'INPUT', type: 'range' }, 'ArrowLeft'), true);
  assert.equal(keepsNavKey({ tagName: 'SELECT' }, 'ArrowDown'), true);
  assert.equal(keepsNavKey({ tagName: 'INPUT', type: 'range' }, 'p'), false);
  assert.equal(keepsNavKey({ tagName: 'BUTTON' }, 'ArrowLeft'), false);
});

test('cycle wraps both ways and starts from the first for an unknown id', () => {
  assert.equal(cycle(SOLIDS, 'gi', 1), 'tetra');
  assert.equal(cycle(SOLIDS, 'tetra', -1), 'gi');
  assert.equal(cycle(SOLIDS, 'nope', 1), 'cube');
});

test('values are shown the way a person reads them', () => {
  assert.equal(formatValue('hue', 0), '0°');
  assert.equal(formatValue('hue', 0.5), '180°');
  assert.equal(formatValue('hue', 1), '0°');
  assert.equal(formatValue('speed', 1), '1.00×');
  assert.equal(formatValue('speed', 0), 'Still');
  assert.equal(formatValue('bright', 1.25), '125%');
  assert.equal(formatValue('depth', 0.7), '70%');
  assert.equal(formatValue('leds', 14.4), '14');
  assert.equal(formatValue('spin', 0), 'Still');
  assert.equal(formatValue('spin', -0.5), '−0.50');
  assert.equal(formatValue('period', 20), '20 s');
  assert.equal(formatValue('period', 120), '2 min');
  assert.equal(formatValue('period', 95), '1 min 35 s');
  assert.equal(formatValue('sens', 0.5), '50%');
  assert.equal(formatValue('hue', NaN), '');
});

test('every number key has a step that divides its range sensibly', () => {
  for (const [key, s] of Object.entries(SCHEMA)) {
    if (s.kind !== 'number' && s.kind !== 'int') continue;
    const step = sliderStep(key);
    const n = (s.max - s.min) / step;
    assert.ok(n >= 10 && n <= 1000, `${key}: ${n} steps`);
    assert.notEqual(formatValue(key, s.default), '', key);
  }
});

test('the microphone\'s states are in words a person can act on', () => {
  for (const state of ['off', 'asking', 'on', 'denied', 'unavailable', 'error']) assert.ok(micText(state).length > 20, state);
  assert.match(micText('denied'), /refused.*settings/);
  assert.match(micText('unavailable'), /https/);
  assert.match(micText('asking'), /permission/i);
  assert.equal(micText('nonsense'), micText('off'));
  assert.match(hiddenNotice(true), /Double-tap/);
  assert.match(hiddenNotice(false), /Press H/);
});
