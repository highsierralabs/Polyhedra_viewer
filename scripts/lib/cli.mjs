// cli: small helpers the scripts share. Owner: T00 (plans/T00-foundation.md, M2).
// Adapted from Synthwave_Fractal_Viewer_E scripts/lib/cli.mjs (itself from
// Synthwave_Hologram_Viewer).
//
// USAGE:  import { ROOT, parseArgs, isMain, watchdog, rel } from './lib/cli.mjs';
//         ROOT            the build folder (the one holding package.json)
//         parseArgs(argv, { flags })   `--name value`, `--name=value` and bare `--flag`s
//                         (value true); a name given twice collects into an array; words
//                         that are not options go to `_`
//         isMain(import.meta.url)      true when that module is the script node was started with
//         watchdog(seconds, label, code = 3, beforeExit)   a hard timeout for a whole script
//         rel(path)       a path relative to the build folder, with forward slashes
// OUTPUT: none of its own; `watchdog` prints one line before it ends the process.
// EXIT:   `watchdog` ends the process with its code when the time runs out. Nothing else exits.

import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');

export function parseArgs(argv, { flags = [] } = {}) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { out._.push(a); continue; }
    const eq = a.indexOf('=');
    let key = a.slice(2);
    let value = true;
    if (eq > 0) { key = a.slice(2, eq); value = a.slice(eq + 1); }
    else if (!flags.includes(key) && argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) value = argv[++i];
    if (key in out) out[key] = [].concat(out[key], value);
    else out[key] = value;
  }
  return out;
}

export function isMain(url) {
  if (!process.argv[1]) return false;
  const real = (p) => { try { return realpathSync(p).toLowerCase(); } catch { return resolve(p).toLowerCase(); } };
  return real(process.argv[1]) === real(fileURLToPath(url));
}

/**
 * After `seconds` prints `label` and ends the process with `code`. `beforeExit`, if given,
 * runs first (synchronously, errors ignored). The timer does not keep the process alive.
 * Returns a function that cancels it.
 */
export function watchdog(seconds, label, code = 3, beforeExit) {
  const timer = setTimeout(() => {
    console.error(`${label}: the hard timeout of ${seconds} s ran out; ending the process`);
    try { beforeExit?.(); } catch { /* exiting regardless */ }
    process.exit(code);
  }, seconds * 1000);
  timer.unref();
  return () => clearTimeout(timer);
}

export function rel(path) {
  const r = resolve(path);
  const root = ROOT.endsWith('\\') || ROOT.endsWith('/') ? ROOT : ROOT + (ROOT.includes('\\') ? '\\' : '/');
  const inside = r.toLowerCase().startsWith(root.toLowerCase());
  return inside ? r.slice(root.length).replaceAll('\\', '/') : r.replaceAll('\\', '/');
}
