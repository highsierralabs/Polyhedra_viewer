// scenes-differ (R4): the three settings are what their names say, and switching back restores each.
import { go, lumas, outline } from './_util.mjs';

export const id = 'scenes-differ';
export const requirement = 'R4';
export const engines = ['chromium'];
export const timeoutMs = 150000;
export const description = "The dodecahedron, spin and speed 0, in studio, void, space and studio again. Away from the lamp (cells more than 6 cells outside the outline computed from the vertices and the camera, past the bloom's reach; 64 columns): in the void every such cell has a largest channel of at most 3 (black). In the full-resolution canvas either side of the lamp (the left and right quarters of the width, full height) the bright points (luma over 60 and over twice the mean of their 5 x 5 neighbourhood) number at least 30 in space and 0 in the void. The nebula, which the stars cannot stand in for: over the same two side quarters, cut into 16 x 16 pixel blocks, each block's brightest quarter of pixels left out (the star points) and the mean colour of the rest taken, then averaged over the blocks, the starless sky's luma in space exceeds the void's by at least 4 (of 255), and space's sky is coloured: its largest mean channel exceeds its smallest by at least 6. Under the lamp (the cells below the outline's lowest point, within its width) the studio's mean luma exceeds the void's by at least 4 (a lit surface). Switching back: the second studio picture matches the first over the lamp (at most 3% of the cells inside the outline over margin 8; the studio's backdrop lights drift with time, so they are not compared cell by cell), its surface under the lamp is within 15% of the first's mean luma, and it has no bright points left from space.";

// the product: lift 14.1 and spread 21.5 (Chromium); without the nebula 0.19 and 1.23 (T06 D13)
const NEBULA_LIFT = 4;
const NEBULA_SPREAD = 6;

async function stars(page) {
  return page.evaluate(() => new Promise((done) => requestAnimationFrame(() => {
    const canvas = document.getElementById('psv-canvas');
    const gl = canvas.getContext('webgl2');
    const w = canvas.width;
    const h = canvas.height;
    const px = new Uint8Array(w * h * 4);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const L = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) L[i] = 0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2];
    let n = 0;
    let sum = 0;
    for (let y = 2; y < h - 2; y++) {
      for (let x = 2; x < w - 2; x++) {
        if (x >= w * 0.25 && x < w * 0.75) continue; // the strips either side of the lamp
        const v = L[y * w + x];
        sum += v;
        if (v <= 60) continue;
        let m = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) m += L[(y + dy) * w + x + dx];
        if (v > (2 * m) / 25) n++;
      }
    }
    // the sky without its stars: each 16 x 16 block of the side quarters, its brightest
    // quarter of pixels left out, the mean colour of the rest; then the mean over the blocks
    const B = 16;
    const sky = [0, 0, 0];
    let blocks = 0;
    for (let by = 0; by + B <= h; by += B) {
      for (let bx = 0; bx + B <= w; bx += B) {
        if (bx + B > w * 0.25 && bx < w * 0.75) continue;
        const idx = [];
        for (let y = by; y < by + B; y++) for (let x = bx; x < bx + B; x++) idx.push(y * w + x);
        idx.sort((a, b) => L[a] - L[b]);
        const keep = Math.floor(idx.length * 0.75);
        const m = [0, 0, 0];
        for (let k = 0; k < keep; k++) { const i = idx[k]; m[0] += px[i * 4]; m[1] += px[i * 4 + 1]; m[2] += px[i * 4 + 2]; }
        for (let k = 0; k < 3; k++) sky[k] += m[k] / keep;
        blocks++;
      }
    }
    done({ points: n, mean: sum / ((w - 4) * (h - 4) / 2), sky: sky.map((v) => v / Math.max(1, blocks)) });
  })));
}

export async function run(ctx) {
  const { page, log } = await ctx.open({ hash: 'r=0&v=0', timeoutMs: 120000 });
  const { readCanvas, compareReadings, hookView } = ctx.lib;
  const out = {};
  const readings = {};
  let dist = null;
  let reading = null;
  for (const [key, scene] of [['studio', 'studio'], ['void', 'void'], ['space', 'space'], ['studio2', 'studio']]) {
    await go(page, `r=0&v=0&e=${scene}`, { timeoutMs: 90000 });
    reading = await readCanvas(page, { cols: 64 });
    dist ??= outline(await hookView(page), 'dodeca', reading);
    readings[key] = reading;
    out[key] = { ...(await stars(page)), scale: (await ctx.lib.hookInfo(page)).scale };
  }
  const cols = reading.cols;
  // cells under the lamp: rows below the outline's lowest inside cell, columns within its span
  let lowRow = 0;
  let c0 = cols;
  let c1 = 0;
  dist.forEach((d, c) => { if (d > 0) { lowRow = Math.max(lowRow, Math.floor(c / cols)); c0 = Math.min(c0, c % cols); c1 = Math.max(c1, c % cols); } });
  const under = (r) => {
    const l = lumas(r);
    let s = 0; let n = 0;
    for (let c = 0; c < l.length; c++) {
      const row = Math.floor(c / cols);
      const col = c % cols;
      if (row > lowRow + 1 && col >= c0 && col <= c1 && dist[c] < -1) { s += l[c]; n++; }
    }
    return n ? s / n : 0;
  };
  let voidMax = 0;
  dist.forEach((d, c) => { if (d < -6) voidMax = Math.max(voidMax, ...readings.void.thumb.slice(c * 3, c * 3 + 3)); });
  const studioUnder = under(readings.studio);
  const voidUnder = under(readings.void);
  const lampOnly = (r) => ({ ...r, thumb: r.thumb.map((v, i) => (dist[Math.floor(i / 3)] > 1 ? v : 0)) });
  const inside = dist.filter((d) => d > 1).length / dist.length;
  const back = compareReadings(lampOnly(readings.studio), lampOnly(readings.studio2), { margin: 8 }).share / Math.max(inside, 1e-3);
  const studio2Under = under(readings.studio2);
  // the nebula: the starless sky of space against the void's, and its colour
  const skyLuma = (s) => 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
  const nebulaLift = skyLuma(out.space.sky) - skyLuma(out.void.sky);
  const nebulaSpread = Math.max(...out.space.sky) - Math.min(...out.space.sky);
  const nebulaOk = nebulaLift >= NEBULA_LIFT && nebulaSpread >= NEBULA_SPREAD;
  const pass = voidMax <= 3 && out.space.points >= 30 && out.void.points === 0 && nebulaOk && studioUnder - voidUnder >= 4 && back <= 0.03 && Math.abs(studio2Under - studioUnder) <= 0.15 * studioUnder && out.studio2.points === 0 && !log.errors.length;
  const r1 = (a) => a.map((v) => +v.toFixed(2));
  return { pass, detail: { voidMax: +voidMax.toFixed(1), scale: out.space.scale, points: { space: out.space.points, void: out.void.points, studio: out.studio.points, studio2: out.studio2.points }, nebula: { space: r1(out.space.sky), void: r1(out.void.sky), lift: +nebulaLift.toFixed(2), spread: +nebulaSpread.toFixed(2) }, under: { studio: +studioUnder.toFixed(1), void: +voidUnder.toFixed(1), studio2: +studio2Under.toFixed(1) }, back: +back.toFixed(3), errors: log.errors.slice(0, 3) } };
}
