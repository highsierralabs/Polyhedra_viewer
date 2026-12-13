// shot: a screenshot of any page built from this build. Owner: T00
// (plans/T00-foundation.md, M2). Modelled on the design prototype's driver
// (.tmp/proto/shot.mjs) and built on scripts/lib/browser.mjs and tests/browser/lib/.
//
// PURPOSE: Opens the page from disk in one engine, waits for the test hook
//          (window.__psv.ready and two frames, then the view at rest and a few frames
//          more, unless --no-settle), optionally waits longer, saves a screenshot of the
//          viewport, and prints one JSON line: the engine, the size, the address, the
//          hook's info() (its renderer string is the page's own) and settings(), and every
//          console error,
//          console warning and page error. Nothing is installed; the throwaway profile is
//          under .tmp/profiles/.
// USAGE:   node scripts/shot.mjs --file <html> --out <png> [--size 1280x720] [--engine chromium]
//                                [--query "..."] [--hash "s=cube&i=1"] [--dpr 1] [--wait <ms>]
//                                [--no-settle] [--timeout <s>]
//            --file     the page (a dev entry's build or the product)
//            --out      the PNG to write; "-" writes none (only the JSON line)
//            --size     the viewport in CSS pixels; default 1280x720 (a phone: 412x915)
//            --engine   chromium (on the GPU) | firefox | webkit; default chromium
//            --query    appended after "?"; --hash appended after "#" (the settings live
//                       in the hash: src/core/link.js)
//            --dpr      deviceScaleFactor; default 1
//            --wait     milliseconds to wait after the page is ready; default 0
//            --no-settle  do not wait for the view to stop moving
//            --timeout  hard timeout in seconds; default 90
// OUTPUT:  one JSON line, then "shot: <png>" when a file was written.
// EXIT:    0 written and no console or page error; 1 the page logged an error (the
//          screenshot is still written); 2 bad usage or a missing file; 3 the hard timeout;
//          4 the page never became ready.

import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HOOK } from '../src/contracts.js';
import { closeBrowser, launchEngine, ENGINES } from './lib/browser.mjs';
import { isMain, parseArgs, rel, watchdog } from './lib/cli.mjs';
import { settle } from '../tests/browser/lib/page.mjs';

async function main() {
  const args = parseArgs(process.argv.slice(2), { flags: ['no-settle'] });
  const known = ['_', 'file', 'out', 'size', 'engine', 'query', 'hash', 'dpr', 'wait', 'no-settle', 'timeout'];
  const unknown = Object.keys(args).filter((k) => !known.includes(k));
  const engine = args.engine ?? 'chromium';
  const size = /^(\d+)x(\d+)$/.exec(args.size ?? '1280x720');
  if (unknown.length || args._.length || !args.file || !args.out || args.file === true || args.out === true || !ENGINES.includes(engine) || !size) {
    console.error(`shot: bad usage${unknown.length ? ` (unknown option --${unknown[0]})` : ''}. See the header of scripts/shot.mjs.`);
    return 2;
  }
  const file = resolve(args.file);
  if (!existsSync(file)) {
    console.error(`shot: ${rel(file)} does not exist`);
    return 2;
  }
  const timeout = Number(args.timeout ?? 90);
  let browser = null;
  watchdog(timeout, 'shot', 3, () => { browser?.close().catch(() => {}); });
  const viewport = { width: Number(size[1]), height: Number(size[2]) };
  const q = args.query ? `?${String(args.query).replace(/^\?/, '')}` : '';
  const h = args.hash ? `#${String(args.hash).replace(/^#/, '')}` : '';
  const url = pathToFileURL(file).href + q + h;
  browser = await launchEngine(engine);
  const errors = [];
  const warnings = [];
  let code = 0;
  try {
    const context = await browser.newContext({ viewport, deviceScaleFactor: Number(args.dpr ?? 1) });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`page: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console: ${m.text()}`);
      else if (m.type() === 'warning') warnings.push(`console: ${m.text()}`);
    });
    await page.goto(url);
    try {
      await page.waitForFunction((hook) => window[hook] && window[hook].ready && window[hook].frames > 1, HOOK, { timeout: 30000 });
      if (!args['no-settle']) await settle(page, { frames: 3, timeoutMs: 30000 });
    } catch (e) {
      console.log(JSON.stringify({ engine, size: args.size ?? '1280x720', url: q + h, error: `the page never became ready: ${String(e.message).split('\n')[0]}`, errors, warnings }));
      return 4;
    }
    if (args.wait) await page.waitForTimeout(Number(args.wait));
    const state = await page.evaluate((hook) => ({ info: window[hook].info(), settings: window[hook].settings(), frames: window[hook].frames, webgl2: window[hook].webgl2 }), HOOK);
    if (args.out !== '-') {
      mkdirSync(dirname(resolve(args.out)), { recursive: true });
      await page.screenshot({ path: resolve(args.out) });
    }
    console.log(JSON.stringify({ engine, size: `${viewport.width}x${viewport.height}`, url: q + h, ...state, errors, warnings }));
    if (args.out !== '-') console.log(`shot: ${rel(resolve(args.out))}`);
    if (errors.length) code = 1;
  } finally {
    await closeBrowser(browser);
  }
  return code;
}

if (isMain(import.meta.url)) process.exit(await main());
