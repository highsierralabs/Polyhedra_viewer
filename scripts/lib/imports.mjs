// imports: the dependency rules of architecture.md §3, as a function. Owner: T00
// (plans/T00-foundation.md, M2). Used by scripts/gate.mjs (every file under src/), by
// scripts/check-task.mjs (one plan's files) and by tests/unit/core/imports.test.mjs.
// Adapted from Synthwave_Fractal_Viewer_E scripts/lib/imports.mjs (the comment and string
// stripper is the same; the modules are this build's).
//
// The rules, for every .js or .mjs file under src/:
//   - every import is a relative, static import of a file that exists inside src/: no
//     package (R10: nothing at run time but the one file), no dynamic import(), nothing
//     outside src/;
//   - src/contracts.js imports nothing and touches no DOM, WebGL or audio;
//   - src/core/** imports only src/contracts.js and src/core/**, and touches no DOM and no
//     audio; it creates no WebGL context (src/core/gl.js uses one it is given);
//   - src/render/**, src/scenes/**, src/leds/**, src/audio/**, src/camera/**,
//     src/input/**, src/ui/**, src/show/** each import only src/contracts.js, src/core/**
//     and their own folder;
//   - src/main.js may import anything under src/;
//   - no other file under src/ (a module that is not in §3 is a design change).
// "Touches the DOM" is read from the code with comments and string contents taken out:
// the words document, window, navigator, localStorage, sessionStorage, getContext,
// WebGL2RenderingContext, requestAnimationFrame, HTMLElement, AudioContext, getUserMedia,
// mediaDevices.
//
// USAGE:  node scripts/lib/imports.mjs    the rules over every file under src/ (the gate's
//                                         member gate.imports): one line a problem, then
//                                         "imports: <n> file(s), <n> problem(s)"; exit 0
//                                         when there is none, 1 otherwise
//         import { importProblems, checkFiles, importsOf, moduleOf, MODULES } from './lib/imports.mjs';
//         importProblems(root = ROOT, keep = () => true)  reads src/ from disk; problems of
//                                     the files for which keep(relPath) is true
//         checkFiles(map)             map of 'src/...' path -> text; problems of all of them
//         importsOf(text)             [{ spec, dynamic }]
//         Each problem is { file, message }.
// OUTPUT: none. EXIT: never exits.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';
import { ROOT, isMain } from './cli.mjs';

const DOM_WORDS = /\b(document|window|navigator|localStorage|sessionStorage|getContext|WebGL2RenderingContext|requestAnimationFrame|HTMLElement|AudioContext|getUserMedia|mediaDevices)\b/;

export const MODULES = ['render', 'scenes', 'leds', 'audio', 'camera', 'input', 'ui', 'show'];

/** The module of §3 a path under src/ belongs to, or null. */
export function moduleOf(path) {
  if (path === 'src/contracts.js') return 'contracts';
  if (path === 'src/main.js') return 'top';
  const m = new RegExp(`^src/(core|${MODULES.join('|')})/`).exec(path);
  return m ? m[1] : null;
}

const ALLOWED = {
  contracts: [],
  core: ['contracts', 'core'],
  ...Object.fromEntries(MODULES.map((m) => [m, ['contracts', 'core', m]])),
  top: ['contracts', 'core', ...MODULES, 'top'],
};

/**
 * The text with comments removed and every string or template literal replaced by S<n>;
 * returns { code, strings }.
 */
function strip(text) {
  let code = '';
  const strings = [];
  let i = 0;
  let last = ''; // the last significant character of code, to tell a regex from a division
  const regexCanStart = () => last === '' || '(,=:[!&|?{};+-*%<>~^'.includes(last) || /\b(return|typeof|case|do|else|in|of|new|delete|void|throw)$/.test(code.trimEnd());
  while (i < text.length) {
    const c = text[i];
    const n = text[i + 1];
    if (c === '/' && n === '/') {
      while (i < text.length && text[i] !== '\n') i++;
    } else if (c === '/' && n === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end === -1 ? text.length : end + 2;
      code += ' ';
    } else if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      let value = '';
      while (j < text.length && text[j] !== c) {
        if (text[j] === '\\') { value += text[j + 1] ?? ''; j += 2; continue; }
        if (c !== '`' && text[j] === '\n') break;
        value += text[j];
        j++;
      }
      strings.push(value);
      code += `S${strings.length - 1}`;
      last = 'S';
      i = j + 1;
    } else if (c === '/' && regexCanStart()) {
      let j = i + 1;
      let inClass = false;
      while (j < text.length && text[j] !== '\n') {
        if (text[j] === '\\') { j += 2; continue; }
        if (text[j] === '[') inClass = true;
        else if (text[j] === ']') inClass = false;
        else if (text[j] === '/' && !inClass) break;
        j++;
      }
      j++;
      while (j < text.length && /[a-z]/i.test(text[j])) j++;
      code += 'R';
      last = 'R';
      i = j;
    } else {
      code += c;
      if (!/\s/.test(c)) last = c;
      i++;
    }
  }
  return { code, strings };
}

/** The module specifiers a file imports or re-exports. */
export function importsOf(text) {
  const { code, strings } = strip(text);
  const found = [];
  for (const m of code.matchAll(/\bimport\s*\(\s*S(\d+)\s*\)/g)) found.push({ spec: strings[Number(m[1])], dynamic: true });
  for (const m of code.matchAll(/\bimport\s*\(\s*(?!S\d+\s*\))/g)) found.push({ spec: '(computed)', dynamic: true, index: m.index });
  for (const m of code.matchAll(/(?:^|[;}\s])(?:import|export)\b[^;()]*?\bfrom\s*S(\d+)/g)) found.push({ spec: strings[Number(m[1])], dynamic: false });
  for (const m of code.matchAll(/(?:^|[;}\s])import\s*S(\d+)/g)) found.push({ spec: strings[Number(m[1])], dynamic: false });
  return found.map(({ spec, dynamic }) => ({ spec, dynamic }));
}

/** Problems of the files in map (path 'src/...' -> text). */
export function checkFiles(map) {
  const problems = [];
  const say = (file, message) => problems.push({ file, message });
  for (const [file, text] of map) {
    const mod = moduleOf(file);
    if (!mod) { say(file, 'is not in a module of architecture.md §3'); continue; }
    if (mod === 'core' || mod === 'contracts') {
      const word = DOM_WORDS.exec(strip(text).code);
      if (word) say(file, `uses the DOM, a WebGL context or audio ("${word[1]}"), which ${mod} may not`);
    }
    for (const { spec, dynamic } of importsOf(text)) {
      if (dynamic) { say(file, `has a dynamic import of ${spec}: the product is one file`); continue; }
      if (!spec.startsWith('./') && !spec.startsWith('../')) { say(file, `imports the package "${spec}": nothing but src/ runs in the product`); continue; }
      const target = posix.normalize(posix.join(posix.dirname(file), spec));
      if (!target.startsWith('src/')) { say(file, `imports ${target}, outside src/`); continue; }
      if (!map.has(target)) { say(file, `imports ${target}, which does not exist`); continue; }
      const to = moduleOf(target);
      if (!ALLOWED[mod].includes(to)) say(file, `imports ${target} (${to ?? 'no module'}), which ${mod} may not`);
    }
  }
  return problems;
}

function walk(root, dir, out) {
  const full = join(root, dir);
  if (!existsSync(full)) return out;
  for (const name of readdirSync(full).sort()) {
    const rel = `${dir}/${name}`;
    if (statSync(join(root, rel)).isDirectory()) walk(root, rel, out);
    else if (/\.m?js$/.test(name)) out.push(rel);
  }
  return out;
}

/** Every .js/.mjs path under src/, relative, with forward slashes. */
export const sourceFiles = (root = ROOT) => walk(root, 'src', []);

/** Problems of the files under src/ for which keep(path) is true; every file is read so imports resolve. */
export function importProblems(root = ROOT, keep = () => true) {
  const map = new Map(sourceFiles(root).map((p) => [p, readFileSync(join(root, p), 'utf8')]));
  return checkFiles(map).filter((p) => keep(p.file));
}

if (isMain(import.meta.url)) {
  const files = sourceFiles();
  const problems = importProblems();
  for (const p of problems) console.log(`${p.file}: ${p.message}`);
  console.log(`imports: ${files.length} file(s) under src/, ${problems.length} problem(s)`);
  process.exit(problems.length ? 1 : 0);
}
