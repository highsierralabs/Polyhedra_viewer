// mirror-depth (R1): the reflections recede, and the depth setting sets how far.
import { go, lumas, outline, peaks } from './_util.mjs';

export const id = 'mirror-depth';
export const requirement = 'R1';
export const engines = ['chromium'];
export const timeoutMs = 90000;
export const description = 'The cube in the void seen face on (yaw 0, pitch 0), spin and speed 0, at reflection depth 0 and 1, the canvas read at 256 columns. At depth 0, along the middle row inside the outline computed from the vertices and the camera, each half holds at least two separate bright runs (luma over 90): the frame\'s edge light and a second, smaller mirror image of it nearer the centre. At depth 1 the summed luma inside the outline is at least 1.3 times that of depth 0, and the middle fifth of the row (the vanishing point, where only deep reflections reach) is at least 3 times as bright.';

export async function run(ctx) {
  const { page, log } = await ctx.open({ hash: 's=cube&e=void&y=0&x=0&r=0&v=0&d=0', timeoutMs: 90000 });
  const { readCanvas, hookView } = ctx.lib;
  const out = {};
  for (const d of [0, 1]) {
    await go(page, `s=cube&e=void&y=0&x=0&r=0&v=0&d=${d}`);
    const view = await hookView(page);
    const r = await readCanvas(page, { cols: 256 });
    const dist = outline(view, 'cube', r);
    const l = lumas(r);
    let sum = 0;
    dist.forEach((x, c) => { if (x > 0.5) sum += l[c]; });
    const mid = Math.floor(r.rows / 2);
    const row = [];
    for (let c = 0; c < r.cols; c++) if (dist[mid * r.cols + c] > 0.5) row.push(l[mid * r.cols + c]);
    const half = Math.floor(row.length / 2);
    const fifth = row.slice(Math.floor(row.length * 0.4), Math.ceil(row.length * 0.6));
    out[d] = {
      sum: Math.round(sum),
      left: peaks(row.slice(0, half), 90),
      right: peaks(row.slice(half).reverse(), 90),
      centre: +(fifth.reduce((s, v) => s + v, 0) / Math.max(1, fifth.length)).toFixed(1),
      width: row.length,
    };
  }
  const ratio = out[1].sum / Math.max(1, out[0].sum);
  const centre = out[1].centre / Math.max(0.5, out[0].centre);
  const pass = out[0].width >= 20 && out[0].left >= 2 && out[0].right >= 2 && ratio >= 1.3 && centre >= 3 && !log.errors.length;
  return { pass, detail: { depth0: out[0], depth1: out[1], ratio: +ratio.toFixed(2), centre: +centre.toFixed(1), errors: log.errors.slice(0, 3) } };
}
