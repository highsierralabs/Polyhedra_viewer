// led-style (R2): dots and strips are different pictures, and dots are a row of lights.
import { solidData } from '../../../src/core/solids.js';
import { go, peaks, project } from './_util.mjs';

export const id = 'led-style';
export const requirement = 'R2';
export const engines = ['chromium'];
export const timeoutMs = 90000;
export const description = 'The cube in the void, 8 LEDs an edge, spin and speed 0, once in strips and once in dots. The pictures differ in more than 3% of cells (64 columns, margin 8). Along the cube\'s nearest edge, traced in JavaScript from its vertices and the camera and sampled at 120 points on the full canvas, the dots give at least 6 separate bright runs (luma over the mean of the samples) and the strip at most 2.';

async function edgeSamples(page, a, b, n) {
  return page.evaluate(({ a, b, n }) => new Promise((done) => requestAnimationFrame(() => {
    const canvas = document.getElementById('psv-canvas');
    const gl = canvas.getContext('webgl2');
    const sx = canvas.width / canvas.clientWidth;
    const sy = canvas.height / canvas.clientHeight;
    const px = new Uint8Array(4);
    const out = [];
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    for (let i = 0; i < n; i++) {
      const t = 0.08 + (0.84 * i) / (n - 1);
      const x = Math.round((a[0] + (b[0] - a[0]) * t) * sx);
      const y = Math.round(canvas.height - 1 - (a[1] + (b[1] - a[1]) * t) * sy);
      gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      out.push(0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2]);
    }
    done(out);
  })), { a, b, n });
}

export async function run(ctx) {
  const base = 's=cube&e=void&n=8&r=0&v=0&y=0.5&x=0.35';
  const { page, log } = await ctx.open({ hash: base, timeoutMs: 90000 });
  const { readCanvas, compareReadings, hookView } = ctx.lib;
  const data = solidData('cube');
  const res = {};
  for (const style of ['strip', 'dots']) {
    await go(page, `${base}&l=${style}`);
    const view = await hookView(page);
    const size = await page.evaluate(() => [document.getElementById('psv-canvas').clientWidth, document.getElementById('psv-canvas').clientHeight]);
    // the edge whose midpoint is farthest from the eye: seen through the glass (a near edge is behind its frame)
    let best = null;
    for (const [i, j] of data.edges) {
      const m = data.vertices[i].map((v, k) => (v + data.vertices[j][k]) / 2);
      const d = Math.hypot(m[0] - view.pos[0], m[1] - view.pos[1], m[2] - view.pos[2]);
      if (!best || d > best.d) best = { d, i, j };
    }
    const a = project(view, data.vertices[best.i], size[0], size[1]);
    const b = project(view, data.vertices[best.j], size[0], size[1]);
    const s = await edgeSamples(page, a, b, 120);
    const mean = s.reduce((x, y) => x + y, 0) / s.length;
    res[style] = { reading: await readCanvas(page, { cols: 64 }), runs: peaks(s, mean), mean: Math.round(mean) };
  }
  const cmp = compareReadings(res.strip.reading, res.dots.reading, { margin: 8 });
  const pass = cmp.share > 0.03 && res.dots.runs >= 6 && res.strip.runs <= 2 && !log.errors.length;
  return { pass, detail: { share: +cmp.share.toFixed(3), dots: { runs: res.dots.runs, mean: res.dots.mean }, strip: { runs: res.strip.runs, mean: res.strip.mean }, errors: log.errors.slice(0, 3) } };
}
