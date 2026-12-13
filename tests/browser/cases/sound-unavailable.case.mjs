// sound-unavailable (R3): with no microphone, or refused, the page says so and carries on.

export const id = 'sound-unavailable';
export const requirement = 'R3';
export const engines = ['chromium', 'webkit'];
export const timeoutMs = 90000;
export const description = 'Chromium with every permission prompt denied (a fake device behind it), and WebKit, which offers no microphone here. Sound mode is switched on by the product\'s own control (a click). Within 20 s: the microphone status on the page reads denied, unavailable or error, the notice holds text, the sound setting is 0 again and the control is unchecked; the presets still run (at speed 1 two readings 0.7 s apart differ in more than 2% of cells, margin 6, 32 columns); no page error.';

export async function run(ctx) {
  const { openPage, readCanvas, compareReadings, hookSettings } = ctx.lib;
  let context;
  if (ctx.engine === 'chromium') {
    const browser = await ctx.launch(['--use-fake-device-for-media-stream', '--deny-permission-prompts']);
    context = await browser.newContext({ viewport: ctx.viewport, deviceScaleFactor: 1 });
  } else {
    context = await ctx.context();
  }
  const { page, log } = await openPage(context, ctx.url, { hash: 'e=void&r=0&v=1', timeoutMs: 90000 });
  if (await page.isHidden('#psv-panel')) await page.click('#psv-b-panel');
  await page.click('#psv-c-sound');
  let state = null;
  try {
    await page.waitForFunction(() => ['denied', 'unavailable', 'error'].includes(document.getElementById('psv-mic-status')?.dataset.state), null, { timeout: 20000 });
  } catch { /* judged below */ }
  state = await page.evaluate(() => document.getElementById('psv-mic-status')?.dataset.state ?? null);
  const notice = await page.evaluate(() => document.getElementById('psv-notice')?.textContent.trim() ?? '');
  const settings = await hookSettings(page);
  const control = await page.getAttribute('#psv-c-sound', 'aria-checked');
  const a = await readCanvas(page, { cols: 32 });
  await page.waitForTimeout(700);
  const b = await readCanvas(page, { cols: 32 });
  const moved = compareReadings(a, b, { margin: 6 }).share;
  const pass = ['denied', 'unavailable', 'error'].includes(state) && notice.length > 0 && settings.sound === 0 && control === 'false' && moved > 0.02 && !log.errors.length;
  return { pass, detail: { state, notice: notice.slice(0, 80), sound: settings.sound, control, moved: +moved.toFixed(3), errors: log.errors.slice(0, 3) } };
}
