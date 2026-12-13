// link-garbage (R9): a malformed address gives the defaults and no error.
import { DEFAULTS, SCHEMA } from '../../../src/contracts.js';

export const id = 'link-garbage';
export const requirement = 'R9';
export const engines = ['chromium', 'firefox'];
export const timeoutMs = 120000;
export const description = 'The page opened on a malformed address (a broken percent escape, a word for a number, an infinite number, an unknown key, an empty key, a setting that is not in its list, a switch of 7, a lone ampersand and a second hash): every setting the address holds is its default, no page error is logged, frames keep coming, and the canvas is not blank (its largest channel over 30).';

export async function run(ctx) {
  const { page, log } = await ctx.open({ hash: 's=%ZZ&x=abc&z=1e999&q=1&=3&&e=void2&i=7&b=NaN#u=0', timeoutMs: 110000 });
  const { hookSettings, readCanvas } = ctx.lib;
  const s = await hookSettings(page);
  const wrong = Object.keys(SCHEMA).filter((k) => SCHEMA[k].link && s[k] !== DEFAULTS[k]);
  const f0 = await page.evaluate(() => window.__psv.frames);
  await page.waitForTimeout(300);
  const f1 = await page.evaluate(() => window.__psv.frames);
  const r = await readCanvas(page, { cols: 16 });
  const pass = !wrong.length && f1 > f0 && r.max > 30 && !log.errors.length;
  return { pass, detail: { wrong, frames: f1 - f0, max: r.max, errors: log.errors.slice(0, 3) } };
}
