// gate: the one command that says whether the tree keeps its promises. Owner: T00
// (plans/T00-foundation.md, M2). architecture.md §6 ("The gate"). Adapted from
// Synthwave_Fractal_Viewer_E scripts/gate.mjs (one more member: the import rules; and the
// fixture mode below).
//
// PURPOSE: Runs five members in order, each as a child process with a timeout of its own,
//          and stops at the first that does not pass:
//            gate.plans    node scripts/plans-check.mjs --unowned    passes on exit 0
//            gate.imports  node scripts/lib/imports.mjs              the rules of §3 over
//                          every file under src/; passes on exit 0
//            gate.tests    node --test over tests/unit/**/*.test.mjs passes on exit 0 with a
//                          summary in which every test passed and none was skipped, todo or
//                          cancelled
//            gate.build    node scripts/build.mjs                    passes on exit 0 with the
//                          page written
//            gate.verify   node scripts/verify.mjs --file <page> --report <json>   passes on
//                          exit 0 with a report of at least one case, every case "pass".
//          FIXTURE MODE. While src/main.js does not exist (until T06 writes it) and no
//          --entry is given, the gate says so in a line of its own, gate.build builds
//          dev/fixtures/demo.js into .tmp/gate-fixture/ instead, and gate.verify runs with
//          --allow-none: no case module (T06 writes them) is then a pass qualified "no
//          browser case exists yet". Both passes carry a qualification saying the page was
//          the fixture demo. Such a run is not evidence about the product. Once
//          src/main.js exists the mode ends by itself, and no case is a failure.
//          Every member runs without GCG_RUN_ID and GCG_RESULT in its environment: only the
//          gate speaks to the evidence runner. A case verify skipped is a failure of the
//          gate, unless the gate is itself the process the evidence runner started
//          (GCG_RUN_ID and GCG_RESULT both set): then it reports the skip as a skip,
//          gate.verify as a skip, and exits 0 so the runner judges it.
//          A member that is missing is not skipped: it fails and says what is missing.
//          Prints, for each member that ran, its last lines (all of verify's, so every
//          "qualified:" line under a pass is kept) and one summary line with its time; then
//          one line for each member not run; then the verdict with the total time.
//          With GCG_RESULT set, writes a gcg-result/1 file there (scripts/lib/result.mjs):
//          gate.plans, gate.imports and gate.tests with the subject "source", gate.build and
//          gate.verify with "artifact"; then every case verify reported, as it reported it
//          (with its qualifications). A member not run is written as a fail. The
//          environment holds node's version, the platform, the mode and verify's
//          environment.
//          When the gate's hard timeout runs out, or it gets SIGINT or SIGTERM, it ends the
//          running member's process tree (and so any browser it started) first.
// USAGE:   node scripts/gate.mjs [--entry <file>] [--out <folder>] [--cases <folder>] [--timeout <s>]
//          (npm run gate)
//            --entry    the entry to build; default src/main.js (a dev entry tries the gate
//                       on a dev page; it is not evidence)
//            --out      where to build; default dist/ (fixture mode: .tmp/gate-fixture/)
//            --cases    the browser cases' folder, passed to verify (a scratch folder for
//                       trying the gate; not evidence); default tests/browser/cases
//            --timeout  the hard timeout of the whole gate, in seconds; default 600 (the
//                       check budget of architecture.md §5)
// OUTPUT:  "      | <line>" for a member's lines, "PASS|FAIL|SKIP  <id>  <seconds> s  <note>"
//          per member, "      qualified: <text>" under a qualified pass, "NOT RUN  <id>" for
//          a member after a failure, then "gate: PASSED ..." or "gate: NOT PASSED ..." with
//          the total time.
// EXIT:    0 all five members passed (or, under the evidence runner, verify skipped and
//          nothing failed); 1 otherwise; 2 bad usage; 3 the hard timeout ran out; 130
//          SIGINT; 143 SIGTERM.

import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DEFAULT_ENTRY, DEFAULT_OUT, FIXTURE_ENTRY, outputName } from './build.mjs';
import { ROOT, isMain, parseArgs, rel, watchdog } from './lib/cli.mjs';
import { underRunner, writeResult } from './lib/result.mjs';

export const MEMBERS = ['gate.plans', 'gate.imports', 'gate.tests', 'gate.build', 'gate.verify'];
const SUBJECT = { 'gate.plans': 'source', 'gate.imports': 'source', 'gate.tests': 'source', 'gate.build': 'artifact', 'gate.verify': 'artifact' };
const STEP_TIMEOUT_S = { plans: 60, imports: 60, tests: 300, build: 120, verify: 560 };
const TAIL = 12;
export const SKIP_NOTE = 'verify skipped a case; the skipped cases follow';
// No path in a qualification: the harness would read it as one (scripts/lib/result.mjs).
export const FIXTURE_NOTE = 'fixture mode: the page built and verified was the fixture demo, because the entry point main.js does not exist yet';
export const NO_CASE_NOTE = 'no browser case exists yet (T06 writes them); nothing was checked in a browser';

const running = new Set();

function endTree(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true });
  else {
    try { process.kill(-child.pid, 'SIGKILL'); } catch { try { child.kill('SIGKILL'); } catch { /* gone */ } }
  }
}

function endRunning() {
  const pids = [];
  for (const child of running) { endTree(child); pids.push(child.pid); }
  running.clear();
  return pids;
}

/** The environment a member runs in: the gate's, without the evidence runner's variables. */
export function memberEnv(extra = {}) {
  const env = { ...process.env };
  delete env.GCG_RUN_ID;
  delete env.GCG_RESULT;
  return { ...env, ...extra };
}

/** Runs node with these arguments in the build folder. Resolves { code, out, timedOut, seconds }. */
export function run(args, timeoutS, extraEnv = {}) {
  return new Promise((done) => {
    const started = Date.now();
    const child = spawn(process.execPath, args, { cwd: ROOT, windowsHide: true, detached: process.platform !== 'win32', env: memberEnv(extraEnv) });
    running.add(child);
    let out = '';
    let timedOut = false;
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    const timer = setTimeout(() => {
      timedOut = true;
      out += `\n(gate: the member's timeout of ${timeoutS} s ran out; its process tree was ended)\n`;
      endTree(child);
    }, timeoutS * 1000);
    child.on('close', (code) => {
      clearTimeout(timer);
      running.delete(child);
      done({ code, out, timedOut, seconds: ((Date.now() - started) / 1000).toFixed(1) });
    });
  });
}

/** node --test's summary counts, e.g. { tests: 6, pass: 6, fail: 0, cancelled: 0, skipped: 0, todo: 0 }. */
export function testSummary(out) {
  const s = {};
  for (const m of out.matchAll(/^[^\w\n]*(tests|pass|fail|cancelled|skipped|todo) (\d+)\s*$/gm)) s[m[1]] = Number(m[2]);
  return s;
}

/** gate.tests: exit 0, a full summary, at least one test, every test passed, nothing skipped, todo or cancelled. */
export function testsVerdict(code, s) {
  const problems = [];
  if (code !== 0) problems.push(`node --test exited ${code}`);
  const missing = ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo'].filter((k) => typeof s[k] !== 'number');
  if (missing.length) problems.push(`no ${missing.join(', ')} count in the summary`);
  if (!(s.tests > 0)) problems.push('no test ran');
  else if (s.pass !== s.tests) problems.push(`${s.pass ?? '?'} of ${s.tests} passed`);
  for (const k of ['fail', 'cancelled', 'skipped', 'todo']) if (s[k]) problems.push(`${s[k]} ${k}`);
  return problems;
}

/**
 * gate.verify from verify's exit and its report. Resolves { outcome, problems, doc, none }:
 * outcome 'pass', 'fail', or 'skip' (only skips besides passes, and the gate is under the
 * evidence runner). none: verify ran no case at all (allowed only in fixture mode).
 */
export function verifyVerdict(r, json, { runner = underRunner(), allowNone = false } = {}) {
  const problems = [];
  if (r.timedOut) problems.push('its timeout ran out');
  let doc = null;
  if (!existsSync(json)) problems.push('it wrote no report');
  else {
    try {
      const parsed = JSON.parse(readFileSync(json, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && Array.isArray(parsed.cases)) doc = parsed;
      else problems.push('its report has no list of cases');
    } catch (e) {
      problems.push(`its report is not JSON (${e.message})`);
    }
  }
  let skips = 0;
  const none = Boolean(doc && !doc.cases.length);
  if (doc) {
    const n = (o) => doc.cases.filter((c) => c && c.outcome === o).length;
    const other = doc.cases.length - n('pass') - n('fail') - n('skip');
    skips = n('skip');
    if (none && !allowNone) problems.push('it reported no case');
    if (n('fail')) problems.push(`${n('fail')} case(s) failed`);
    if (other) problems.push(`${other} case(s) with another outcome`);
    if (skips && !runner) problems.push(`${skips} case(s) skipped, which is not a pass outside the evidence runner`);
  }
  // verify runs without GCG_RUN_ID, so it exits 1 on a skip; that exit is the skip itself.
  const onlySkips = doc && skips && !problems.length;
  if (r.code !== 0 && !onlySkips) problems.push(`it exited ${r.code}`);
  if (r.code === 0 && doc && doc.cases.some((c) => c.outcome !== 'pass')) problems.push('its exit code and its report disagree');
  const outcome = problems.length ? 'fail' : onlySkips ? 'skip' : 'pass';
  return { outcome, problems, doc, none };
}

const indent = (text, last) => {
  const lines = text.trimEnd().split(/\r?\n/).filter((l) => l.trim() !== '');
  return (last ? lines.slice(-last) : lines).map((l) => `      | ${l}`).join('\n');
};

function guardWhole(seconds) {
  const say = () => { for (const pid of endRunning()) console.error(`gate: ended the running member's process tree (pid ${pid})`); };
  watchdog(seconds, 'gate', 3, say);
  process.on('SIGINT', () => { console.error('gate: SIGINT; ending the process'); say(); process.exit(130); });
  process.on('SIGTERM', () => { console.error('gate: SIGTERM; ending the process'); say(); process.exit(143); });
}

async function main() {
  const started = Date.now();
  const args = parseArgs(process.argv.slice(2));
  const known = ['_', 'entry', 'out', 'cases', 'timeout'];
  const unknown = Object.keys(args).filter((k) => !known.includes(k));
  const timeout = Number(args.timeout ?? 600);
  if (unknown.length || args._.length || ['entry', 'out', 'cases', 'timeout'].some((k) => args[k] === true || Array.isArray(args[k])) || !(timeout > 0)) {
    console.error(`gate: bad usage${unknown.length ? ` (unknown option --${unknown[0]})` : ''}. See the header of scripts/gate.mjs.`);
    return 2;
  }
  guardWhole(timeout);
  const runner = underRunner();
  const fixture = !args.entry && !existsSync(DEFAULT_ENTRY);
  const entry = fixture ? FIXTURE_ENTRY : resolve(args.entry ?? DEFAULT_ENTRY);
  const out = resolve(args.out ?? (fixture ? join(ROOT, '.tmp', 'gate-fixture') : DEFAULT_OUT));
  const page = join(out, outputName(entry));
  const verifyScript = join(ROOT, 'scripts', 'verify.mjs');
  if (fixture) console.log(`gate: FIXTURE MODE: ${rel(DEFAULT_ENTRY)} does not exist yet (T06 writes it); building ${rel(FIXTURE_ENTRY)} instead. This run is not evidence about the product.`);

  const cases = [];
  let environment = { node: process.version, platform: process.platform, gate_mode: fixture ? 'fixture' : 'product' };
  const report = (id, outcome, seconds, note, qualifications = []) => {
    cases.push({ id, outcome, subject: SUBJECT[id], qualifications });
    console.log(`${outcome.toUpperCase()}  ${id}  ${seconds} s  ${note}`);
    for (const q of qualifications) console.log(`      ${outcome === 'skip' ? 'skipped' : 'qualified'}: ${q}`);
    return outcome !== 'fail';
  };
  const last = (r) => r.out.trim().split(/\r?\n/).pop() ?? '';

  const steps = [
    async () => {
      const r = await run(['scripts/plans-check.mjs', '--unowned'], STEP_TIMEOUT_S.plans);
      console.log(indent(r.out, TAIL));
      return report('gate.plans', r.code === 0 && !r.timedOut ? 'pass' : 'fail', r.seconds, `plans-check --unowned exited ${r.code}: ${last(r)}`);
    },
    async () => {
      const r = await run(['scripts/lib/imports.mjs'], STEP_TIMEOUT_S.imports);
      console.log(indent(r.out, TAIL));
      return report('gate.imports', r.code === 0 && !r.timedOut ? 'pass' : 'fail', r.seconds, `import rules exited ${r.code}: ${last(r)}`);
    },
    async () => {
      const r = await run(['--test', 'tests/unit/**/*.test.mjs'], STEP_TIMEOUT_S.tests);
      const s = testSummary(r.out);
      const problems = testsVerdict(r.timedOut ? null : r.code, s);
      console.log(indent(r.out, TAIL));
      return report('gate.tests', problems.length ? 'fail' : 'pass', r.seconds, `${s.tests ?? '?'} tests, ${s.pass ?? '?'} passed, ${s.fail ?? '?'} failed, ${s.skipped ?? '?'} skipped, ${s.todo ?? '?'} todo, ${s.cancelled ?? '?'} cancelled${problems.length ? `; not passed: ${problems.join(', ')}` : ''}`);
    },
    async () => {
      rmSync(page, { force: true });
      const buildArgs = ['scripts/build.mjs', ...(fixture || args.entry ? ['--entry', entry] : []), ...(fixture || args.out ? ['--out', out] : [])];
      const r = await run(buildArgs, STEP_TIMEOUT_S.build);
      console.log(indent(r.out, TAIL));
      const built = r.code === 0 && !r.timedOut && existsSync(page);
      return report('gate.build', built ? 'pass' : 'fail', r.seconds, `build exited ${r.code}: ${last(r)}${r.code === 0 && !built ? `; but ${rel(page)} was not written` : ''}`, built && fixture ? [FIXTURE_NOTE] : []);
    },
    async () => {
      const work = join(ROOT, '.tmp', 'gate', `${process.pid}-${Date.now()}-${randomBytes(4).toString('hex')}`);
      mkdirSync(work, { recursive: true });
      const json = join(work, 'verify.json');
      try {
        const r = await run([verifyScript, '--file', page, '--report', json, ...(fixture ? ['--allow-none'] : []), ...(args.cases ? ['--cases', resolve(args.cases)] : [])], STEP_TIMEOUT_S.verify);
        console.log(indent(r.out));
        const { outcome, problems, doc, none } = verifyVerdict(r, json, { runner, allowNone: fixture });
        if (doc) {
          for (const c of doc.cases) cases.push(c);
          environment = { ...environment, ...(doc.environment ?? {}) };
        }
        const count = doc ? `${doc.cases.length} cases, ${doc.cases.filter((c) => c.outcome === 'pass').length} passed, ${doc.cases.filter((c) => c.outcome === 'skip').length} skipped` : 'no cases read';
        const quals = outcome === 'skip' ? [SKIP_NOTE] : outcome === 'pass' ? [...(fixture ? [FIXTURE_NOTE] : []), ...(none ? [NO_CASE_NOTE] : [])] : [];
        return report('gate.verify', outcome, r.seconds, `verify exited ${r.code}: ${count}${problems.length ? `; not passed: ${problems.join(', ')}` : ''}`, quals);
      } finally {
        rmSync(work, { recursive: true, force: true });
      }
    },
  ];

  let stoppedAt = null;
  for (let i = 0; i < steps.length; i++) {
    if (!(await steps[i]())) { stoppedAt = i; break; }
  }
  const notRun = stoppedAt === null ? [] : MEMBERS.slice(stoppedAt + 1);
  for (const id of notRun) {
    cases.push({ id, outcome: 'fail', subject: SUBJECT[id] });
    console.log(`NOT RUN  ${id}  (the gate stopped at ${MEMBERS[stoppedAt]})`);
  }
  const order = (c) => (MEMBERS.includes(c.id) ? MEMBERS.indexOf(c.id) : MEMBERS.length);
  cases.sort((a, b) => order(a) - order(b));
  const written = writeResult(cases, environment);
  if (written) console.log(`gate: result file written (${cases.length} cases)`);
  const total = ((Date.now() - started) / 1000).toFixed(1);
  if (stoppedAt === null) {
    const skipped = cases.some((c) => c.outcome === 'skip');
    console.log(skipped
      ? `gate: NOT PASSED: verify skipped cases; reported to the evidence runner as skipped (total ${total} s)`
      : `gate: PASSED: all ${MEMBERS.length} members passed in ${total} s; page ${rel(page)}${fixture ? ' (FIXTURE MODE: not the product)' : ''}`);
    return 0;
  }
  console.log(`gate: NOT PASSED: stopped at ${MEMBERS[stoppedAt]}${notRun.length ? `; not run: ${notRun.join(', ')}` : ''} (total ${total} s)`);
  return 1;
}

if (isMain(import.meta.url)) process.exit(await main());
