// check-task: the checks of one plan's own paths, safe to run while sibling plans are
// half-written. Owner: T00 (plans/T00-foundation.md, M2). AGENTS.md "Parallel tasks".
// Adapted from Synthwave_Fractal_Viewer_E scripts/check-task.mjs.
//
// PURPOSE: For the plan named on the command line (T03 or T03-leds-sound):
//            1. files    lists the files on disk the plan owns (tracked, or untracked and not
//                        ignored, as git sees them). A plan with no file yet says so and
//                        passes: there is nothing of its own to check.
//            2. imports  the dependency rules of architecture.md §3 (scripts/lib/imports.mjs)
//                        for the plan's files under src/ (every file under src/ is read, so
//                        imports resolve, but only the plan's are reported);
//            3. bundle   every .js and .mjs file the plan owns under src/ and dev/ bundles
//                        with esbuild (a syntax error, a missing file or a missing named
//                        export fails), nothing written;
//            4. tests    node --test over the *.test.mjs files the plan owns under
//                        tests/unit/. A plan that owns a tests/unit folder and has files but
//                        no test in it fails; a plan that owns none says so and passes.
//          Nothing outside the plan's paths is reported, so a sibling's broken file does not
//          fail it (the whole tree is the gate's job).
// USAGE:   npm run check:task -- T03
//          node scripts/check-task.mjs T03
// OUTPUT:  "PASS|FAIL  <step>  <note>" per step, failing test lines indented, then
//          "check:task <plan id>: PASSED|FAILED".
// EXIT:    0 every step passed; 1 a step failed; 2 bad usage or no such plan.

import { build as esbuild } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { findPlan, listFiles, ownedGlobs, ownsMatcher, readPlans } from './plans-check.mjs';
import { importProblems } from './lib/imports.mjs';
import { ROOT, isMain } from './lib/cli.mjs';

async function main(argv) {
  if (argv.length !== 1 || argv[0].startsWith('-')) {
    console.error('usage: npm run check:task -- T03');
    return 2;
  }
  const plans = readPlans(ROOT);
  const plan = findPlan(plans, argv[0]);
  if (!plan) {
    console.error(`check:task: no plan "${argv[0]}" in plans/`);
    return 2;
  }
  const owns = ownsMatcher(plan);
  const files = listFiles(ROOT);
  if (files === null) {
    console.error('check:task: git could not list the files; run it inside the build folder');
    return 2;
  }
  const mine = files.filter((f) => owns(f) && !/^plans\//.test(f));
  let ok = true;
  const step = (name, pass, note) => {
    console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}  ${note}`);
    if (!pass) ok = false;
  };

  if (!mine.length) {
    step('files', true, `${plan.id} owns no file on disk yet (besides its plan); nothing of its own to check`);
    console.log(`check:task ${plan.id}: PASSED (no files yet)`);
    return 0;
  }
  step('files', true, `${mine.length} file(s) owned by ${plan.id}, besides its plan`);

  const problems = importProblems(ROOT, owns);
  step('imports', problems.length === 0, problems.length ? `${problems.length} problem(s)` : 'the rules of architecture.md §3 hold for its files under src/');
  for (const p of problems) console.log(`      | ${p.file}: ${p.message}`);

  const scripts = mine.filter((f) => /^(src|dev)\/.*\.m?js$/.test(f));
  const broken = [];
  for (const f of scripts) {
    try {
      await esbuild({ entryPoints: [join(ROOT, f)], bundle: true, write: false, format: 'esm', platform: 'browser', target: 'es2020', logLevel: 'silent', absWorkingDir: ROOT });
    } catch (e) {
      broken.push(`${f}: ${(e.errors ?? [])[0]?.text ?? e.message}`);
    }
  }
  step('bundle', broken.length === 0, `${scripts.length} file(s) under src/ and dev/${broken.length ? `, ${broken.length} failed` : ''}`);
  for (const b of broken) console.log(`      | ${b}`);

  const tests = mine.filter((f) => /^tests\/unit\/.*\.test\.mjs$/.test(f));
  const ownsTests = ownedGlobs(plan).some((g) => g.startsWith('tests/unit/'));
  if (!tests.length) {
    step('tests', !ownsTests, ownsTests ? 'the plan owns a tests/unit folder and it holds no test' : 'the plan owns no unit tests');
  } else {
    const r = spawnSync(process.execPath, ['--test', ...tests], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 600000 });
    const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
    const count = (k) => (new RegExp(`^\\S*\\s*${k} (\\d+)\\s*$`, 'm').exec(out) ?? [])[1] ?? '?';
    const failing = out.split(/\r?\n/).filter((l) => /^\s*✖|not ok/.test(l));
    for (const l of failing.slice(0, 40)) console.log(`      | ${l}`);
    step('tests', r.status === 0, `node --test over ${tests.length} file(s): ${count('tests')} tests, ${count('pass')} passed, ${count('fail')} failed`);
  }

  console.log(`check:task ${plan.id}: ${ok ? 'PASSED' : 'FAILED'}`);
  return ok ? 0 : 1;
}

if (isMain(import.meta.url)) process.exit(await main(process.argv.slice(2)));
