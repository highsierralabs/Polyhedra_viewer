// input: real mouse, wheel and key events, touch and pinch through Chromium's debugging
// protocol, and a download catcher, for the browser cases. Owner: T00
// (plans/T00-foundation.md, M2). Adapted from Synthwave_Fractal_Viewer_E
// tests/browser/lib/input.mjs (pinch added).
//
// USAGE:  import { drag, dragPath, wheel, touch, pinch, catchDownload } from '../lib/input.mjs';
//   drag(page, { from: [x, y], to: [x, y], button = 'left', steps = 10, modifiers = [], pauseMs = 0 })
//       press at from, move in `steps` moves (pauseMs between moves: a slow drag), release
//       at to. Coordinates are CSS pixels of the page. modifiers: ['Shift'] and the like.
//   dragPath(page, points, { button = 'left', pauseMs = 0 })
//       press at points[0], move through every point, release at the last (a drag that
//       reverses, a slow drag of one-pixel moves).
//   wheel(page, { at: [x, y], deltaY = -100, times = 1, pauseMs = 30 })
//       move to `at`, send `times` wheel events of deltaY (negative is away from the user:
//       zoom in by the usual convention). Engines turn the same call into different pixel
//       amounts (AGENTS.md); the product counts notches. Use whole-pixel points.
//   touch(context, page)   Chromium only (throws elsewhere): resolves
//       { start(points), move(points), end(points = []), gesture(from, to, steps = 8) }
//       where a point is [x, y, id]. gesture moves every finger from `from` to `to` in
//       `steps` moves and lifts them all. A finger left out of a move is not lifted; end
//       with the fingers still down to lift only those.
//   pinch(context, page, { center: [x, y], from = 80, to = 200, steps = 10, liftOneByOne = false })
//       Chromium only: two fingers on a horizontal line through center, `from` pixels
//       apart, moved to `to` pixels apart (larger is a spread: zoom in), then lifted
//       (together, or the second finger first and then the first).
//   catchDownload(page, action, timeoutMs = 20000)
//       runs action() and resolves { name, bytes } of the download it starts.

export async function drag(page, { from, to, button = 'left', steps = 10, modifiers = [], pauseMs = 0 }) {
  for (const k of modifiers) await page.keyboard.down(k);
  await page.mouse.move(from[0], from[1]);
  await page.mouse.down({ button });
  for (let s = 1; s <= steps; s++) {
    await page.mouse.move(from[0] + ((to[0] - from[0]) * s) / steps, from[1] + ((to[1] - from[1]) * s) / steps);
    if (pauseMs) await page.waitForTimeout(pauseMs);
  }
  await page.mouse.up({ button });
  for (const k of [...modifiers].reverse()) await page.keyboard.up(k);
}

export async function dragPath(page, points, { button = 'left', pauseMs = 0 } = {}) {
  await page.mouse.move(points[0][0], points[0][1]);
  await page.mouse.down({ button });
  for (const [x, y] of points.slice(1)) {
    await page.mouse.move(x, y);
    if (pauseMs) await page.waitForTimeout(pauseMs);
  }
  const [x, y] = points[points.length - 1];
  await page.mouse.move(x, y);
  await page.mouse.up({ button });
}

export async function wheel(page, { at, deltaY = -100, times = 1, pauseMs = 30 }) {
  await page.mouse.move(at[0], at[1]);
  for (let i = 0; i < times; i++) {
    await page.mouse.wheel(0, deltaY);
    if (pauseMs) await page.waitForTimeout(pauseMs);
  }
}

export async function touch(context, page) {
  const name = context.browser()?.browserType().name();
  if (name !== 'chromium') throw new Error(`CDP touch needs Chromium, not ${name}`);
  const cdp = await context.newCDPSession(page);
  const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y, id]) => ({ x, y, id })) });
  const api = {
    start: (points) => send('touchStart', points),
    move: (points) => send('touchMove', points),
    end: (points = []) => send('touchEnd', points),
    async gesture(from, to, steps = 8) {
      await api.start(from);
      for (let s = 1; s <= steps; s++) {
        await api.move(from.map(([x, y, id], i) => [x + ((to[i][0] - x) * s) / steps, y + ((to[i][1] - y) * s) / steps, id]));
      }
      await api.end([]);
    },
  };
  return api;
}

export async function pinch(context, page, { center, from = 80, to = 200, steps = 10, liftOneByOne = false }) {
  const t = await touch(context, page);
  const at = (gap) => [[center[0] - gap / 2, center[1], 1], [center[0] + gap / 2, center[1], 2]];
  await t.start(at(from));
  for (let s = 1; s <= steps; s++) await t.move(at(from + ((to - from) * s) / steps));
  if (liftOneByOne) {
    await t.end([at(to)[0]]);
    await t.end([]);
  } else await t.end([]);
}

export async function catchDownload(page, action, timeoutMs = 20000) {
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: timeoutMs }), action()]);
  const stream = await download.createReadStream();
  const parts = [];
  for await (const part of stream) parts.push(part);
  return { name: download.suggestedFilename(), bytes: Buffer.concat(parts) };
}
