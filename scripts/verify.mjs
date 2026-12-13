// verify: the browser-case runner. Owner: T00 (plans/T00-foundation.md, M2); the cases are
// T06's (tests/browser/cases/*.case.mjs). architecture.md §6 is their specification.
// Adapted from Synthwave_Fractal_Viewer_E scripts/verify.mjs.
//
// PURPOSE: Loads every case module, launches each engine a selected case names once
//          (Chromium on the GPU; Firefox and WebKit headless at a small fixed window),
//          runs the cases one after another in a fresh browser context each, prints one
//          line a case and writes the evidence harness's result document. Nothing is
//          retried.
//
//          A case module (tests/browser/cases/<id>.case.mjs; a file starting with "_" is a
//          shared helper, not a case) exports:
//            id           plain word ([a-z0-9-]+), e.g. 'solids-draw'
//            requirement  'R1'..'R10'
//            engines      a list from 'chromium', 'firefox', 'webkit', and 'file' for a case
//                         that reads the built file and needs no browser
//            description  what it does and its margins: a margin a case always compares
//                         with is its method and is said here, not as a qualification
//            run(ctx)     async; returns { pass: boolean, detail?: object,
//                         qualifications?: string[] } or { skip: 'what was missing' };
//                         a throw is a fail
//            timeoutMs    optional, default 60000
//          The result's case id is '<engine>.<id>' ('file.<id>' for engine 'file').
//
//          ctx, for each run:
//            engine, file (the page's path), url (its file:// address),
//            viewport ({ width, height }: 1280x720 in Chromium, 640x360 in Firefox and
//              WebKit), browser (null for 'file'), rendererClass ('hardware', 'software',
//              'none' or 'unknown', from Chromium's renderer string),
//            context()            the case's default context at that viewport, created on
//                                 first use
//            newContext(options)  another context of the same browser (closed after the case)
//            open(options)        openPage(context(), url, options) from tests/browser/lib
//            launch(args, options) another browser of the same engine with extra switches
//                                 (options as launchEngine's: firefoxUserPrefs, mode); its
//                                 contexts and it are closed after the case
//            lib                  every helper of tests/browser/lib/index.mjs
//          A case that cannot reach what it needs returns { skip }. An engine that does not
//          start makes each of its cases a skip with the qualification "<engine> could not
//          be started".
// USAGE:   node scripts/verify.mjs [--file <html>] [--engine chromium|firefox|webkit|all]
//                                  [--only <case id, engine or kind>] [--cases <folder>]
//                                  [--report <json>] [--list] [--allow-none]
//            --file    default dist/polyhedra-viewer.html
//            --engine  default all
//            --only    'chromium.solids-draw', 'webkit', or 'solids-draw'
//            --cases   default tests/browser/cases (a scratch folder for trying the runner)
//            --report  write the gcg-result/1 document to this path as well
//            --list    print the selected cases and their descriptions, run nothing
//            --allow-none  no case module at all is not a failure (the gate's fixture mode,
//                      before T06 writes the cases); without it, no case exits 1
//          With GCG_RESULT set, writes the document there too (scripts/lib/result.mjs).
//          Every case has the subject "artifact"; the environment holds node, platform,
//          each engine's version, Chromium's renderer string and renderer_class.
// OUTPUT:  "PASS|FAIL|SKIP  <id>  <seconds> s  <detail>" a case, "      qualified: <text>"
//          under a qualified pass, "      skipped: <text>" under a skip, then
//          "verify: <n> cases, <n> passed, <n> failed, <n> skipped in <s> s".
// EXIT:    0 every selected case passed (or, only when this process is the one the
//          evidence runner started, i.e. GCG_RUN_ID and GCG_RESULT are both set, some were
//          skipped and none failed; or no case exists and --allow-none was given); 1 a case
//          failed or was skipped, or there is no case; 2 bad usage, a missing file, a
//          malformed case module or a selection that matches no case; 3 the hard timeout
//          ran out.

import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PRODUCT } from './build.mjs';
import { ENGINES, closeBrowser, guard, launchEngine, rendererClass, rendererString } from './lib/browser.mjs';
import { ROOT, isMain, parseArgs, rel, watchdog } from './lib/cli.mjs';
import { underRunner, writeDocument, writeResult } from './lib/result.mjs';
import * as lib from '../tests/browser/lib/index.mjs';

export const CASES_DIR = join(ROOT, 'tests', 'browser', 'cases');
export const VIEWPORTS = { chromium: { width: 1280, height: 720 }, firefox: { width: 640, height: 360 }, webkit: { width: 640, height: 360 } };
const KNOWN_ENGINES = [...ENGINES, 'file'];
const DEFAULT_TIMEOUT_MS = 60000;
const HARD_TIMEOUT_S = 540;

class Usage extends Error {}

/** Every case module in dir, checked; throws Usage on a malformed one. */
export async function loadCases(dir) {
  if (!existsSync(dir)) return [];
  const names = readdirSync(dir).filter((n) => n.endsWith('.case.mjs') && !n.startsWith('_')).sort();
  const cases = [];
  for (const name of names) {
    const m = await import(pathToFileURL(join(dir, name)).href);
    const where = `${rel(join(dir, name))}`;
    if (typeof m.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(m.id)) throw new Usage(`${where}: id must be a plain word of a-z, 0-9 and dashes`);
    if (typeof m.requirement !== 'string' || !/^R\d+$/.test(m.requirement)) throw new Usage(`${where}: requirement must be like "R5"`);
    if (!Array.isArray(m.engines) || !m.engines.length || m.engines.some((e) => !KNOWN_ENGINES.includes(e))) throw new Usage(`${where}: engines must be a list from ${KNOWN_ENGINES.join(', ')}`);
    if (typeof m.description !== 'string' || !m.description.trim()) throw new Usage(`${where}: description is missing`);
    if (typeof m.run !== 'function') throw new Usage(`${where}: run is not a function`);
    if (cases.some((c) => c.id === m.id)) throw new Usage(`${where}: the id "${m.id}" is used twice`);
    cases.push({ id: m.id, requirement: m.requirement, engines: m.engines, description: m.description, run: m.run, timeoutMs: m.timeoutMs ?? DEFAULT_TIMEOUT_MS, source: where });
  }
  return cases;
}

const caseId = (engine, id) => `${engine}.${id}`;

async function main() {
  const started = Date.now();
  const args = parseArgs(process.argv.slice(2), { flags: ['list', 'allow-none'] });
  const unknown = Object.keys(args).filter((k) => !['_', 'file', 'engine', 'only', 'cases', 'list', 'report', 'allow-none'].includes(k));
  const engineArg = args.engine ?? 'all';
  if (unknown.length || args._.length || [args.file, args.engine, args.only, args.cases, args.report].some((v) => v === true || Array.isArray(v))
    || !(engineArg === 'all' || ENGINES.includes(engineArg))) {
    throw new Usage(`bad usage${unknown.length ? ` (unknown option --${unknown[0]})` : ''}. See the header of scripts/verify.mjs.`);
  }
  const environment = { node: process.version, platform: process.platform };
  const results = [];
  const writeAll = () => {
    writeResult(results, environment);
    if (args.report) writeDocument(args.report, results, environment);
  };
  const casesDir = resolve(args.cases ?? CASES_DIR);
  const cases = await loadCases(casesDir);
  if (!cases.length) {
    writeAll();
    console.log(`verify: no case in ${rel(casesDir)} (T06 writes them); nothing was checked`);
    return args['allow-none'] ? 0 : 1;
  }
  const runs = cases.flatMap((c) => c.engines.filter((e) => engineArg === 'all' || e === engineArg).map((engine) => ({ ...c, engine, cid: caseId(engine, c.id) })));
  const only = args.only;
  const selected = runs.filter((r) => !only || r.cid === only || r.engine === only || r.id === only);
  if (!selected.length) throw new Usage(`--only ${only ?? '(none)'} matches no case`);

  if (args.list) {
    for (const r of selected) console.log(`${r.cid}  (${r.requirement})  ${r.description}`);
    return 0;
  }

  const file = resolve(args.file ?? PRODUCT);
  if (!existsSync(file)) throw new Usage(`${rel(file)} is missing (npm run build writes it)`);
  const url = pathToFileURL(file).href;

  watchdog(HARD_TIMEOUT_S, 'verify', 3);
  const report = (r, outcome, seconds, detail, qualifications = []) => {
    results.push({ id: r.cid, outcome, subject: 'artifact', qualifications });
    console.log(`${outcome.toUpperCase()}  ${r.cid}  ${seconds} s  ${JSON.stringify(detail ?? {})}`);
    for (const q of qualifications) console.log(`      ${outcome === 'skip' ? 'skipped' : 'qualified'}: ${q}`);
  };

  for (const engine of KNOWN_ENGINES) {
    const mine = selected.filter((r) => r.engine === engine);
    if (!mine.length) continue;
    let browser = null;
    let launchError = null;
    let klass = 'unknown';
    if (engine !== 'file') {
      try {
        browser = await launchEngine(engine);
        environment[`${engine}_version`] = browser.version();
        const probe = await browser.newContext();
        try {
          const text = await guard(rendererString(await probe.newPage()), 15000, 'reading the renderer string');
          klass = rendererClass(engine, text);
          if (engine === 'chromium') {
            environment.chromium_renderer = text;
            environment.renderer_class = klass;
          }
        } finally {
          await probe.close().catch(() => {});
        }
      } catch (e) {
        launchError = String(e?.message ?? e).split('\n')[0];
        await closeBrowser(browser);
        browser = null;
      }
    }
    for (const r of mine) {
      const t0 = Date.now();
      const secs = () => ((Date.now() - t0) / 1000).toFixed(1);
      if (engine !== 'file' && !browser) {
        report(r, 'skip', secs(), { error: launchError }, [`${engine} could not be started`]);
        continue;
      }
      const contexts = [];
      const extras = [];
      const viewport = VIEWPORTS[engine] ?? null;
      let defaultContext = null;
      const ctx = {
        engine,
        file,
        url,
        viewport,
        browser,
        rendererClass: klass,
        lib,
        async newContext(options = {}) {
          const c = await browser.newContext({ viewport, deviceScaleFactor: 1, ...options });
          contexts.push(c);
          return c;
        },
        async context() {
          defaultContext ??= await ctx.newContext();
          return defaultContext;
        },
        async open(options) {
          return lib.openPage(await ctx.context(), url, options);
        },
        async launch(extraArgs = [], options = {}) {
          const b = await launchEngine(engine, { ...options, args: extraArgs });
          extras.push(b);
          return b;
        },
      };
      const cleanup = async () => {
        for (const c of contexts) await c.close().catch(() => {});
        for (const b of extras) await closeBrowser(b);
      };
      try {
        const out = await guard(Promise.resolve().then(() => r.run(ctx)), r.timeoutMs, r.cid, cleanup);
        if (out && typeof out.skip === 'string') report(r, 'skip', secs(), out.detail, [out.skip]);
        else if (out && typeof out.pass === 'boolean') report(r, out.pass ? 'pass' : 'fail', secs(), out.detail, out.pass ? out.qualifications ?? [] : []);
        else report(r, 'fail', secs(), { error: 'run() returned neither { pass } nor { skip }' });
      } catch (e) {
        report(r, 'fail', secs(), { error: String(e?.message ?? e).split('\n')[0] });
      } finally {
        await cleanup();
      }
    }
    await closeBrowser(browser);
  }

  const n = (o) => results.filter((r) => r.outcome === o).length;
  writeAll();
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`verify: ${results.length} cases, ${n('pass')} passed, ${n('fail')} failed, ${n('skip')} skipped in ${seconds} s`);
  if (n('fail')) return 1;
  if (n('skip')) {
    if (underRunner()) {
      console.log('verify: skipped cases are reported to the evidence runner as skipped');
      return 0;
    }
    console.log('verify: a skipped case is not a pass outside the evidence runner');
    return 1;
  }
  return 0;
}

if (isMain(import.meta.url)) {
  let code;
  try {
    code = await main();
  } catch (e) {
    if (!(e instanceof Usage)) throw e;
    console.error(`verify: ${e.message}`);
    code = 2;
  }
  process.exit(code);
}
