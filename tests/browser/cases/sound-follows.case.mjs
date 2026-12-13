// sound-follows (R3): in sound mode the LEDs follow the microphone.
import { join } from 'node:path';
import { ROOT } from '../../../scripts/lib/cli.mjs';
import { corr, go, lumas, series, writeWav } from './_util.mjs';

export const id = 'sound-follows';
export const requirement = 'R3';
export const engines = ['chromium', 'firefox'];
export const timeoutMs = 120000;
export const description = 'The Spectrum preset in the void, spin and speed 0. Without sound two readings 1 s apart do not change (at most 1% of cells over margin 6). Sound mode is switched on by the product\'s own control (a click). Chromium, with a WAV written at run time (1 s loud, 1 s silent) as its fake microphone: the hook reports the microphone on, and over 4 s sampled every 0.1 s the hook\'s level spans at least 0.5 (max - min) and the canvas\'s mean luma (32 columns) follows it with a correlation of at least 0.6 and a span of at least 4 luma. Firefox, with its fake stream (a steady tone, which the adaptive gain settles): the hook reports the microphone on, the control shows on, and the picture differs from the one without sound in more than 2% of cells (margin 6).';

export async function run(ctx) {
  const { openPage, readCanvas, compareReadings, hookSettings, hook } = ctx.lib;
  let browser;
  if (ctx.engine === 'chromium') {
    const wav = join(ROOT, '.tmp', 'profiles', 'psv-sound-case.wav');
    writeWav(wav);
    browser = await ctx.launch(['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`, '--autoplay-policy=no-user-gesture-required']);
  } else {
    browser = await ctx.launch([], { firefoxUserPrefs: { 'media.navigator.streams.fake': true, 'media.navigator.permission.disabled': true, 'media.autoplay.default': 0 } });
  }
  const context = await browser.newContext({ viewport: ctx.viewport, deviceScaleFactor: 1 });
  const { page, log } = await openPage(context, ctx.url, { hash: 'e=void&p=spectrum&r=0&v=0', timeoutMs: 90000 });
  await go(page, 'e=void&p=spectrum&r=0&v=0');
  const quiet0 = await readCanvas(page, { cols: 32 });
  await page.waitForTimeout(1000);
  const quiet1 = await readCanvas(page, { cols: 32 });
  const held = compareReadings(quiet0, quiet1, { margin: 6 }).share;
  if (await page.isHidden('#psv-panel')) await page.click('#psv-b-panel');
  await page.click('#psv-c-sound');
  await page.waitForFunction(() => window.__psv.audio().state !== 'asking' && window.__psv.audio().state !== 'off', null, { timeout: 20000 }).catch(() => {});
  const state = (await hook(page, 'audio')).state;
  const control = await page.getAttribute('#psv-c-sound', 'aria-checked');
  const detail = { held: +held.toFixed(3), state, control };
  let pass = held <= 0.01 && state === 'on' && control === 'true' && (await hookSettings(page)).sound === 1;
  if (ctx.engine === 'chromium') {
    const levels = [];
    const lum = [];
    for (let i = 0; i < 40; i++) {
      await page.waitForTimeout(100);
      levels.push((await hook(page, 'audio')).level);
      const l = lumas(await readCanvas(page, { cols: 32 }));
      lum.push(l.reduce((s, v) => s + v, 0) / l.length);
    }
    const lv = series(levels);
    const ls = series(lum);
    const c = corr(levels, lum);
    Object.assign(detail, { levelSpan: +(lv.max - lv.min).toFixed(2), lumaSpan: +(ls.max - ls.min).toFixed(1), corr: +c.toFixed(2) });
    if (!(lv.max - lv.min >= 0.5 && ls.max - ls.min >= 4 && c >= 0.6)) pass = false;
  } else {
    await page.waitForTimeout(500);
    const on = await readCanvas(page, { cols: 32 });
    detail.differs = +compareReadings(quiet1, on, { margin: 6 }).share.toFixed(3);
    if (detail.differs <= 0.02) pass = false;
  }
  if (log.errors.length) { pass = false; detail.errors = log.errors.slice(0, 3); }
  await page.click('#psv-c-sound');
  detail.after = (await hook(page, 'audio')).state;
  if (detail.after !== 'off') pass = false;
  return { pass, detail };
}
