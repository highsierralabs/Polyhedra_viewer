// auto-show (R7): the show changes the lamp by itself, use pauses it, and it resumes.
import { go } from './_util.mjs';

export const id = 'auto-show';
export const requirement = 'R7';
export const engines = ['chromium'];
export const timeoutMs = 120000;
export const description = 'The void, spin and speed 0, the auto show on at its shortest period (5 s), opened from the address. With no input the solid or the preset changes within 7 s, and 1.5 s later the picture differs from before in more than 5% of cells (48 columns, margin 8); the setting (void) is untouched. A short drag then pauses it: no solid or preset change for the next 6 s. Left alone it resumes: a change within 20 s of the drag (10 s idle, then a period).';

const look = (s) => `${s.solid}/${s.pattern}`;

export async function run(ctx) {
  const hash = 'e=void&r=0&v=0&a=1&t=5';
  const { page, log } = await ctx.open({ hash, timeoutMs: 90000 });
  const { readCanvas, compareReadings, hookSettings, hookView } = ctx.lib;
  await go(page, hash);
  const s0 = await hookSettings(page);
  const before = await readCanvas(page, { cols: 48 });
  const waitChange = async (from, ms) => {
    try {
      await page.waitForFunction((f) => { const s = window.__psv.settings(); return `${s.solid}/${s.pattern}` !== f; }, from, { timeout: ms, polling: 50 });
      return true;
    } catch { return false; }
  };
  const detail = { start: look(s0) };
  const changed = await waitChange(look(s0), 7000);
  detail.movingAfterCut = (await hookView(page)).moving;
  await page.waitForTimeout(1500);
  const s1 = await hookSettings(page);
  const share = compareReadings(before, await readCanvas(page, { cols: 48 }), { margin: 8 }).share;
  Object.assign(detail, { changed, first: look(s1), share: +share.toFixed(3), scene: s1.scene });
  await page.mouse.move(400, 360);
  await page.mouse.down();
  for (let i = 1; i <= 4; i++) await page.mouse.move(400 + i * 8, 360);
  await page.mouse.up();
  const s2 = await hookSettings(page);
  const pausedChange = await waitChange(look(s2), 6000);
  const resumed = !pausedChange && (await waitChange(look(s2), 14000));
  Object.assign(detail, { pausedChange, resumed, last: look(await hookSettings(page)) });
  const pass = changed && share > 0.05 && s1.scene === 'void' && !pausedChange && resumed && !log.errors.length;
  if (log.errors.length) detail.errors = log.errors.slice(0, 3);
  return { pass, detail };
}
