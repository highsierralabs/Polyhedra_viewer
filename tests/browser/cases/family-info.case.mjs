// family-info (R2): the (?) beside each family's name in the Solid list opens that family's card.
import { FAMILIES, SOLIDS } from '../../../src/contracts.js';
import { ABOUT } from '../../../src/ui/about.js';

export const id = 'family-info';
export const requirement = 'R2';
export const engines = ['chromium', 'firefox', 'webkit'];
export const timeoutMs = 90000;
export const description = 'The panel opened if it is folded. For each family of the Solid list its (?) button (#psv-i-<family>) is clicked: the card #psv-info then has a box that lies inside the window, its title is that family\'s title from the card text module, it names every solid of the family, focus is on its Close button, that (?) alone says aria-expanded true, and the help card is hidden. Then: a second click on the same (?) closes the card; Escape closes it and focus goes back to the (?); opening the help card closes the family card and opening a family card closes the help card (that (?) pressed from the page, since at 640 px the help card covers the panel); hiding the controls with H hides the card and showing them with H again leaves it closed. No console error.';

const state = (page) => page.evaluate(() => {
  const info = document.getElementById('psv-info');
  const r = info.getBoundingClientRect();
  const help = document.getElementById('psv-help').getBoundingClientRect();
  return {
    shown: r.width > 0 && r.height > 0,
    inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5,
    title: document.getElementById('psv-info-title').textContent,
    text: info.textContent,
    focus: document.activeElement ? document.activeElement.id : '',
    expanded: [...document.querySelectorAll('#psv-ui .psv-qm')].filter((b) => b.getAttribute('aria-expanded') === 'true').map((b) => b.id),
    help: help.width > 0 && help.height > 0,
  };
});

export async function run(ctx) {
  const { page, log } = await ctx.open({ hash: 'e=void&r=0&v=0', timeoutMs: 90000 });
  const steps = [];
  // A click that fails names itself instead of ending the case with a bare timeout.
  const click = async (sel) => { try { await page.click(sel, { timeout: 5000 }); } catch (e) { steps.push({ name: 'click ' + sel, ok: false, why: String(e.message).split(String.fromCharCode(10)).slice(0, 8).join(' / ') }); } };
  if (await page.isHidden('#psv-panel')) await click('#psv-b-panel');
  const check = (name, ok, s) => steps.push({ name, ok: Boolean(ok), ...(ok ? {} : { s }) });
  for (const f of FAMILIES) {
    await click(`#psv-i-${f.id}`);
    await page.waitForTimeout(100);
    const s = await state(page);
    const names = SOLIDS.filter((x) => x.family === f.id).map((x) => x.name);
    check(`open ${f.id}`, s.shown && s.inside && s.title === ABOUT[f.id].title && names.every((n) => s.text.includes(n))
      && s.focus === 'psv-info-close' && s.expanded.length === 1 && s.expanded[0] === `psv-i-${f.id}` && !s.help, { ...s, text: s.text.slice(0, 80) });
  }
  const last = FAMILIES[FAMILIES.length - 1].id;
  await click(`#psv-i-${last}`);
  await page.waitForTimeout(100);
  let s = await state(page);
  check('second click closes', !s.shown && !s.expanded.length, s);

  await click(`#psv-i-${FAMILIES[0].id}`);
  await page.waitForTimeout(100);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  s = await state(page);
  check('Escape closes, focus back on the (?)', !s.shown && s.focus === `psv-i-${FAMILIES[0].id}`, s);

  await click(`#psv-i-${FAMILIES[0].id}`);
  await click('#psv-b-help');
  await page.waitForTimeout(100);
  s = await state(page);
  check('help closes the card', !s.shown && s.help, s);
  // The help card sits in the middle and, at 640 px of width, over the panel: a pointer
  // cannot reach the (?) under it, so this step presses it from the page.
  await page.$eval(`#psv-i-${FAMILIES[0].id}`, (b) => b.click());
  await page.waitForTimeout(100);
  s = await state(page);
  check('the card closes help', s.shown && !s.help, s);

  await page.keyboard.press('h');
  await page.waitForTimeout(150);
  s = await state(page);
  check('H hides the card', !s.shown, s);
  await page.keyboard.press('h');
  await page.waitForTimeout(150);
  s = await state(page);
  check('H shows the controls, the card stays closed', !s.shown && !s.expanded.length, s);

  const pass = steps.every((x) => x.ok) && !log.errors.length;
  return { pass, detail: { steps: steps.filter((x) => !x.ok).length ? steps : steps.map((x) => x.name), errors: log.errors.slice(0, 3) } };
}
