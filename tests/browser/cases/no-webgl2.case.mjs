// no-webgl2 (R10): where the browser has no WebGL2 the page says so.

export const id = 'no-webgl2';
export const requirement = 'R10';
export const engines = ['chromium', 'firefox'];
export const timeoutMs = 60000;
export const description = 'Chromium started with its 3D APIs disabled, Firefox with WebGL disabled by preference. The fallback message has a box on the page and names WebGL2, the controls\' root is hidden, the hook says webgl2 false and ready, its frames keep counting over 0.3 s, and no page error is logged.';

export async function run(ctx) {
  const browser = ctx.engine === 'chromium'
    ? await ctx.launch(['--disable-3d-apis'])
    : await ctx.launch([], { firefoxUserPrefs: { 'webgl.disabled': true } });
  const context = await browser.newContext({ viewport: ctx.viewport, deviceScaleFactor: 1 });
  const { page, log } = await ctx.lib.openPage(context, ctx.url, { settle: false });
  const f0 = await page.evaluate(() => window.__psv.frames);
  await page.waitForTimeout(300);
  const state = await page.evaluate(() => {
    const fb = document.getElementById('psv-fallback');
    const r = fb.getBoundingClientRect();
    return { boxed: !fb.hidden && r.width > 0 && r.height > 0, text: fb.textContent, uiHidden: document.getElementById('psv-ui').hidden, webgl2: window.__psv.webgl2, ready: window.__psv.ready, frames: window.__psv.frames };
  });
  const pass = state.boxed && /WebGL2/.test(state.text) && state.uiHidden && state.webgl2 === false && state.ready && state.frames > f0 && !log.errors.length;
  return { pass, detail: { boxed: state.boxed, uiHidden: state.uiHidden, webgl2: state.webgl2, frames: state.frames - f0, errors: log.errors.slice(0, 3) } };
}
