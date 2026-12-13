// save-still (R8): the button and the key each save a PNG of the picture.
import { go } from './_util.mjs';

export const id = 'save-still';
export const requirement = 'R8';
export const engines = ['chromium', 'firefox'];
export const timeoutMs = 120000;
export const description = 'The cube in the studio from the default view, spin and speed 0: a view that is not the same top and bottom (the lamp above, its reflection in the table below). The canvas is read through its WebGL2 context (32 columns; its rows put top first, as readPixels gives the bottom row first) and its top third and bottom third must differ by more than 8 in some channel of their mean colours, so that a picture upside down would show. The Save PNG button, then the S key, each give a download whose name ends in .png and names the solid, whose bytes decode as a PNG of the canvas\'s pixel size, whose mean colour is within 4 of the canvas\'s own mean in each channel, and whose top third and bottom third (PNG rows are top first) each have a mean colour within 4 of the same third of the canvas in each channel.';

const DY = 4;

// mean colour of the rows [y0, y1) of a top-first RGB(A) buffer
function band(pixels, width, stride, y0, y1) {
  const s = [0, 0, 0];
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * stride;
      s[0] += pixels[i]; s[1] += pixels[i + 1]; s[2] += pixels[i + 2];
      n++;
    }
  }
  return s.map((v) => v / Math.max(1, n));
}

export async function run(ctx) {
  const hash = 's=cube&e=studio&r=0&v=0';
  const { page, log } = await ctx.open({ hash, timeoutMs: 110000 });
  const { readCanvas, meanColour, catchDownload, readPng, isPng } = ctx.lib;
  await go(page, hash, { timeoutMs: 110000 });
  const canvas = await readCanvas(page, { cols: 32 });
  const want = meanColour(canvas);
  const third = Math.floor(canvas.rows / 3);
  const wantTop = band(canvas.thumb, canvas.cols, 3, 0, third);
  const wantBottom = band(canvas.thumb, canvas.cols, 3, canvas.rows - third, canvas.rows);
  const asymmetric = wantTop.some((v, k) => Math.abs(v - wantBottom[k]) > 2 * DY);
  const results = [];
  let pass = asymmetric;
  const near = (a, b) => a.every((v, k) => Math.abs(v - b[k]) <= DY);
  const r1 = (a) => a.map((v) => +v.toFixed(1));
  const judge = (name, dl) => {
    const r = { name, file: dl.name };
    let ok = /\.png$/.test(dl.name) && dl.name.includes('cube') && isPng(dl.bytes);
    if (ok) {
      const png = readPng(dl.bytes);
      const mean = band(png.pixels, png.width, 4, 0, png.height);
      // the same rows as the canvas's thirds of cells
      const t = Math.round((third * png.height) / canvas.rows);
      const top = band(png.pixels, png.width, 4, 0, t);
      const bottom = band(png.pixels, png.width, 4, png.height - t, png.height);
      r.size = [png.width, png.height];
      r.mean = r1(mean);
      r.top = r1(top);
      r.bottom = r1(bottom);
      ok = png.width === canvas.width && png.height === canvas.height && near(mean, want) && near(top, wantTop) && near(bottom, wantBottom);
    }
    r.ok = ok;
    if (!ok) pass = false;
    results.push(r);
  };
  if (await page.isHidden('#psv-panel')) await page.click('#psv-b-panel');
  judge('button', await catchDownload(page, () => page.click('#psv-a-still')));
  await page.focus('#psv-canvas');
  judge('key', await catchDownload(page, () => page.keyboard.press('s')));
  if (log.errors.length) pass = false;
  return { pass, detail: { canvas: [canvas.width, canvas.height], want: r1(want), top: r1(wantTop), bottom: r1(wantBottom), asymmetric, results, errors: log.errors.slice(0, 3) } };
}
