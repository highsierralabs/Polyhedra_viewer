// build: bundles an entry module into one self-contained HTML file. Owner: T00
// (plans/T00-foundation.md, M2). architecture.md §2 (esbuild), R10 (one file). Adapted from
// Synthwave_Fractal_Viewer_E scripts/build.mjs (no style marker here: src/ui creates its
// own styles at run time).
//
// PURPOSE: esbuild, used as a library, bundles and minifies the entry and everything it
//          imports into one script (bundle, minify, format iife, target es2020, no legal
//          comments, nothing written by esbuild itself). The script replaces the marker
//          /*SCRIPT*/ in src/shell.html. Refuses a shell without exactly one marker, and a
//          script that holds the closing script tag or the HTML comment opener (even inside
//          a string), either of which would end or bend the inline script.
// USAGE:   node scripts/build.mjs [--entry <file>] [--out <folder>]
//            --entry  default src/main.js
//            --out    default dist/
//          The file is <out>/polyhedra-viewer.html for the default entry, and
//          <out>/<entry's base name>.html for any other (a dev entry), for example
//            node scripts/build.mjs --entry dev/fixtures/demo.js --out .tmp/T00/
//          writes .tmp/T00/demo.html.
// OUTPUT:  "build: <file>  script <n> bytes, file <n> bytes", or "build: FAILED: <why>"
//          (with esbuild's messages when the bundle fails).
// EXIT:    0 written; 1 the entry is missing, the bundle failed or the page was refused;
//          2 bad usage.

import { build as esbuild } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { ROOT, isMain, parseArgs, rel } from './lib/cli.mjs';

export const PRODUCT_NAME = 'polyhedra-viewer.html';
export const DEFAULT_ENTRY = join(ROOT, 'src', 'main.js');
export const FIXTURE_ENTRY = join(ROOT, 'dev', 'fixtures', 'demo.js');
export const DEFAULT_OUT = join(ROOT, 'dist');
export const PRODUCT = join(DEFAULT_OUT, PRODUCT_NAME);
export const SHELL = join(ROOT, 'src', 'shell.html');
export const SCRIPT_MARKER = '/*SCRIPT*/';
export const ESBUILD_OPTIONS = { bundle: true, minify: true, format: 'iife', target: 'es2020', write: false, legalComments: 'none', charset: 'utf8' };

export class BuildError extends Error {}

/** The file name the page is written under for this entry. */
export function outputName(entry) {
  return resolve(entry).toLowerCase() === DEFAULT_ENTRY.toLowerCase() ? PRODUCT_NAME : `${basename(entry, extname(entry))}.html`;
}

const count = (text, marker) => text.split(marker).length - 1;
// Written in two pieces so that this file could itself be inlined.
const CLOSE_SCRIPT = new RegExp('<' + '/script', 'i');
const COMMENT_OPEN = '<' + '!--';

/** Bundles the entry and puts it in the shell. Resolves { js, html }; throws BuildError with the reason. */
export async function buildPage(entry, { shellPath = SHELL } = {}) {
  if (!existsSync(entry)) {
    const owner = resolve(entry).toLowerCase() === DEFAULT_ENTRY.toLowerCase() ? ' (T06 writes it)' : '';
    throw new BuildError(`the entry ${rel(entry)} is missing${owner}`);
  }
  const shell = readFileSync(shellPath, 'utf8');
  const n = count(shell, SCRIPT_MARKER);
  if (n !== 1) throw new BuildError(`${rel(shellPath)} holds the marker ${SCRIPT_MARKER} ${n} times, not once`);
  let result;
  try {
    result = await esbuild({ ...ESBUILD_OPTIONS, entryPoints: [entry], absWorkingDir: ROOT, logLevel: 'silent' });
  } catch (e) {
    const messages = (e.errors ?? []).map((m) => `  ${m.location ? `${m.location.file}:${m.location.line}:${m.location.column}: ` : ''}${m.text}`);
    throw new BuildError(`the bundle failed\n${messages.join('\n') || `  ${e.message}`}`);
  }
  const js = result.outputFiles[0].text.trimEnd();
  if (CLOSE_SCRIPT.test(js)) throw new BuildError('the script holds the closing script tag, which would end the inline script');
  if (js.includes(COMMENT_OPEN)) throw new BuildError('the script holds the HTML comment opener, which bends how a page parses an inline script');
  // Split and join, not replace: a "$" in the script must not be read as a pattern.
  const html = shell.split(SCRIPT_MARKER).join(js);
  return { js, html };
}

/** Builds and writes; resolves { file, js, html }. */
export async function buildTo(entry = DEFAULT_ENTRY, out = DEFAULT_OUT) {
  const page = await buildPage(resolve(entry));
  mkdirSync(out, { recursive: true });
  const file = join(out, outputName(entry));
  writeFileSync(file, page.html);
  return { file, ...page };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const unknown = Object.keys(args).filter((k) => !['_', 'entry', 'out'].includes(k));
  if (unknown.length || args._.length || [args.entry, args.out].some((v) => v === true || Array.isArray(v))) {
    console.error('build: bad usage: node scripts/build.mjs [--entry <file>] [--out <folder>]');
    process.exit(2);
  }
  const entry = resolve(args.entry ?? DEFAULT_ENTRY);
  const out = resolve(args.out ?? DEFAULT_OUT);
  try {
    const { file, js, html } = await buildTo(entry, out);
    console.log(`build: ${rel(file)}  script ${Buffer.byteLength(js)} bytes, file ${Buffer.byteLength(html)} bytes`);
  } catch (e) {
    if (!(e instanceof BuildError)) throw e;
    console.error(`build: FAILED: ${e.message}`);
    process.exit(1);
  }
}

if (isMain(import.meta.url)) await main();
