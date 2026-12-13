// page: opening a page built from this build and reading it, for the browser cases and for
// scratch scripts. Owner: T00 (plans/T00-foundation.md, M2). Adapted from
// Synthwave_Fractal_Viewer_E tests/browser/lib/page.mjs (hook renamed to __psv; no
// settle() on the hook here: the view's `moving` flag is read instead).
//
// USAGE:  import { openPage, settle, hook, hookSettings, hookView, hookInfo, readCanvas, compareReadings, flatShare, meanColour } from '../lib/page.mjs';
//   openPage(context, url, { query = '', hash = '', settle = true, timeoutMs = 20000 })
//       a new page on url + query + hash; waits for window.__psv.ready and two frames
//       (window.__psv.frames > 1), then (by default) for settle(). Resolves { page, log }
//       where log collects { errors (page errors and console errors), warnings (console
//       warnings), requests (every URL the page asked for) }.
//   settle(page, { frames = 3, timeoutMs = 20000 })
//       waits until window.__psv.view().moving is false, then for `frames` more frames.
//       Settings with spin 0 and speed 0 (address r=0&v=0) give a picture that holds still.
//   hook(page, name)  a JSON copy of window.__psv[name]() ('settings', 'view', 'audio',
//       'info'); hookSettings, hookView, hookInfo are the same for one name.
//   readCanvas(page, { cols = 32, id = 'psv-canvas' })
//       the canvas as drawn, read inside a frame callback asked for after the product's
//       own: from its WebGL2 context with readPixels (getContext('webgl2') returns the
//       product's own context; it keeps its buffer, CONTEXT_ATTRIBUTES), else from a 2D
//       context. Resolves { kind: 'webgl2'|'2d'|'none', width, height, cols, rows, thumb,
//       checksum, max }: thumb is cols x rows cells (rows from the aspect), each the mean R,
//       G, B of its block, flat, top row first; checksum is over every byte; max is the
//       largest channel value of any pixel.
//   compareReadings(a, b, { margin = 8 })
//       { share, maxDiff, meanDiff, sameSize }: share is the fraction of cells whose
//       largest channel difference is over margin (0..255). Readings of different sizes
//       give share 1 and sameSize false.
//   flatShare(reading, { margin = 8 })  the fraction of cells within margin of the mean
//       colour of the whole reading: near 1 means a flat picture.
//   meanColour(reading)  [r, g, b], the mean over all cells (0..255)

import { HOOK, IDS } from '../../../src/contracts.js';

export async function settle(page, { frames = 3, timeoutMs = 20000 } = {}) {
  await page.waitForFunction((hook) => window[hook] && window[hook].ready && !window[hook].view().moving, HOOK, { timeout: timeoutMs });
  const start = await page.evaluate((hook) => window[hook].frames, HOOK);
  await page.waitForFunction(({ hook, n }) => window[hook].frames >= n, { hook: HOOK, n: start + frames }, { timeout: timeoutMs });
}

export async function openPage(context, url, { query = '', hash = '', settle: wait = true, timeoutMs = 20000 } = {}) {
  const page = await context.newPage();
  const log = { errors: [], warnings: [], requests: [] };
  page.on('pageerror', (e) => log.errors.push(`page: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') log.errors.push(`console: ${m.text()}`);
    else if (m.type() === 'warning') log.warnings.push(`console: ${m.text()}`);
  });
  page.on('request', (r) => log.requests.push(r.url()));
  const q = query && !query.startsWith('?') ? `?${query}` : query;
  const h = hash && !hash.startsWith('#') ? `#${hash}` : hash;
  await page.goto(url + q + h);
  await page.waitForFunction((hook) => window[hook] && window[hook].ready && window[hook].frames > 1, HOOK, { timeout: timeoutMs });
  if (wait) await settle(page, { timeoutMs });
  return { page, log };
}

export const hook = (page, name) => page.evaluate(({ h, n }) => JSON.parse(JSON.stringify(window[h][n]())), { h: HOOK, n: name });
export const hookSettings = (page) => hook(page, 'settings');
export const hookView = (page) => hook(page, 'view');
export const hookInfo = (page) => hook(page, 'info');

export function readCanvas(page, { cols = 32, id = IDS.canvas } = {}) {
  return page.evaluate(({ cols, id }) => new Promise((done) => requestAnimationFrame(() => {
    const canvas = document.getElementById(id);
    const empty = (kind, w = 0, h = 0) => ({ kind, width: w, height: h, cols: 0, rows: 0, thumb: [], checksum: 0, max: 0 });
    if (!canvas) { done(empty('none')); return; }
    const w = canvas.width;
    const h = canvas.height;
    let data;
    let kind;
    let flip = false;
    const gl = canvas.getContext('webgl2');
    if (gl) {
      kind = 'webgl2';
      data = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
      // Read the canvas itself, whatever the product left bound, and put its binding back.
      const was = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, was);
      flip = true; // readPixels starts at the bottom row
    } else {
      const ctx = canvas.getContext('2d');
      if (!ctx) { done(empty('none', w, h)); return; }
      kind = '2d';
      data = ctx.getImageData(0, 0, w, h).data;
    }
    const rows = Math.max(1, Math.round((cols * h) / w));
    const sums = new Float64Array(cols * rows * 4);
    let checksum = 0;
    let max = 0;
    for (let y = 0; y < h; y++) {
      const sy = flip ? h - 1 - y : y;
      const cy = Math.min(rows - 1, Math.floor((y * rows) / h));
      for (let x = 0; x < w; x++) {
        const i = (sy * w + x) * 4;
        const cell = (cy * cols + Math.min(cols - 1, Math.floor((x * cols) / w))) * 4;
        sums[cell] += data[i];
        sums[cell + 1] += data[i + 1];
        sums[cell + 2] += data[i + 2];
        sums[cell + 3] += 1;
        if (data[i] > max) max = data[i];
        if (data[i + 1] > max) max = data[i + 1];
        if (data[i + 2] > max) max = data[i + 2];
        checksum = (checksum * 31 + data[i] + 3 * data[i + 1] + 7 * data[i + 2] + 11 * data[i + 3]) % 2147483647;
      }
    }
    const thumb = [];
    for (let c = 0; c < cols * rows; c++) {
      const n = sums[c * 4 + 3] || 1;
      thumb.push(sums[c * 4] / n, sums[c * 4 + 1] / n, sums[c * 4 + 2] / n);
    }
    done({ kind, width: w, height: h, cols, rows, thumb, checksum, max });
  })), { cols, id });
}

export function compareReadings(a, b, { margin = 8 } = {}) {
  if (a.cols !== b.cols || a.rows !== b.rows || a.thumb.length !== b.thumb.length || !a.thumb.length) {
    return { share: 1, maxDiff: 255, meanDiff: 255, sameSize: false };
  }
  let over = 0;
  let maxDiff = 0;
  let sum = 0;
  const cells = a.thumb.length / 3;
  for (let c = 0; c < cells; c++) {
    const d = Math.max(...[0, 1, 2].map((k) => Math.abs(a.thumb[c * 3 + k] - b.thumb[c * 3 + k])));
    if (d > margin) over++;
    maxDiff = Math.max(maxDiff, d);
    sum += d;
  }
  return { share: over / cells, maxDiff, meanDiff: sum / cells, sameSize: a.width === b.width && a.height === b.height };
}

export function meanColour(reading) {
  const cells = reading.thumb.length / 3;
  if (!cells) return [0, 0, 0];
  return [0, 1, 2].map((k) => reading.thumb.reduce((s, v, i) => (i % 3 === k ? s + v : s), 0) / cells);
}

export function flatShare(reading, { margin = 8 } = {}) {
  const cells = reading.thumb.length / 3;
  if (!cells) return 1;
  const mean = meanColour(reading);
  let flat = 0;
  for (let c = 0; c < cells; c++) {
    if ([0, 1, 2].every((k) => Math.abs(reading.thumb[c * 3 + k] - mean[k]) <= margin)) flat++;
  }
  return flat / cells;
}
