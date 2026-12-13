// hide-controls (R6): hidden, nothing but the picture is left; the controls come back four ways.

export const id = 'hide-controls';
export const requirement = 'R6';
export const engines = ['chromium', 'webkit'];
export const timeoutMs = 90000;
export const description = 'Hidden means: the setting ui is 0, every point of a 7 x 5 grid over the window finds the canvas (elementFromPoint), no element inside the controls\' root but the fading notice has a box, and after 2.3 s without pointer movement the cursor class is on the page\'s root element. Shown means the button bar has a box again. Steps: the Hide button hides; the notice it shows (which must have text) is gone once its own time has passed: src/ui/index.js shows a notice for min(7000, 2600 + 40 x its length in characters) ms and clears its text 700 ms later (6.5 s for the hiding notice), so 1 s after that, counted from the click, the notice must have no text, or an opacity under 0.05, or be hidden by visibility or display (checked once, after the first hide); the H key shows; the H key hides; Escape shows; Hide then a double click on the picture shows; in Chromium also Hide then a double tap (touch events) shows (WebKit has no touch driver here, so that step runs in Chromium only).';

async function hiddenState(page) {
  return page.evaluate(() => {
    const w = innerWidth;
    const h = innerHeight;
    const stray = [];
    for (let i = 0; i < 7; i++) {
      for (let j = 0; j < 5; j++) {
        const el = document.elementFromPoint(((i + 0.5) * w) / 7, ((j + 0.5) * h) / 5);
        if (!el || el.id !== 'psv-canvas') stray.push(el ? el.id || el.tagName : 'none');
      }
    }
    const boxed = [...document.querySelectorAll('#psv-ui *')].filter((e) => {
      if (e.id === 'psv-notice' || e.closest('#psv-notice') || e.tagName === 'STYLE') return false;
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }).map((e) => e.id || e.tagName);
    return { ui: window.__psv.settings().ui, stray: stray.slice(0, 5), boxed: boxed.slice(0, 5) };
  });
}
const barShown = (page) => page.evaluate(() => { const r = document.getElementById('psv-bar').getBoundingClientRect(); return r.width > 0 && r.height > 0 && window.__psv.settings().ui === 1; });

export async function run(ctx) {
  const { page, log } = await ctx.open({ hash: 'e=void&r=0&v=0', timeoutMs: 90000 });
  const vp = ctx.viewport;
  const cx = Math.round(vp.width / 2);
  const cy = Math.round(vp.height / 2);
  const steps = [];
  let pass = true;
  const expectHidden = async (name, cursor = false) => {
    await page.waitForTimeout(150);
    const s = await hiddenState(page);
    let ok = s.ui === 0 && !s.stray.length && !s.boxed.length;
    if (cursor) {
      await page.waitForTimeout(2300);
      s.cursor = await page.evaluate(() => document.documentElement.classList.contains('psv-nocursor'));
      ok = ok && s.cursor;
    }
    steps.push({ name, ok, ...s });
    if (!ok) pass = false;
  };
  const expectShown = async (name) => {
    await page.waitForTimeout(150);
    const ok = await barShown(page);
    steps.push({ name, ok });
    if (!ok) pass = false;
  };
  await page.click('#psv-b-hide');
  const hiddenAt = Date.now();
  const said = await page.evaluate(() => document.getElementById('psv-notice').textContent);
  await expectHidden('button hides', true);
  // the notice fades: src/ui/index.js shows it for min(7000, 2600 + 40 x its length) ms and
  // clears its text 700 ms later; wait that plus 1 s and require it gone
  const fadeMs = Math.min(7000, 2600 + 40 * said.trim().length) + 700;
  await page.waitForTimeout(Math.max(0, fadeMs + 1000 - (Date.now() - hiddenAt)));
  const left = await page.evaluate(() => {
    const n = document.getElementById('psv-notice');
    const cs = getComputedStyle(n);
    return { text: n.textContent.trim(), opacity: Number(cs.opacity), visibility: cs.visibility, display: cs.display };
  });
  const gone = left.text === '' || left.opacity < 0.05 || left.visibility === 'hidden' || left.display === 'none';
  steps.push({ name: 'the notice fades', ok: gone && said.trim().length > 0, said: said.trim().length, fadeMs, ...left });
  if (!gone || !said.trim().length) pass = false;
  await page.keyboard.press('h');
  await expectShown('H shows');
  await page.keyboard.press('h');
  await expectHidden('H hides');
  await page.keyboard.press('Escape');
  await expectShown('Escape shows');
  await page.click('#psv-b-hide');
  await expectHidden('button hides again');
  await page.mouse.dblclick(cx, cy);
  await expectShown('double click shows');
  if (ctx.engine === 'chromium') {
    await page.click('#psv-b-hide');
    await expectHidden('button hides a third time');
    const t = await ctx.lib.touch(await ctx.context(), page);
    for (let k = 0; k < 2; k++) {
      await t.start([[cx, cy, 1]]);
      await page.waitForTimeout(40);
      await t.end([]);
      await page.waitForTimeout(80);
    }
    await expectShown('double tap shows');
  }
  if (log.errors.length) pass = false;
  return { pass, detail: { steps: steps.map((s) => (s.ok ? s.name : s)), errors: log.errors.slice(0, 3) } };
}
