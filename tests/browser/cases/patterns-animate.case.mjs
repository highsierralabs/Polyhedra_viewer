// patterns-animate (R2): every preset is its own picture, moves at speed 1 and holds at 0.
import { PATTERNS } from '../../../src/contracts.js';
import { go } from './_util.mjs';

export const id = 'patterns-animate';
export const requirement = 'R2';
export const engines = ['chromium'];
export const timeoutMs = 120000;
export const description = 'The dodecahedron in the void, spin 0. For each of the nine presets at speed 0 the canvas (48 columns) is read twice 0.6 s apart and must not change (at most 1% of cells over margin 6); then at speed 1 a reading must differ from one 1 s later, or (a slow breath near its turn) from one 2 s later, in more than 2% of cells (margin 6). The nine speed-0 pictures differ pairwise in more than 2% of cells (margin 6).';

export async function run(ctx) {
  const { page, log } = await ctx.open({ hash: 'e=void&r=0&v=0', timeoutMs: 90000 });
  const { readCanvas, compareReadings } = ctx.lib;
  const detail = {};
  const still = [];
  let pass = true;
  for (const p of PATTERNS) {
    await go(page, `e=void&r=0&v=0&p=${p.id}`);
    const a = await readCanvas(page, { cols: 48 });
    await page.waitForTimeout(600);
    const b = await readCanvas(page, { cols: 48 });
    const held = compareReadings(a, b, { margin: 6 }).share;
    await go(page, `e=void&r=0&v=1&p=${p.id}`);
    const c = await readCanvas(page, { cols: 48 });
    await page.waitForTimeout(1000);
    const d = await readCanvas(page, { cols: 48 });
    let moved = compareReadings(c, d, { margin: 6 }).share;
    if (moved <= 0.02) {
      await page.waitForTimeout(1000);
      moved = Math.max(moved, compareReadings(c, await readCanvas(page, { cols: 48 }), { margin: 6 }).share);
    }
    detail[p.id] = [+held.toFixed(3), +moved.toFixed(3)];
    if (held > 0.01 || moved <= 0.02) pass = false;
    still.push(a);
  }
  let minShare = 1;
  for (let i = 0; i < still.length; i++) for (let j = i + 1; j < still.length; j++) minShare = Math.min(minShare, compareReadings(still[i], still[j], { margin: 6 }).share);
  detail.minPairShare = +minShare.toFixed(3);
  if (minShare <= 0.02) pass = false;
  if (log.errors.length) { pass = false; detail.errors = log.errors.slice(0, 3); }
  return { pass, detail };
}
