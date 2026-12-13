// browser: launches the browsers Playwright has already cached. Owner: T00
// (plans/T00-foundation.md, M2). Adapted from Synthwave_Fractal_Viewer_E
// scripts/lib/browser.mjs (itself from Synthwave_Hologram_Viewer).
//
// PURPOSE: Chromium is started by executablePath, from the newest chromium-<n> folder in
//          Playwright's cache, found from environment variables at run time (nothing about
//          this machine is written here). Firefox and WebKit are found by Playwright itself.
//          Before every launch the process's TEMP, TMP and TMPDIR point at .tmp/profiles/,
//          so the throwaway profiles land inside this build folder. Nothing is ever
//          installed: never run `npx playwright install`.
// USAGE:   import { launchEngine, guard, closeBrowser, rendererString, rendererClass, ENGINES } from './lib/browser.mjs';
//          const browser = await launchEngine('chromium');            // headless
//            engine: 'chromium' | 'firefox' | 'webkit'
//            options.mode (Chromium only): 'gpu' (default) adds --ignore-gpu-blocklist and,
//              on Windows, --use-angle=d3d11, so WebGL runs on the graphics card; 'cpu'
//              adds nothing. Firefox and WebKit ignore it.
//            options.args: more command-line switches (Chromium: for example
//              ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
//              '--use-file-for-fake-audio-capture=<wav>'] for the sound cases, or
//              ['--disable-3d-apis'] for no WebGL2)
//            options.firefoxUserPrefs (Firefox only): prefs, for example
//              { 'media.navigator.streams.fake': true, 'media.navigator.permission.disabled': true }
//          await guard(promise, ms, label, onTimeout)  rejects after ms with a message
//            naming label, after running onTimeout (use it to close the browser)
//          await closeBrowser(browser)  closes it, giving up after 5 s
//          await rendererString(page)   the WebGL2 renderer string a page gets (Firefox: the
//            plain RENDERER, as it deprecates the debug extension), or 'no WebGL2'
//          rendererClass(engine, text)  'hardware' when Chromium's string names a real GPU,
//            'software' for SwiftShader or llvmpipe, 'none' for no WebGL2, 'unknown'
//            outside Chromium (Firefox and WebKit do not name the real card)
//          Set PSV_CHROMIUM to a Chrome executable to override the cache search.
//          A script that launches a browser also sets a hard timeout for itself
//          (watchdog in ./cli.mjs): Playwright stops its browsers when the process exits.
// OUTPUT:  none.
// EXIT:    never exits the process; failures are thrown.

import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';
import { ROOT } from './cli.mjs';

export const ENGINES = ['chromium', 'firefox', 'webkit'];
export const LAUNCH_TIMEOUT_MS = 60000;
export const PROFILES = join(ROOT, '.tmp', 'profiles');

const CHROME_IN_FOLDER = [
  'chrome-win64/chrome.exe',
  'chrome-win/chrome.exe',
  'chrome-linux64/chrome',
  'chrome-linux/chrome',
  'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
  'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
];

/** Playwright's cache folders that exist, from the environment and the usual places. */
export function cacheRoots() {
  return [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'ms-playwright'),
    join(homedir(), '.cache', 'ms-playwright'),
    join(homedir(), 'Library', 'Caches', 'ms-playwright'),
  ].filter((r) => r && existsSync(r));
}

/** Path of the newest cached full Chromium (not the headless shell), or PSV_CHROMIUM if set. */
export function findChromium() {
  const override = process.env.PSV_CHROMIUM;
  if (override) {
    if (!existsSync(override)) throw new Error('PSV_CHROMIUM names a file that does not exist');
    return override;
  }
  let best;
  for (const root of cacheRoots()) {
    for (const name of readdirSync(root)) {
      if (!name.startsWith('chromium-')) continue;
      const revision = Number(name.slice('chromium-'.length));
      if (!Number.isInteger(revision) || (best && revision <= best.revision)) continue;
      for (const inner of CHROME_IN_FOLDER) {
        const path = join(root, name, inner);
        if (existsSync(path)) { best = { revision, path }; break; }
      }
    }
  }
  if (!best) throw new Error("no cached Chromium found in Playwright's cache; set PSV_CHROMIUM (never run `npx playwright install` here)");
  return best.path;
}

function localTemp() {
  mkdirSync(PROFILES, { recursive: true });
  process.env.TEMP = PROFILES;
  process.env.TMP = PROFILES;
  process.env.TMPDIR = PROFILES;
}

export const CHROMIUM_ARGS = {
  gpu: ['--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])],
  cpu: [],
};

/**
 * Races a promise against a timer. On timeout runs `onTimeout` (awaited, errors swallowed)
 * and rejects with an Error whose message names `label` and the time.
 */
export function guard(promise, ms, label, onTimeout) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(async () => {
      // Settled first: the call's own rejection, caused by onTimeout closing the browser,
      // must not stand in for the timeout.
      settled = true;
      try { await onTimeout?.(); } catch { /* the timeout is the error to report */ }
      reject(new Error(`${label} took longer than ${ms} ms`));
    }, ms);
    Promise.resolve(promise).then(
      (v) => { if (!settled) { settled = true; clearTimeout(timer); resolve(v); } },
      (e) => { if (!settled) { settled = true; clearTimeout(timer); reject(e); } },
    );
  });
}

/** Closes a browser, giving up after 5 s (Playwright stops it when the process exits). */
export async function closeBrowser(browser) {
  if (!browser) return;
  await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 5000).unref())]);
}

/** Launches an engine headless, with a hard timeout on the launch itself. */
export async function launchEngine(engine, { mode = 'gpu', args = [], firefoxUserPrefs } = {}) {
  localTemp();
  let launching;
  if (engine === 'chromium') {
    const extra = CHROMIUM_ARGS[mode];
    if (!extra) throw new Error(`unknown Chromium mode "${mode}" (gpu | cpu)`);
    launching = chromium.launch({ executablePath: findChromium(), headless: true, args: [...extra, ...args] });
  } else if (engine === 'firefox') {
    launching = firefox.launch({ headless: true, args, ...(firefoxUserPrefs ? { firefoxUserPrefs } : {}) });
  } else if (engine === 'webkit') {
    launching = webkit.launch({ headless: true, args });
  } else {
    throw new Error(`unknown engine "${engine}" (${ENGINES.join(' | ')})`);
  }
  // A launch that resolves after the timeout is closed at once.
  let timedOut = false;
  launching.then((b) => { if (timedOut) closeBrowser(b); }, () => {});
  return guard(launching, LAUNCH_TIMEOUT_MS, `launching ${engine}`, () => { timedOut = true; });
}

/** The WebGL2 renderer string a page in this browser gets, or "no WebGL2". */
export async function rendererString(page) {
  return page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return 'no WebGL2';
    const firefox = /firefox/i.test(navigator.userAgent);
    const ext = firefox ? null : gl.getExtension('WEBGL_debug_renderer_info');
    const s = gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return String(s);
  });
}

/** 'hardware' | 'software' | 'none' | 'unknown' from an engine and its renderer string. */
export function rendererClass(engine, text) {
  if (!text || text === 'no WebGL2') return 'none';
  if (engine !== 'chromium') return 'unknown';
  if (/swiftshader|llvmpipe|software|microsoft basic render/i.test(text)) return 'software';
  return 'hardware';
}
