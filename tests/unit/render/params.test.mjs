// Unit tests of the renderer's pure arithmetic (src/render/params.js). Owner: T01.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCALES, bandShare, depthToTrace, faceStats, scaleState, stepScale, targetSize } from '../../../src/render/params.js';
import { solidData } from '../../../src/core/solids.js';

test('depth maps to 2 bounces at 0, about 20 at the default, 48 at 1', () => {
  assert.equal(depthToTrace(0).bounces, 2);
  const mid = depthToTrace(0.7).bounces;
  assert.ok(mid >= 18 && mid <= 22, `default depth gave ${mid} bounces`);
  assert.equal(depthToTrace(1).bounces, 48);
});

test('depth: bounces and reflectance never fall as depth rises, and stay in range', () => {
  let prev = depthToTrace(0);
  for (let i = 1; i <= 100; i++) {
    const t = depthToTrace(i / 100);
    assert.ok(t.bounces >= prev.bounces && t.refl >= prev.refl);
    assert.ok(t.refl > 0 && t.refl < 1);
    prev = t;
  }
  assert.deepEqual(depthToTrace(Number.NaN), depthToTrace(0));
  assert.deepEqual(depthToTrace(7), depthToTrace(1));
});

test('a lower resolution scale lowers the bounce limit, never under 2', () => {
  assert.ok(depthToTrace(1, 0.5).bounces < depthToTrace(1, 1).bounces);
  assert.equal(depthToTrace(1, 0.5).bounces, Math.round(48 * 0.6));
  assert.equal(depthToTrace(0, 0.5).bounces, 2);
});

test('face stats: sides and edge length per unit of face area', () => {
  const cube = solidData('cube');
  assert.equal(faceStats(cube).sides, 4);
  assert.ok(Math.abs(faceStats(cube).density - 4 / cube.edge) < 1e-9);
  assert.equal(faceStats(solidData('dodeca')).sides, 5);
  for (const id of ['tetra', 'octa', 'icosa']) assert.equal(faceStats(solidData(id)).sides, 3);
});

test('band share: 0 for no band, the square ring for a cube, 1 for a band past the centre', () => {
  const cube = solidData('cube');
  assert.equal(bandShare(cube, 0), 0);
  const b = 0.05;
  const a = cube.edge;
  assert.ok(Math.abs(bandShare(cube, b) - (1 - ((a - 2 * b) / a) ** 2)) < 1e-9);
  assert.equal(bandShare(cube, 10), 1);
});

test('scale stepper: a long frame time steps down after a second, once a second at most', () => {
  let s = scaleState();
  let t = 0;
  for (; t < 0.9; t += 1 / 60) s = stepScale(s, 30, t);
  assert.equal(s.index, 0, 'no change before the hold time');
  for (; t < 1.2; t += 1 / 60) s = stepScale(s, 30, t);
  assert.equal(s.index, 1);
  const changed = s.lastChange;
  for (; t < changed + 0.95; t += 1 / 60) s = stepScale(s, 30, t);
  assert.equal(s.index, 1, 'no second change within a second');
  for (; t < 20; t += 1 / 60) s = stepScale(s, 30, t);
  assert.equal(s.index, SCALES.length - 1, 'never below the last scale');
  assert.equal(SCALES[SCALES.length - 1], 0.5);
});

test('scale stepper: a short frame time steps back up, and a middling one holds', () => {
  let s = { ...scaleState(), index: 3 };
  let t = 0;
  for (; t < 1.9; t += 1 / 60) s = stepScale(s, 2, t);
  assert.equal(s.index, 3, 'no step up before two seconds');
  for (; t < 30; t += 1 / 60) s = stepScale(s, 2, t);
  assert.equal(s.index, 0);
  let m = { ...scaleState(), index: 2 };
  for (t = 0; t < 30; t += 1 / 60) m = stepScale(m, 9, t);
  assert.equal(m.index, 2, '9 ms projected up is over the low mark: hold');
});

test('scale stepper ignores a frame time that is not a number', () => {
  const s = stepScale(scaleState(), Number.NaN, 5);
  assert.equal(s.ema, null);
  assert.equal(s.index, 0);
});

test('target size: device pixels up to a ratio of 2, the trace at the scale, never 0', () => {
  assert.deepEqual(targetSize(1280, 720, 1, 1), { canvasW: 1280, canvasH: 720, traceW: 1280, traceH: 720 });
  assert.deepEqual(targetSize(412, 915, 3, 1), { canvasW: 824, canvasH: 1830, traceW: 824, traceH: 1830 });
  assert.deepEqual(targetSize(1000, 500, 1, 0.5), { canvasW: 1000, canvasH: 500, traceW: 500, traceH: 250 });
  const tiny = targetSize(1, 1, 1, 0.3);
  assert.ok(tiny.traceW >= 1 && tiny.traceH >= 1, 'a scaled trace is never 0 wide');
  const z = targetSize(0, 0, 0, 0);
  assert.ok(z.canvasW >= 1 && z.canvasH >= 1 && z.traceW >= 1 && z.traceH >= 1);
});
