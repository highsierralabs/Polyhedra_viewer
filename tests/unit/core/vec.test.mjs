// Unit tests of src/core/vec.js: the basis and the view ray. Owner: T00.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { basisArray, cross, dot, length, lookBasis, pixelAngle, viewRay } from '../../../src/core/vec.js';

const near = (a, b, eps = 1e-12) => a.every((x, i) => Math.abs(x - b[i]) <= eps);

test('lookBasis is orthonormal and right-handed', () => {
  for (const [yaw, pitch] of [[0, 0], [0.6, 0.25], [-2, 1.3], [3, -1.4]]) {
    const { right, up, back } = lookBasis(yaw, pitch);
    for (const v of [right, up, back]) assert.ok(Math.abs(length(v) - 1) < 1e-12);
    assert.ok(Math.abs(dot(right, up)) < 1e-12 && Math.abs(dot(up, back)) < 1e-12 && Math.abs(dot(right, back)) < 1e-12);
    assert.ok(near(cross(right, up), back), 'right x up = back');
    assert.equal(right[1], 0, 'right is horizontal');
    assert.ok(up[1] > 0, 'up points up');
  }
  assert.ok(near(lookBasis(0, 0).back, [0, 0, 1]));
  assert.ok(lookBasis(0.5, 0).back[0] > 0, 'positive yaw moves the eye toward +x');
  assert.ok(lookBasis(0, 0.5).back[1] > 0, 'positive pitch raises the eye');
});

test('viewRay: the centre looks along -back; the field of view spans the shorter side', () => {
  const b = lookBasis(0.6, 0.25);
  const view = { ...b, pos: [0, 0, 0], fov: 0.8 };
  assert.ok(near(viewRay(view, 0, 0, 16 / 9), b.back.map((x) => -x)));
  const half = (ray) => Math.acos(-dot(ray, b.back));
  // Landscape: the top edge of the view is fov/2 from the centre; the right edge further.
  assert.ok(Math.abs(half(viewRay(view, 0, 1, 16 / 9)) - 0.4) < 1e-12);
  assert.ok(half(viewRay(view, 1, 0, 16 / 9)) > 0.4);
  // Portrait: the side edge is fov/2.
  assert.ok(Math.abs(half(viewRay(view, 1, 0, 9 / 16)) - 0.4) < 1e-12);
  assert.ok(half(viewRay(view, 0, 1, 9 / 16)) > 0.4);
  assert.ok(dot(viewRay(view, 1, 0, 1), b.right) > 0, 'ndc x positive is to the right');
  assert.ok(dot(viewRay(view, 0, 1, 1), b.up) > 0, 'ndc y positive is up');
});

test('pixelAngle and basisArray', () => {
  assert.equal(pixelAngle(0.9, 1280, 720), 0.9 / 720);
  assert.equal(pixelAngle(0.9, 412, 915), 0.9 / 412);
  const b = lookBasis(0, 0);
  assert.deepEqual(basisArray(b), [...b.right, ...b.up, ...b.back]);
});
