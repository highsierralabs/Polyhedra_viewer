// star-jutting-light (R1 of Polyhedra Viewer): inside a star, a ray that passes a crease jutting
// into the room between two walls picks up that crease's light (review round 1, finding 1).
import { go } from './_util.mjs';

export const id = 'star-jutting-light';
export const requirement = 'R1';
export const engines = ['chromium'];
export const timeoutMs = 90000;
export const description = 'Inside the great icosahedron in the void at 1280x720, spin and speed 0, at trace scale 1. Two pixels where the reviewer\'s replay of the trace found a reflected ray passing within the strip half-width of a crease that juts into the room, and not ending near it: (1272, 334) and (674, 50) from the lower left. The sum of the 3x3 block round each is read from the drawing buffer. Before the repairs it read 4610 and 5012 (no light from those creases); after the first repair 5151 and 5339; after the second 5155 and 5655. The case asks for at least 4880 and 5500: the midpoints between the build that missed each crease and the one that lit it. A probe of a fixed picture: any change to the look moves these numbers, and the case then has to be measured again.';

export async function run(ctx) {
  const hash = 's=gi&i=1&e=void&r=0&v=0';
  const { page, log } = await ctx.open({ hash, timeoutMs: 90000 });
  await go(page, hash);
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => {
    const c = document.querySelector('canvas');
    const g = c.getContext('webgl2');
    const px = new Uint8Array(9 * 4);
    const sum = (x, y) => { g.readPixels(x - 1, y - 1, 3, 3, g.RGBA, g.UNSIGNED_BYTE, px); let s = 0; for (let k = 0; k < px.length; k += 4) s += px[k] + px[k + 1] + px[k + 2]; return s; };
    done({ w: c.width, h: c.height, scale: window.__psv.info().scale, a: sum(1272, 334), b: sum(674, 50) });
  })));
  const pass = r.w === 1280 && r.h === 720 && r.scale === 1 && r.a >= 4880 && r.b >= 5500 && !log.errors.length;
  return { pass, detail: { ...r, errors: log.errors.slice(0, 3) } };
}
