// Shared helpers for the browser cases (a file starting with "_" is not a case). Owner: T06
// (plans/T06-integration.md, M3). Nothing here judges: each case states its own margins.
//
//   go(page, hash)         types an address into the page (location.hash: the product's
//                          hashchange path), then waits for the view to settle and for a
//                          new scene's program to be drawn
//   lumaOf(reading, cell)  the luma (0..255) of one cell of a readCanvas reading
//   lumas(reading)         every cell's luma, top row first
//   project(view, p, w, h) a world point to CSS pixels of a w x h canvas (y down), from the
//                          camera in the hook's View, by the inverse of viewRay
//                          (src/core/vec.js); null behind the eye
//   hull(points)           the convex hull of 2D points, counter-clockwise
//   hullDistance(hull, x, y)  signed distance of (x, y) from the hull's boundary (positive
//                          inside)
//   outline(view, solid, reading)  per cell of the reading: the signed distance, in cells,
//                          of its centre from the solid's projected outline
//   series(values)         { min, max, mean }
//   corr(a, b)             Pearson correlation of two equal-length series
//   writeWav(path)         a 16-bit mono WAV of 8 s: 1 s of a loud chord with noise, 1 s of
//                          silence, repeated (for Chromium's fake microphone)
//   peaks(values, thr)     how many runs of values above thr there are

import { writeFileSync } from 'node:fs';
import { HOOK } from '../../../src/contracts.js';
import { solidData } from '../../../src/core/solids.js';
import { settle } from '../lib/page.mjs';

export async function go(page, hash, { timeoutMs = 60000 } = {}) {
  const before = await page.evaluate((h) => window[h].frames, HOOK);
  await page.evaluate((text) => { location.hash = text; }, hash);
  await page.waitForFunction(({ h, n }) => window[h].frames >= n, { h: HOOK, n: before + 3 }, { timeout: timeoutMs });
  await settle(page, { frames: 3, timeoutMs });
}

export const lumaOf = (r, c) => 0.2126 * r.thumb[c * 3] + 0.7152 * r.thumb[c * 3 + 1] + 0.0722 * r.thumb[c * 3 + 2];
export const lumas = (r) => Array.from({ length: r.thumb.length / 3 }, (_, c) => lumaOf(r, c));

export function project(view, p, w, h) {
  const d = [p[0] - view.pos[0], p[1] - view.pos[1], p[2] - view.pos[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const z = -dot(d, view.back);
  if (z <= 1e-6) return null;
  const aspect = w / h;
  const t = Math.tan(view.fov / 2);
  const nx = dot(d, view.right) / z / (t * Math.max(1, aspect));
  const ny = dot(d, view.up) / z / (t * Math.max(1, 1 / aspect));
  return [((nx + 1) / 2) * w, ((1 - ny) / 2) * h];
}

export function hull(points) {
  const pts = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (const p of pts.slice().reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

export function hullDistance(h, x, y) {
  let inside = true;
  let best = Infinity;
  for (let i = 0; i < h.length; i++) {
    const a = h[i];
    const b = h[(i + 1) % h.length];
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const len = Math.hypot(ex, ey) || 1;
    // in screen space (y down) a counter-clockwise hull of the sort above has the inside to the left
    const side = (ex * (y - a[1]) - ey * (x - a[0])) / len;
    if (side < 0) inside = false;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (len * len)));
    best = Math.min(best, Math.hypot(x - (a[0] + ex * t), y - (a[1] + ey * t)));
  }
  return inside ? best : -best;
}

export function outline(view, solid, reading) {
  const w = reading.width;
  const h = reading.height;
  const pts = solidData(solid).vertices.map((v) => project(view, v, w, h)).filter(Boolean);
  const hh = hull(pts);
  // the hull of the sort above runs clockwise on screen (y down); make the inside test agree
  const signed = (x, y) => {
    const d = hullDistance(hh, x, y);
    const d2 = hullDistance(hh.slice().reverse(), x, y);
    return Math.max(d, d2);
  };
  const cw = w / reading.cols;
  const ch = h / reading.rows;
  const out = [];
  for (let row = 0; row < reading.rows; row++) {
    for (let col = 0; col < reading.cols; col++) out.push(signed((col + 0.5) * cw, (row + 0.5) * ch) / Math.max(cw, ch));
  }
  return out;
}

export function series(values) {
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  for (const v of values) { min = Math.min(min, v); max = Math.max(max, v); sum += v; }
  return { min, max, mean: values.length ? sum / values.length : 0 };
}

export function corr(a, b) {
  const n = Math.min(a.length, b.length);
  const ma = a.slice(0, n).reduce((s, v) => s + v, 0) / n;
  const mb = b.slice(0, n).reduce((s, v) => s + v, 0) / n;
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return saa && sbb ? sab / Math.sqrt(saa * sbb) : 0;
}

export function peaks(values, thr) {
  let n = 0;
  let above = false;
  for (const v of values) {
    if (v > thr && !above) n++;
    above = v > thr;
  }
  return n;
}

export function writeWav(path) {
  const rate = 48000;
  const n = rate * 8;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  let seed = 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 - 0.5; };
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const on = Math.floor(t) % 2 === 0 ? 1 : 0;
    const chord = (Math.sin(2 * Math.PI * 110 * t) + Math.sin(2 * Math.PI * 440 * t) + Math.sin(2 * Math.PI * 1760 * t)) / 3;
    const s = on * (0.6 * chord + 0.3 * rnd());
    b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(s * 32767))), 44 + i * 2);
  }
  writeFileSync(path, b);
}
