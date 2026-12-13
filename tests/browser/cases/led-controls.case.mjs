// led-controls (R2): brightness, palette and hue change the picture the way their names say.
import { go, lumas } from './_util.mjs';

export const id = 'led-controls';
export const requirement = 'R2';
export const engines = ['chromium'];
export const timeoutMs = 90000;
export const description = 'The dodecahedron in the void, spin and speed 0, preset Solid glow (typed into the address once); every change after that is made through the controls themselves, the panel opened if it is folded: the Brightness and Hue shift sliders (#psv-c-bright, #psv-c-hue) by a fill, which sets the value and sends the input and change events a drag gives, and the Palette list (#psv-c-palette) by choosing an option. After each change the picture is read once the view has settled and three more frames are drawn, plus 200 ms. Brightness 0.4 against 1.6: the mean luma of the canvas (48 columns) rises by at least 1.5 times. Palette Ember against Ice: Ember\'s mean red over blue is at least 1.5 times Ice\'s. Hue shift 0 against 0.5 with the Neon palette: the pictures differ in more than 20% of cells (margin 8) while the mean of the largest channel stays within 35% (luma itself moves with the hue). Reflection depth is checked by mirror-depth.';

const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

export async function run(ctx) {
  const base = 'e=void&r=0&v=0&p=solid';
  const { page, log } = await ctx.open({ hash: base, timeoutMs: 90000 });
  const { readCanvas, compareReadings, meanColour, settle, hookSettings } = ctx.lib;
  await go(page, base);
  if (await page.isHidden('#psv-panel')) await page.click('#psv-b-panel');
  const seen = [];
  const read = async (change) => {
    await change();
    await page.waitForTimeout(200);
    await settle(page);
    const s = await hookSettings(page);
    seen.push(`${s.bright}/${s.palette}/${s.hue}`);
    return readCanvas(page, { cols: 48 });
  };
  const slider = (sel, v) => () => page.locator(sel).fill(String(v));
  const pick = (v) => () => page.selectOption('#psv-c-palette', v);
  const dim = await read(slider('#psv-c-bright', 0.4));
  const bright = await read(slider('#psv-c-bright', 1.6));
  const brightRatio = mean(lumas(bright)) / Math.max(0.01, mean(lumas(dim)));
  await read(slider('#psv-c-bright', 1));
  const ember = meanColour(await read(pick('ember')));
  const ice = meanColour(await read(pick('ice')));
  const rb = (m) => m[0] / Math.max(0.5, m[2]);
  const palRatio = rb(ember) / Math.max(0.01, rb(ice));
  await read(pick('neon'));
  const h0 = await read(slider('#psv-c-hue', 0));
  const h5 = await read(slider('#psv-c-hue', 0.5));
  const hueShare = compareReadings(h0, h5, { margin: 8 }).share;
  const peak = (r) => mean(Array.from({ length: r.thumb.length / 3 }, (_, c) => Math.max(r.thumb[c * 3], r.thumb[c * 3 + 1], r.thumb[c * 3 + 2])));
  const hueLuma = peak(h5) / Math.max(0.01, peak(h0));
  const pass = brightRatio >= 1.5 && palRatio >= 1.5 && hueShare > 0.2 && hueLuma > 0.65 && hueLuma < 1.35 && !log.errors.length;
  return { pass, detail: { brightRatio: +brightRatio.toFixed(2), palRatio: +palRatio.toFixed(2), ember: ember.map(Math.round), ice: ice.map(Math.round), hueShare: +hueShare.toFixed(3), hueLuma: +hueLuma.toFixed(2), settings: seen, errors: log.errors.slice(0, 3) } };
}
