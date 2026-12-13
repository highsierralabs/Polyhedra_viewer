// drag-turns (R5): a user's drags turn the lamp, and a drag back brings the same picture back.
import { go } from './_util.mjs';

export const id = 'drag-turns';
export const requirement = 'R5';
export const engines = ['chromium'];
export const timeoutMs = 120000;
export const description = 'The cube in the void, spin and speed 0, 1280 x 720. By mouse: a short drag (60 px right in 6 moves), a slow drag (40 one-pixel moves 16 ms apart) and a reversal in one press (120 px left, then 80 px right); each drag holds still 150 ms before the release (no momentum). By one finger (Chromium touch events): 60 px right and back. After each drag right the yaw has fallen (outside, a drag right turns the lamp with it) and the picture differs from the start in more than 5% of cells (48 columns, margin 8); after each return the yaw is back within 0.01 rad and the picture matches the start (at most 2% of cells over margin 8).';

async function hold(page, points, pauseMs = 0) {
  await page.mouse.move(points[0][0], points[0][1]);
  await page.mouse.down();
  for (const [x, y] of points.slice(1)) {
    await page.mouse.move(x, y);
    if (pauseMs) await page.waitForTimeout(pauseMs);
  }
  await page.waitForTimeout(150);
  await page.mouse.up();
}
const line = (x0, x1, y, n) => Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, y]);

export async function run(ctx) {
  const hash = 's=cube&e=void&r=0&v=0';
  const { page, log } = await ctx.open({ hash, timeoutMs: 90000 });
  const { readCanvas, compareReadings, hookSettings, settle, touch } = ctx.lib;
  await go(page, hash);
  const start = await readCanvas(page, { cols: 48 });
  const yaw0 = (await hookSettings(page)).yaw;
  const steps = [];
  let pass = true;
  const check = async (name, expect) => {
    await settle(page);
    await page.waitForTimeout(60);
    const yaw = (await hookSettings(page)).yaw;
    const share = compareReadings(start, await readCanvas(page, { cols: 48 }), { margin: 8 }).share;
    const ok = expect === 'turned' ? yaw < yaw0 - 0.05 && share > 0.05 : Math.abs(yaw - yaw0) <= 0.01 && share <= 0.02;
    steps.push({ name, dyaw: +(yaw - yaw0).toFixed(4), share: +share.toFixed(3), ok });
    if (!ok) pass = false;
  };
  const y = 360;
  await hold(page, line(640, 700, y, 6));
  await check('short right', 'turned');
  await hold(page, line(700, 640, y, 6));
  await check('short back', 'back');
  await hold(page, line(640, 680, y, 40), 16);
  await check('slow right', 'turned');
  await hold(page, [...line(680, 560, y, 12), ...line(560, 640, y, 8).slice(1)]);
  await check('reversal', 'back');
  const t = await touch(await ctx.context(), page);
  const finger = async (x0, x1) => {
    await t.start([[x0, y, 1]]);
    for (let i = 1; i <= 6; i++) { await t.move([[x0 + ((x1 - x0) * i) / 6, y, 1]]); await page.waitForTimeout(16); }
    await page.waitForTimeout(150);
    await t.end([]);
  };
  await finger(640, 700);
  await check('finger right', 'turned');
  await finger(700, 640);
  await check('finger back', 'back');
  if (log.errors.length) pass = false;
  return { pass, detail: { steps, errors: log.errors.slice(0, 3) } };
}
