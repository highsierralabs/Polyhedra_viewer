// Unit tests of src/core/link.js: encode/decode round trip over random settings, garbage.
// Owner: T00.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULTS, SCHEMA, normalize } from '../../../src/contracts.js';
import { decode, encode } from '../../../src/core/link.js';

const LINKED = Object.keys(SCHEMA).filter((k) => SCHEMA[k].link);

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomSettings(r) {
  const out = {};
  for (const [k, s] of Object.entries(SCHEMA)) {
    if (s.kind === 'list') out[k] = s.list[Math.floor(r() * s.list.length)].id;
    else if (s.kind === 'switch') out[k] = r() < 0.5 ? 0 : 1;
    else if (s.kind === 'int') out[k] = Math.round(s.min + r() * (s.max - s.min));
    else out[k] = s.min + r() * (s.max - s.min);
  }
  return normalize(out);
}

const angle = (a, b) => {
  const d = Math.abs(a - b) % (2 * Math.PI);
  return Math.min(d, 2 * Math.PI - d);
};

test('the defaults encode as the empty string, and decode gives them back', () => {
  assert.equal(encode(DEFAULTS), '');
  const back = decode('');
  for (const k of LINKED) assert.equal(back[k], DEFAULTS[k]);
  assert.ok(!('sound' in back) && !('sens' in back));
});

test('encode: only changed linked keys, numbers to three decimals, no #', () => {
  const t = encode({ ...DEFAULTS, solid: 'cube', hue: 0.123456, sound: 1, sens: 0.9, leds: 20 });
  assert.equal(t, 's=cube&h=0.123&n=20');
  assert.equal(encode({ ...DEFAULTS, dist: 4 }), 'z=4');
  assert.equal(encode({ ...DEFAULTS, yaw: -0.0001 }), 'y=0');
});

test('round trip over 500 random settings', () => {
  const r = rng(12345);
  for (let i = 0; i < 500; i++) {
    const s = randomSettings(r);
    const text = encode(s);
    assert.doesNotMatch(text, /^#/);
    const back = decode(text);
    assert.deepEqual(Object.keys(back).sort(), [...LINKED].sort());
    for (const k of LINKED) {
      const kind = SCHEMA[k].kind;
      if (k === 'yaw') assert.ok(angle(back[k], s[k]) <= 0.0005 + 1e-12, `yaw ${s[k]} -> ${back[k]} (${text})`);
      else if (kind === 'number') assert.ok(Math.abs(back[k] - s[k]) <= 0.0005 + 1e-12, `${k} ${s[k]} -> ${back[k]}`);
      else assert.equal(back[k], s[k], `${k} (${text})`);
    }
    assert.equal(encode(back), text, 'encode(decode(t)) = t');
  }
});

test('decode never throws on garbage, and gives defaults for what it cannot read', () => {
  const r = rng(7);
  const junk = ['#', '&&&', '=', 's=', '=cube', 's=sphere', 'z=abc', 'z=1e999', 'i=2', '%E0%A4%A', 's=%', 'q=1', '#s=cube&s=tetra', 'x=NaN&y=Infinity', '<script>', '\u0000￿'];
  for (let i = 0; i < 200; i++) {
    let t = '';
    const n = Math.floor(r() * 40);
    for (let j = 0; j < n; j++) t += String.fromCharCode(Math.floor(r() * 0x2fff));
    junk.push(t);
  }
  for (const t of [...junk, null, undefined, 42, {}]) {
    let back;
    assert.doesNotThrow(() => { back = decode(t); }, `decode(${JSON.stringify(t)})`);
    assert.deepEqual(Object.keys(back).sort(), [...LINKED].sort());
    assert.deepEqual(normalize(back), back, 'every value is valid');
  }
  assert.equal(decode('s=sphere&z=abc').solid, 'dodeca');
  assert.equal(decode('s=sphere&z=abc').dist, DEFAULTS.dist);
  assert.equal(decode('#s=cube&s=tetra').solid, 'tetra', 'the last value of a repeated key wins');
  assert.equal(decode('?s=cube').solid, 'cube');
  assert.equal(decode('z=1e999').dist, DEFAULTS.dist, 'a number that is not finite is a bad value');
  assert.equal(decode('z=99').dist, 8, 'a finite number out of range is clamped');
  assert.equal(decode('i=2').inside, 0);
});

// R3 (Polyhedra Viewer): an address written by Platonic Solids Viewer v1.1.0 opens here with
// the same look. The first address is one that build's link-roundtrip case wrote; the others
// name each of its five solids. The values are what that build's decode gave for them.
test('R3: Platonic Solids Viewer addresses decode to the same settings here', () => {
  const full = decode('#s=cube&l=dots&c=ember&v=0&e=void&y=0.892&x=0.133&z=4.322&r=0');
  assert.deepEqual(
    { solid: full.solid, style: full.style, palette: full.palette, speed: full.speed, scene: full.scene, yaw: full.yaw, pitch: full.pitch, dist: full.dist, spin: full.spin },
    { solid: 'cube', style: 'dots', palette: 'ember', speed: 0, scene: 'void', yaw: 0.892, pitch: 0.133, dist: 4.322, spin: 0 },
  );
  for (const id of ['tetra', 'cube', 'octa', 'dodeca', 'icosa']) {
    const s = decode(`#s=${id}&i=1&o=1&a=1&u=0`);
    assert.equal(s.solid, id);
    assert.equal(s.inside, 1);
    assert.equal(s.turn, 1);
    assert.equal(s.show, 1);
    assert.equal(s.ui, 0);
  }
  // and the new solids travel the same way
  for (const id of ['cubocta', 'icosid', 'trunci', 'rhombc', 'ssd', 'gd', 'gsd', 'gi']) {
    assert.equal(decode(encode({ ...DEFAULTS, solid: id })).solid, id);
    assert.equal(decode(`#s=${id}`).solid, id);
  }
});
