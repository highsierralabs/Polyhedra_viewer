// params: the renderer's pure arithmetic. Owner: T01 (plans/T01-renderer.md).
// No DOM and no WebGL here, so the unit tests can run it under node.
//
// USAGE:  import { depthToTrace, faceStats, SCALES, scaleState, stepScale, targetSize } from './params.js';
//   depthToTrace(depth, scale = 1) -> { refl, bounces }
//       depth 0..1 (the settings' "Reflection depth") to the mirror's reflectance and the
//       bounce limit: 2 bounces at 0, about 20 at the default 0.7, 48 at 1. A resolution
//       scale under 1 (a slow device) takes the bounce limit down with it, to 60 % at the
//       lowest scale, never under 2.
//   faceStats(data) -> { sides, density }
//       for solidData(id): the sides of a face and the edge length per unit of face area
//       (perimeter / area); the shader's far-field average (where the lattice is finer
//       than a pixel) is built from it.
//   bandShare(data, band) -> 0..1  the share of a face covered by a band of half width
//       `band` inside each of its edges (the frame, in the far-field average).
//   SCALES  the resolution scales, highest first: 1 is device pixels up to a ratio of 2.
//   scaleState() -> a fresh stepper state { index: 0, ema: null, overSince: null,
//       underSince: null, lastChange: -Infinity }
//   stepScale(state, ms, now, opts?) -> a new state (the input is not changed)
//       ms: this frame's measured time; now: seconds. The average is an exponential one
//       (weight 0.1). A step down when the average has stayed over opts.high (12 ms) for
//       opts.holdDown (1 s); a step up when the average, projected to the next scale up,
//       has stayed under opts.low (7 ms) for opts.holdUp (2 s). Never two changes within
//       opts.gap (1 s), never below the last scale (0.5).
//   targetSize(cssW, cssH, dpr, scale) -> { canvasW, canvasH, traceW, traceH }
//       the canvas in device pixels up to a ratio of 2 and the trace target at the scale;
//       every size at least 1.

export const SCALES = [1, 0.85, 0.7, 0.6, 0.5];

const clamp01 = (x) => Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0));

export function depthToTrace(depth, scale = 1) {
  const d = clamp01(depth);
  const refl = 0.6 + 0.33 * d;
  const base = 2 + 46 * Math.pow(d, 2.6);
  const s = Math.min(1, Math.max(0.5, Number.isFinite(scale) ? scale : 1));
  const k = 0.6 + 0.4 * ((s - 0.5) / 0.5);
  return { refl, bounces: Math.max(2, Math.round(base * k)) };
}

export function faceStats(data) {
  const faces = data.normals.length;
  const sides = Math.round((2 * data.edges.length) / faces);
  const a = data.edge;
  const area = (sides * a * a) / (4 * Math.tan(Math.PI / sides));
  const density = (sides * a) / area;
  return { sides, density };
}

/** The share of a face covered by a band of half width `band` inside each of its edges. */
export function bandShare(data, band) {
  const { sides } = faceStats(data);
  const a = data.edge;
  const inr = a / (2 * Math.tan(Math.PI / sides)); // the polygon's own inradius
  const k = Math.max(0, 1 - band / inr);
  return 1 - k * k;
}

export function scaleState() {
  return { index: 0, ema: null, overSince: null, underSince: null, lastChange: -Infinity };
}

export function stepScale(state, ms, now, opts = {}) {
  const { high = 12, low = 7, holdDown = 1, holdUp = 2, gap = 1 } = opts;
  const s = { ...state };
  if (!Number.isFinite(ms) || ms < 0) return s;
  s.ema = s.ema === null ? ms : s.ema * 0.9 + ms * 0.1;
  if (s.ema > high) {
    if (s.overSince === null) s.overSince = now;
    s.underSince = null;
  } else {
    s.overSince = null;
  }
  const up = s.index > 0 ? SCALES[s.index - 1] / SCALES[s.index] : 0;
  if (s.index > 0 && s.ema * up * up < low) {
    if (s.underSince === null) s.underSince = now;
  } else {
    s.underSince = null;
  }
  if (now - s.lastChange < gap) return s;
  if (s.overSince !== null && now - s.overSince >= holdDown && s.index < SCALES.length - 1) {
    const r = SCALES[s.index + 1] / SCALES[s.index];
    s.index += 1;
    s.ema *= r * r;
    s.lastChange = now;
    s.overSince = null;
    s.underSince = null;
  } else if (s.underSince !== null && now - s.underSince >= holdUp) {
    s.ema *= up * up;
    s.index -= 1;
    s.lastChange = now;
    s.overSince = null;
    s.underSince = null;
  }
  return s;
}

export function targetSize(cssW, cssH, dpr, scale) {
  const r = Math.min(2, Math.max(0.25, Number.isFinite(dpr) && dpr > 0 ? dpr : 1));
  const cw = Math.max(1, Math.round((Number.isFinite(cssW) && cssW > 0 ? cssW : 1) * r));
  const ch = Math.max(1, Math.round((Number.isFinite(cssH) && cssH > 0 ? cssH : 1) * r));
  const s = Number.isFinite(scale) && scale > 0 ? Math.min(1, scale) : 1;
  return { canvasW: cw, canvasH: ch, traceW: Math.max(1, Math.round(cw * s)), traceH: Math.max(1, Math.round(ch * s)) };
}
