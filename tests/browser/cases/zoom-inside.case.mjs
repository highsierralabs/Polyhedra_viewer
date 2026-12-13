// zoom-inside (R5): the wheel takes the view inside the lamp, the gaze turns there, and out again.
import { go, lumas } from './_util.mjs';

export const id = 'zoom-inside';
export const requirement = 'R5';
export const engines = ['chromium'];
export const timeoutMs = 120000;
export const description = 'The cube in the void, spin and speed 0. Outside, the lit share of the canvas (cells of 48 columns with luma over 6) is under 0.6 and the hook says outside. Wheel notches toward the lamp (one at a time, at most 25) until the setting says inside: then the hook\'s view is inside and the lit share is at least 0.9 (the mirror room fills the view). A 100 px drag turns the gaze (the view\'s back vector moves by more than 0.1 rad, the picture differs in more than 10% of cells, margin 8) and the view stays inside. Wheel notches away (at most 3) bring the setting and the hook\'s view outside, and the lit share under 0.6 again.';

const litShare = (r) => { const l = lumas(r); return l.filter((v) => v > 6).length / l.length; };

export async function run(ctx) {
  return inAndOut(ctx, 'cube');
}

/** The case for one solid (star-inside runs it on a star). */
export async function inAndOut(ctx, solid) {
  const hash = `s=${solid}&e=void&r=0&v=0`;
  const { page, log } = await ctx.open({ hash, timeoutMs: 90000 });
  const { readCanvas, compareReadings, hookSettings, hookView, settle, wheel } = ctx.lib;
  await go(page, hash);
  const detail = {};
  const out0 = await readCanvas(page, { cols: 48 });
  detail.outside = { lit: +litShare(out0).toFixed(3), inside: (await hookView(page)).inside };
  let notches = 0;
  while ((await hookSettings(page)).inside !== 1 && notches < 25) {
    await wheel(page, { at: [640, 360], deltaY: -100, pauseMs: 60 });
    notches++;
  }
  await page.waitForFunction(() => window.__psv.view().inside, null, { timeout: 5000 }).catch(() => {});
  await settle(page);
  const in0 = await readCanvas(page, { cols: 48 });
  const v0 = await hookView(page);
  detail.inside = { notches, lit: +litShare(in0).toFixed(3), view: v0.inside, setting: (await hookSettings(page)).inside };
  await page.mouse.move(640, 360);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(640 + i * 10, 360);
  await page.waitForTimeout(150);
  await page.mouse.up();
  await settle(page);
  const v1 = await hookView(page);
  const in1 = await readCanvas(page, { cols: 48 });
  const turn = Math.acos(Math.min(1, v0.back.reduce((s, x, i) => s + x * v1.back[i], 0)));
  detail.look = { turn: +turn.toFixed(3), share: +compareReadings(in0, in1, { margin: 8 }).share.toFixed(3), inside: v1.inside, lit: +litShare(in1).toFixed(3) };
  let back = 0;
  while ((await hookSettings(page)).inside !== 0 && back < 3) {
    await wheel(page, { at: [640, 360], deltaY: 100, pauseMs: 60 });
    back++;
  }
  await page.waitForFunction(() => !window.__psv.view().inside, null, { timeout: 5000 }).catch(() => {});
  await settle(page);
  const out1 = await readCanvas(page, { cols: 48 });
  detail.out = { notches: back, lit: +litShare(out1).toFixed(3), view: (await hookView(page)).inside, setting: (await hookSettings(page)).inside };
  const pass = detail.outside.lit < 0.6 && !detail.outside.inside
    && detail.inside.setting === 1 && detail.inside.view && detail.inside.lit >= 0.9
    && turn > 0.1 && detail.look.share > 0.1 && v1.inside && detail.look.lit >= 0.9
    && detail.out.setting === 0 && !detail.out.view && detail.out.lit < 0.6 && !log.errors.length;
  if (log.errors.length) detail.errors = log.errors.slice(0, 3);
  return { pass, detail };
}
