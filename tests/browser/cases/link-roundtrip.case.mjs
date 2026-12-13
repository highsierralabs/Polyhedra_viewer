// link-roundtrip (R9): the address holds the look, opening it restores it, the button copies it.
import { SCHEMA } from '../../../src/contracts.js';
import { go } from './_util.mjs';

export const id = 'link-roundtrip';
export const requirement = 'R9';
export const engines = ['chromium'];
export const timeoutMs = 120000;
export const description = 'Opened in the void with spin and speed 0, the look is changed through the controls and the picture (Cube, Discrete dots, palette Ember, a drag, two wheel notches). Within 1 s the page address holds s=cube, l=dots, c=ember and the new yaw and distance. A second page opened on that address has every setting the address holds equal to the first page\'s (numbers within 0.001) and, settled, the same picture (at most 2% of cells over margin 8, 48 columns). The Copy link button puts that address on the clipboard (Chromium, clipboard permission granted). Then the angle the auto-rotation reached: the address e=void&v=0&o=1 typed in (the dodecahedron, auto-rotate switched on at its default speed), the lamp left to turn for 2 s, Auto-rotate switched off with its own switch (a click on #psv-c-turn), 0.8 s for the address to be written; a third page opened on that address must show the same view: the angle between the two pages\' gaze directions (the hook\'s view) at most 0.01 rad, and the settled pictures differing in at most 2% of cells (margin 8, 48 columns), with the switch off on the first page.';

export async function run(ctx) {
  const context = await ctx.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  const { openPage, readCanvas, compareReadings, hookSettings, settle } = ctx.lib;
  const { page, log } = await openPage(context, ctx.url, { hash: 'e=void&r=0&v=0', timeoutMs: 90000 });
  await go(page, 'e=void&r=0&v=0');
  if (await page.isHidden('#psv-panel')) await page.click('#psv-b-panel');
  await page.click('#psv-c-solid-cube');
  await page.click('#psv-c-style-dots');
  await page.selectOption('#psv-c-palette', 'ember');
  await page.mouse.move(500, 360);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) await page.mouse.move(500 - i * 10, 360 - i * 4);
  await page.waitForTimeout(150);
  await page.mouse.up();
  await ctx.lib.wheel(page, { at: [500, 360], deltaY: 100, times: 2, pauseMs: 60 });
  await page.waitForTimeout(1000);
  await settle(page);
  const url = page.url();
  const hash = new URL(url).hash;
  const a = await hookSettings(page);
  const holds = ['s=cube', 'l=dots', 'c=ember'].every((p) => hash.includes(p)) && /[#&]y=/.test(hash) && /[#&]z=/.test(hash);
  const first = await readCanvas(page, { cols: 48 });
  await page.click('#psv-a-link');
  await page.waitForTimeout(300);
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch((e) => `unreadable: ${e.message}`);
  const second = await openPage(context, url, { timeoutMs: 90000 });
  await settle(second.page);
  await second.page.waitForTimeout(200);
  const b = await hookSettings(second.page);
  const diffs = Object.keys(SCHEMA).filter((k) => SCHEMA[k].link).filter((k) => (typeof a[k] === 'number' ? Math.abs(a[k] - b[k]) > 0.001 : a[k] !== b[k]));
  const share = compareReadings(first, await readCanvas(second.page, { cols: 48 }), { margin: 8 }).share;
  await second.page.close();
  // The angle the auto-rotation reached: switch it on, turn for 2 s, stop it with its own
  // switch, reopen.
  await go(page, 'e=void&v=0&o=1');
  await page.waitForTimeout(2000);
  if (await page.isHidden('#psv-panel')) await page.click('#psv-b-panel');
  await page.click('#psv-c-turn');
  await page.waitForTimeout(800); // the address is written 250 ms after the last change
  await settle(page);
  const spinUrl = page.url();
  const spinSet = (await hookSettings(page)).turn;
  const va = await ctx.lib.hookView(page);
  const ra = await readCanvas(page, { cols: 48 });
  const third = await openPage(context, spinUrl, { timeoutMs: 90000 });
  await settle(third.page);
  await third.page.waitForTimeout(200);
  const vb = await ctx.lib.hookView(third.page);
  const rb = await readCanvas(third.page, { cols: 48 });
  const gaze = Math.acos(Math.min(1, va.back.reduce((s, v, i) => s + v * vb.back[i], 0)));
  const spinShare = compareReadings(ra, rb, { margin: 8 }).share;
  const spinOk = spinSet === 0 && gaze <= 0.01 && spinShare <= 0.02;
  const errors = [...log.errors, ...second.log.errors, ...third.log.errors];
  const pass = holds && !diffs.length && share <= 0.02 && clip === url && spinOk && !errors.length;
  return { pass, detail: { hash, holds, diffs, share: +share.toFixed(3), clipboard: clip === url ? 'the address' : String(clip).slice(0, 80), spin: { hash: new URL(spinUrl).hash, spin: spinSet, gaze: +gaze.toFixed(4), share: +spinShare.toFixed(3) }, errors: errors.slice(0, 3) } };
}
