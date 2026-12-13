// Unit tests of src/leds (plans/T03-leds-sound.md): the chunk's names and uniforms, the
// palettes, the clock (speed 0 holds, a change of speed never jumps, one step a frame),
// lamp() (finite, smooth, the mean of what the chunk shows) and the sound inputs.
// The shader itself is checked against the JavaScript mirror in a browser by
// dev/leds/probe.js; here the mirror stands in for it. Owner: T03.
// T03_SRC may point at another copy of src/ (used once to see each test fail on a broken copy).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const SRC = process.env.T03_SRC ? pathToFileURL(join(process.env.T03_SRC, '/')).href : new URL('../../../src/', import.meta.url).href;
const { DEFAULTS, PALETTES, PATTERNS, SOLIDS, STANDARD_UNIFORMS, STYLES } = await import(`${SRC}contracts.js`);
const { createLeds, patternTerms, solidSamples, syntheticBands } = await import(`${SRC}leds/index.js`);
const { PALETTE_COLOURS, paletteColours, palAt, shiftHue } = await import(`${SRC}leds/palettes.js`);
const { solidData } = await import(`${SRC}core/solids.js`);

const SIL = { on: false, level: 0, bass: 0, mid: 0, treble: 0, beat: 0, bands: new Float32Array(16) };
const settings = (patch = {}) => ({ ...DEFAULTS, ...patch });
const frameAt = (k, dt = 1 / 60, audio = SIL) => ({ time: k * dt, dt, width: 1280, height: 720, dpr: 1, fade: 1, audio });
const close = (a, b, eps) => a.every((x, i) => Math.abs(x - b[i]) <= eps);

function declared(glsl) {
  const out = {};
  for (const m of glsl.matchAll(/^\s*uniform\s+(\w+)\s+(\w+)(\[(\d+)\])?\s*;/gm)) out[m[2]] = { type: m[1], size: m[4] ? Number(m[4]) : 1 };
  return out;
}
const WIDTH = { float: 1, int: 1, vec2: 2, vec3: 3, vec4: 4 };

test('the chunk declares only uLed uniforms and uniforms() gives each a value of the right size', () => {
  const leds = createLeds();
  const decl = declared(leds.glsl);
  assert.ok(Object.keys(decl).length >= 10);
  for (const name of Object.keys(decl)) assert.match(name, /^uLed[A-Z0-9]/, name);
  for (const s of SOLIDS) for (const p of PATTERNS) {
    const values = leds.uniforms(settings({ solid: s.id, pattern: p.id }), frameAt(1));
    assert.deepEqual(Object.keys(values).sort(), Object.keys(decl).sort());
    for (const [name, { type, size }] of Object.entries(decl)) {
      const v = values[name];
      const flat = typeof v === 'number' ? [v] : [...v];
      assert.equal(flat.length, WIDTH[type] * size, `${name} has ${flat.length} numbers`);
      assert.ok(flat.every(Number.isFinite), `${name} is finite`);
    }
  }
});

test('the chunk keeps the contract: led_color defined, led_ names, nothing a chunk may not declare', () => {
  const g = createLeds().glsl;
  assert.ok(g.includes('vec3 led_color(vec3 pos, float edge, float u)'));
  for (const m of g.matchAll(/^\s*(?:vec[234]|float|int|bool|void|mat[234])\s+(\w+)\s*\(/gm)) assert.match(m[1], /^led_/, m[1]);
  for (const m of g.matchAll(/^\s*const\s+\w+\s+(\w+)/gm)) assert.match(m[1], /^LED_/, m[1]);
  assert.ok(!/#version|\bprecision\b|^\s*out\s/m.test(g));
  assert.ok(!g.includes('`'));
  for (const u of STANDARD_UNIFORMS) assert.ok(!new RegExp(`uniform\\s+\\w+\\s+${u.name}\\b`).test(g), u.name);
});

test('every pattern id has its own index and branch', () => {
  const leds = createLeds();
  const g = leds.glsl;
  assert.equal(PATTERNS.length, 9);
  PATTERNS.forEach((p, i) => {
    assert.equal(leds.uniforms(settings({ pattern: p.id }), frameAt(i + 1)).uLedPattern, i);
    if (i < PATTERNS.length - 1) assert.ok(g.includes(`uLedPattern == ${i})`), `branch ${i}`);
  });
});

test('palettes: four colours each in 0..1; hue turns colours; white stays white; the walk passes each colour', () => {
  for (const { id } of PALETTES) {
    assert.equal(PALETTE_COLOURS[id].length, 4, id);
    for (const c of PALETTE_COLOURS[id]) assert.ok(c.every((x) => x >= 0 && x <= 1), id);
  }
  assert.ok(close(shiftHue([1, 0, 0], 1 / 3), [0, 1, 0], 1e-9));
  assert.ok(close(shiftHue([0, 0, 1], 1 / 3), [1, 0, 0], 1e-9));
  for (const h of [0.13, 0.5, 0.87]) for (const c of paletteColours('white', h).colours) assert.ok(Math.abs(c[0] - c[1]) < 1e-9 && Math.abs(c[1] - c[2]) < 1e-9, `white at hue ${h}`);
  const neon = paletteColours('neon', 0);
  for (let i = 0; i < 4; i++) assert.ok(close(palAt(neon, i / 4), neon.colours[i], 1e-9), `colour ${i}`);
  assert.ok(!close(paletteColours('neon', 0.5).colours[0], neon.colours[0], 0.1));
  const rb = paletteColours('rainbow', 0.25);
  assert.equal(rb.rainbow, true);
  assert.ok(close(palAt(rb, 0), [0.5, 1, 0], 1e-9)); // hue 0.25: yellow-green on the wheel
});

test('the clock: speed 0 holds, speed 1 runs a second a second, one step a frame however often it is asked', () => {
  const a = createLeds();
  for (let k = 1; k <= 100; k++) a.uniforms(settings({ speed: 0 }), frameAt(k));
  assert.equal(a.clock(), 0);
  const b = createLeds();
  for (let k = 1; k <= 60; k++) {
    const f = frameAt(k);
    b.lamp(settings(), f);
    b.uniforms(settings(), f);
    b.uniforms(settings(), f); // a still draws the frame again
  }
  assert.ok(Math.abs(b.clock() - 1) < 1e-9, `clock ${b.clock()}`);
  const c = createLeds();
  for (let k = 1; k <= 30; k++) c.uniforms(settings({ speed: 2 }), frameAt(k));
  assert.ok(Math.abs(c.clock() - 1) < 1e-9);
});

test('a change of speed never jumps: the per-frame change at the switch is no larger than at the new speed', () => {
  const pts = solidSamples('dodeca').points;
  for (const p of PATTERNS) {
    const leds = createLeds();
    const speeds = [0.3, 0.3, 0.3, 0.3, 2, 2, 2, 2, 2];
    let prev = null;
    const changes = [];
    speeds.forEach((speed, k) => {
      const s = settings({ pattern: p.id, speed });
      leds.uniforms(s, frameAt(k + 30));
      const cols = pts.map((q) => leds.mirror(s, q.pos, q.edge, q.u));
      if (prev) changes.push(Math.max(...cols.flatMap((c, i) => c.map((x, j) => Math.abs(x - prev[i][j])))));
      prev = cols;
    });
    const atSwitch = changes[3];
    const steady = Math.max(...changes.slice(4));
    assert.ok(atSwitch <= steady * 1.1 + 1e-6, `${p.id}: ${atSwitch} at the switch, ${steady} steady`);
  }
});

test('lamp() is finite, in range and smooth in time for every pattern, palette, solid and style', () => {
  for (const { id: solid } of SOLIDS) for (const { id: style } of STYLES) for (const { id: palette } of PALETTES) for (const { id: pattern } of PATTERNS) {
    const leds = createLeds();
    let prev = null;
    let jump = 0;
    for (let k = 1; k <= 40; k++) {
      const l = leds.lamp(settings({ solid, style, palette, pattern, speed: 2 }), frameAt(k));
      assert.ok(l.length === 3 && l.every((x) => Number.isFinite(x) && x >= 0 && x <= 2.5), `${pattern} ${palette} ${solid}: ${l}`);
      if (prev) jump = Math.max(jump, ...l.map((x, i) => Math.abs(x - prev[i])));
      prev = l;
    }
    assert.ok(jump < 0.06, `${pattern} ${palette} ${solid} ${style}: lamp moved ${jump} in one frame at speed 2`);
  }
});

test('lamp() is the mean of what the chunk shows (dense samples of the mirror, every pattern)', () => {
  for (const solid of ['tetra', 'dodeca']) for (const { id: pattern } of PATTERNS) {
    const leds = createLeds();
    const s = settings({ solid, pattern, palette: 'synth' });
    let worst = 0;
    // chase and sparkle are expected values: compare over many frames
    const n = pattern === 'chase' || pattern === 'sparkle' ? 120 : 3;
    const lampSum = [0, 0, 0];
    const meanSum = [0, 0, 0];
    const pts = solidSamples(solid, 48).points;
    for (let k = 1; k <= n; k++) {
      const f = frameAt(k * 7, 1 / 7);
      const l = leds.lamp(s, f);
      const m = [0, 0, 0];
      for (const p of pts) { const c = leds.mirror(s, p.pos, p.edge, p.u); for (let j = 0; j < 3; j++) m[j] += c[j] / pts.length; }
      for (let j = 0; j < 3; j++) { lampSum[j] += l[j] / n; meanSum[j] += m[j] / n; }
      if (n === 3) worst = Math.max(worst, ...l.map((x, j) => Math.abs(x - m[j])));
    }
    if (n !== 3) worst = Math.max(...lampSum.map((x, j) => Math.abs(x - meanSum[j])));
    assert.ok(worst < (n === 3 ? 0.03 : 0.04), `${pattern} on ${solid}: lamp off by ${worst}`);
  }
});

test('sound: the gain follows the level, a beat kicks the palette, spectrum gets the bands, speed 0 still holds', () => {
  const quiet = { on: true, level: 0, bass: 0, mid: 0, treble: 0, beat: 0, bands: new Float32Array(16) };
  const loud = { on: true, level: 1, bass: 1, mid: 1, treble: 1, beat: 0, bands: Float32Array.from({ length: 16 }, (_, i) => i / 15) };
  const a = createLeds();
  let u;
  for (let k = 1; k <= 60; k++) u = a.uniforms(settings({ pattern: 'spectrum', speed: 0 }), frameAt(k, 1 / 60, quiet));
  assert.ok(Math.abs(u.uLedGain - 0.4) < 0.01, `quiet gain ${u.uLedGain}`);
  for (let k = 61; k <= 120; k++) u = a.uniforms(settings({ pattern: 'spectrum', speed: 0 }), frameAt(k, 1 / 60, loud));
  assert.ok(Math.abs(u.uLedGain - 1.3) < 0.01, `loud gain ${u.uLedGain}`);
  assert.ok(close(u.uLedBands, [...loud.bands], 1e-6));
  assert.equal(a.clock(), 0);
  const kickBefore = u.uLedKick;
  u = a.uniforms(settings({ pattern: 'spectrum', speed: 0 }), frameAt(121, 1 / 60, { ...loud, beat: 1 }));
  for (let k = 122; k <= 160; k++) u = a.uniforms(settings({ pattern: 'spectrum', speed: 0 }), frameAt(k, 1 / 60, loud));
  assert.ok(Math.abs(u.uLedKick - kickBefore - 0.08) < 0.005, `kick ${kickBefore} -> ${u.uLedKick}`);
  // sound off again: the gain eases back to 1 (no jump in one frame)
  const g0 = u.uLedGain;
  u = a.uniforms(settings({ pattern: 'spectrum' }), frameAt(161, 1 / 60, SIL));
  assert.ok(u.uLedGain < g0 && u.uLedGain > 1 && g0 - u.uLedGain < 0.1, `${g0} -> ${u.uLedGain}`);
  // louder runs faster at the same speed
  const q = createLeds();
  const l = createLeds();
  for (let k = 1; k <= 60; k++) { q.uniforms(settings(), frameAt(k, 1 / 60, quiet)); l.uniforms(settings(), frameAt(k, 1 / 60, loud)); }
  assert.ok(l.clock() > q.clock() * 3, `${l.clock()} vs ${q.clock()}`);
  // sparkle's density grows with the treble
  assert.ok(patternTerms(4, 1, 0.75)[2] > patternTerms(4, 1, 0.25)[2]);
});

test('without sound the spectrum is a slow synthetic signal that holds at speed 0', () => {
  const b1 = syntheticBands(3);
  const b2 = syntheticBands(3.5);
  assert.ok(b1.every((x) => x >= 0 && x <= 1));
  assert.ok(b1.some((x, i) => Math.abs(x - b2[i]) > 0.05));
  const leds = createLeds();
  let u1;
  let u2;
  for (let k = 1; k <= 30; k++) u1 = leds.uniforms(settings({ pattern: 'spectrum', speed: 0 }), frameAt(k));
  for (let k = 31; k <= 60; k++) u2 = leds.uniforms(settings({ pattern: 'spectrum', speed: 0 }), frameAt(k));
  assert.deepEqual(u1.uLedBands, u2.uLedBands);
});

test('time terms are wrapped phases (no large number reaches the shader)', () => {
  for (let p = 0; p < 9; p++) for (const T of [0, 1.7, 599.9, 86400 * 3 + 0.37]) {
    const P = patternTerms(p, T);
    assert.ok(P.every((x) => Number.isFinite(x) && Math.abs(x) <= 900), `${p} ${T}: ${P}`);
  }
});

test('a star\'s short creases: sparkle flashes on them and pulse runs along them', () => {
  const s = solidData('gi');
  const short = s.creases.filter((c) => c.len < 0.3);
  assert.ok(short.length >= 100);
  // sparkle, dots, 8 LEDs an edge of the mean length: some dot of a short crease flashes
  // above the dim base in some frame
  const leds = createLeds();
  const sp = settings({ solid: 'gi', pattern: 'sparkle', style: 'dots', leds: 8, palette: 'white' });
  let flash = 0;
  for (let k = 1; k <= 200; k++) {
    leds.uniforms(sp, frameAt(k));
    for (const c of short.slice(0, 40)) {
      const n = Math.max(1, Math.floor((c.len * 8) / s.edge + 0.5));
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n;
        const pos = [0, 1, 2].map((j) => c.a[j] + (c.b[j] - c.a[j]) * u);
        flash = Math.max(flash, Math.max(...leds.mirror(sp, pos, c.id, u, c.len)));
      }
    }
  }
  assert.ok(flash > 0.6, `the brightest dot on a short crease reached only ${flash}`);
  // pulse: along one short crease the brightness is not the same from end to end
  const pl = settings({ solid: 'gi', pattern: 'pulse', palette: 'white' });
  const l2 = createLeds();
  l2.uniforms(pl, frameAt(5));
  const c = short[0];
  const along = [0.05, 0.25, 0.5, 0.75, 0.95].map((u) => {
    const pos = [0, 1, 2].map((j) => c.a[j] + (c.b[j] - c.a[j]) * u);
    return l2.mirror(pl, pos, c.id, u, c.len)[0];
  });
  assert.ok(Math.max(...along) - Math.min(...along) > 0.05, `pulse is flat along a short crease: ${along.map((x) => x.toFixed(3))}`);
});
