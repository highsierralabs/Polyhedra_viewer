// vec: the few vector helpers the modules share, and the view ray. Owner: T00
// (plans/T00-foundation.md, M1). Vectors are plain arrays [x, y, z].
//
// USAGE:  import { add, sub, scale, dot, cross, length, normalize, mix, clamp, lookBasis,
//                  viewRay, pixelAngle, basisArray } from './vec.js';
//   lookBasis(yaw, pitch) -> { right, up, back }   back points from the centre toward an eye
//       at that yaw and pitch: [cos(pitch) sin(yaw), sin(pitch), cos(pitch) cos(yaw)]. Yaw
//       0 looks along -z; positive yaw moves the eye toward +x; positive pitch raises it.
//       right is horizontal; right x up = back.
//   viewRay(view, ndcX, ndcY, aspect) -> unit direction   ndc in -1..1 (y up) over the
//       whole view, aspect = width / height. The field of view spans the shorter side; the
//       shader's psv_ray (src/core/glsl.js) is the same formula.
//   pixelAngle(fov, width, height)  radians a pixel: fov / min(width, height)
//   basisArray(view)  the column-major mat3 of right, up, back (for uCamBasis)

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a) => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a) => {
  const l = length(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export function lookBasis(yaw, pitch) {
  const cp = Math.cos(pitch);
  const back = [cp * Math.sin(yaw), Math.sin(pitch), cp * Math.cos(yaw)];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = cross(back, right);
  return { right, up, back };
}

export function viewRay(view, ndcX, ndcY, aspect) {
  const t = Math.tan(view.fov / 2);
  const sx = ndcX * t * Math.max(1, aspect);
  const sy = ndcY * t * Math.max(1, 1 / aspect);
  return normalize([
    view.right[0] * sx + view.up[0] * sy - view.back[0],
    view.right[1] * sx + view.up[1] * sy - view.back[1],
    view.right[2] * sx + view.up[2] * sy - view.back[2],
  ]);
}

export const pixelAngle = (fov, width, height) => fov / Math.max(1, Math.min(width, height));

export const basisArray = (view) => [...view.right, ...view.up, ...view.back];
