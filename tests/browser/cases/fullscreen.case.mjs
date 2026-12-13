// fullscreen (R6): the button and the key enter and leave full screen.

export const id = 'fullscreen';
export const requirement = 'R6';
export const engines = ['chromium'];
export const timeoutMs = 60000;
export const description = 'The Full screen button, then the button again, then the F key twice: after each, document.fullscreenElement is the page\'s root element or null as expected, and the button\'s aria-pressed agrees within 1 s (the change event can arrive a frame late). Headless Chromium does not resize the window, so the size is not read.';

export async function run(ctx) {
  const { page, log } = await ctx.open({ hash: 'e=void&r=0&v=0', timeoutMs: 90000 });
  const steps = [];
  let pass = true;
  const expect = async (name, on) => {
    let ok = true;
    try {
      await page.waitForFunction((want) => (document.fullscreenElement === document.documentElement) === want
        && document.getElementById('psv-b-full').getAttribute('aria-pressed') === String(want), on, { timeout: 1000 });
    } catch { ok = false; }
    const state = await page.evaluate(() => ({ element: document.fullscreenElement ? document.fullscreenElement.tagName : null, pressed: document.getElementById('psv-b-full').getAttribute('aria-pressed') }));
    steps.push({ name, ok, ...state });
    if (!ok) pass = false;
  };
  await page.click('#psv-b-full');
  await expect('button enters', true);
  await page.click('#psv-b-full');
  await expect('button leaves', false);
  await page.focus('#psv-canvas');
  await page.keyboard.press('f');
  await expect('F enters', true);
  await page.keyboard.press('f');
  await expect('F leaves', false);
  if (log.errors.length) pass = false;
  return { pass, detail: { steps, errors: log.errors.slice(0, 3) } };
}
