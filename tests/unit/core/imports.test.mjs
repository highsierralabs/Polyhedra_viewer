// Unit tests of scripts/lib/imports.mjs (the import rules of architecture.md §3), and the
// rules over the real src/ tree. Owner: T00.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkFiles, importProblems, importsOf, moduleOf } from '../../../scripts/lib/imports.mjs';

test('importsOf finds static, re-export and dynamic imports, not ones in comments or strings', () => {
  const text = [
    "import { a } from './a.js';",
    "export { b } from '../b.js';",
    "import './side.js';",
    "const c = import('./dyn.js');",
    "// import { x } from './comment.js';",
    "const s = \"import { y } from './string.js'\";",
  ].join('\n');
  assert.deepEqual(importsOf(text), [
    { spec: './dyn.js', dynamic: true },
    { spec: './a.js', dynamic: false },
    { spec: '../b.js', dynamic: false },
    { spec: './side.js', dynamic: false },
  ]);
});

test('moduleOf', () => {
  assert.equal(moduleOf('src/contracts.js'), 'contracts');
  assert.equal(moduleOf('src/main.js'), 'top');
  assert.equal(moduleOf('src/core/vec.js'), 'core');
  assert.equal(moduleOf('src/leds/index.js'), 'leds');
  assert.equal(moduleOf('src/other/x.js'), null);
  assert.equal(moduleOf('src/helper.js'), null);
});

test('the rules: allowed and refused imports', () => {
  const map = new Map([
    ['src/contracts.js', 'export const A = 1;'],
    ['src/core/a.js', "import { A } from '../contracts.js'; export const B = A;"],
    ['src/core/bad.js', "export const w = window.innerWidth;"],
    ['src/core/strdom.js', "export const s = 'document';"],
    ['src/render/index.js', "import { B } from '../core/a.js'; import { L } from '../leds/index.js';"],
    ['src/leds/index.js', "export const L = 1; import x from 'three';"],
    ['src/scenes/index.js', "import { A } from '../contracts.js'; import { q } from './missing.js'; const m = import('./later.js');"],
    ['src/main.js', "import { L } from './leds/index.js'; import { B } from './core/a.js';"],
    ['src/stray.js', 'export const z = 0;'],
    ['src/audio/index.js', "import { r } from '../../scripts/x.mjs';"],
  ]);
  const problems = checkFiles(map).map((p) => `${p.file}: ${p.message}`);
  const has = (re) => problems.some((p) => re.test(p));
  assert.ok(has(/core\/bad\.js: uses the DOM.*"window"/));
  assert.ok(!has(/strdom/), 'a DOM word inside a string is not use');
  assert.ok(has(/render\/index\.js: imports src\/leds\/index\.js \(leds\), which render may not/));
  assert.ok(has(/leds\/index\.js: imports the package "three"/));
  assert.ok(has(/scenes\/index\.js: imports src\/scenes\/missing\.js, which does not exist/));
  assert.ok(has(/scenes\/index\.js: has a dynamic import/));
  assert.ok(has(/stray\.js: is not in a module/));
  assert.ok(has(/audio\/index\.js: imports scripts\/x\.mjs, outside src/));
  assert.ok(!has(/main\.js/), 'main may import any module');
  assert.ok(!has(/core\/a\.js/));
  assert.equal(problems.length, 7, problems.join('\n'));
});

// The rules over the real tree are the gate's member gate.imports (scripts/gate.mjs), not a
// unit test: a sibling's half-written file must not fail this plan's check:task.
test('src/contracts.js and src/core keep the rules', () => {
  assert.deepEqual(importProblems(undefined, (f) => f === 'src/contracts.js' || f.startsWith('src/core/')), []);
});
