// gesture-hygiene (R5): awkward gestures leave no blank frame, no error and live controls.
import { go } from './_util.mjs';

export const id = 'gesture-hygiene';
export const requirement = 'R5';
export const engines = ['chromium'];
export const timeoutMs = 120000;
export const description = 'The dodecahedron in the void, spin and speed 0. A sampler reads a 48 x 48 block at the centre of the canvas after the product\'s draw in every frame, and notes each frame whose block differs from the frame before (a checksum over the block\'s bytes). Gestures: a drag carried out of the window and released there; a drag begun at the window\'s left edge; a two-finger spread (Chromium touch events), which must bring the eye nearer (the distance falls or the view goes inside); a pinch back with the fingers lifted one at a time. Through all of it no sampled frame is blank (the block\'s largest channel stays over 30), no page error is logged, and the product draws: its own frame count (the hook\'s frames) rises by at least 30 from the first press to the end of the last gesture, and the sampled block changes in at least one frame between the press of the first drag (which turns the view) and 300 ms after its release, so a canvas that kept its last picture fails. Afterwards a click on the Tetrahedron control sets the solid and marks the control pressed.';

export async function run(ctx) {
  const hash = 'e=void&r=0&v=0';
  const { page, log } = await ctx.open({ hash, timeoutMs: 90000 });
  const { hookSettings, hookView, settle, pinch } = ctx.lib;
  await go(page, hash);
  await page.evaluate(() => {
    const canvas = document.getElementById('psv-canvas');
    const gl = canvas.getContext('webgl2');
    const px = new Uint8Array(48 * 48 * 4);
    window.__t06 = { frames: 0, minMax: 255, changes: 0, sum: -1 };
    const look = () => {
      if (!window.__t06) return;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.readPixels((canvas.width >> 1) - 24, (canvas.height >> 1) - 24, 48, 48, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let m = 0;
      let sum = 0;
      for (let i = 0; i < px.length; i += 4) {
        m = Math.max(m, px[i], px[i + 1], px[i + 2]);
        sum = (sum * 31 + px[i] + 3 * px[i + 1] + 7 * px[i + 2]) % 2147483647;
      }
      const t = window.__t06;
      if (t.sum >= 0 && sum !== t.sum) t.changes++;
      t.sum = sum;
      t.frames++;
      t.minMax = Math.min(t.minMax, m);
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  const productFrames = () => page.evaluate(() => window.__psv.frames);
  const changes = () => page.evaluate(() => window.__t06.changes);
  const detail = {};
  // a drag carried out of the window and released there
  await page.mouse.move(640, 360);
  const f0 = await productFrames();
  const c0 = await changes();
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(640 - i * 60, 360 + i * 5);
  await page.mouse.up();
  await page.waitForTimeout(300);
  const turnChanges = (await changes()) - c0;
  // a drag begun at the left edge
  await page.mouse.move(1, 300);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(1 + i * 20, 300);
  await page.mouse.up();
  await settle(page);
  const d0 = (await hookSettings(page)).dist;
  const context = await ctx.context();
  await pinch(context, page, { center: [640, 360], from: 80, to: 260, steps: 10 });
  await page.waitForTimeout(120);
  const s1 = await hookSettings(page);
  detail.spread = { dist0: d0, dist1: s1.dist, inside: s1.inside };
  await pinch(context, page, { center: [640, 360], from: 260, to: 120, steps: 10, liftOneByOne: true });
  await page.waitForTimeout(120);
  await settle(page);
  const drawn = (await productFrames()) - f0;
  if (await page.isHidden('#psv-panel')) await page.click('#psv-b-panel');
  await page.click('#psv-c-solid-tetra');
  await page.waitForTimeout(100);
  const solid = (await hookSettings(page)).solid;
  const pressed = await page.getAttribute('#psv-c-solid-tetra', 'aria-pressed');
  const sample = await page.evaluate(() => { const s = window.__t06; window.__t06 = null; return s; });
  Object.assign(detail, { solid, pressed, productFrames: drawn, turnChanges, sampled: sample.frames, minMax: sample.minMax, view: (await hookView(page)).inside });
  const nearer = s1.dist < d0 - 0.05 || s1.inside === 1;
  const pass = nearer && sample.minMax > 30 && drawn >= 30 && turnChanges >= 1 && solid === 'tetra' && pressed === 'true' && !log.errors.length;
  if (log.errors.length) detail.errors = log.errors.slice(0, 3);
  return { pass, detail };
}
