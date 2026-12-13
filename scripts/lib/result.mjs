// result: the evidence harness's gcg-result/1 document, written when GCG_RESULT is set (or
// to any path asked for). Owner: T00 (plans/T00-foundation.md, M2). The reference for the
// form is scripts/gcg-evidence.mjs (search "gcg-result/1"). Adapted from
// Synthwave_Fractal_Viewer_E scripts/lib/result.mjs.
//
// USAGE:  import { resultDocument, writeResult, writeDocument, problemsWith, underRunner } from './lib/result.mjs';
//         writeResult(cases, environment)  writes to the path in GCG_RESULT, if it is set;
//                                          returns the path written, or null
//         writeDocument(path, cases, environment)  the same document to a path of your choice
//           cases: [{ id, outcome: 'pass'|'fail'|'skip', subject?: 'source'|'harness'|'artifact',
//                     qualifications?: [text], attempts?: [{ outcome: 'pass'|'fail', note? }],
//                     ...anything else }]
//             Only id, outcome, subject, qualifications and attempts are written; other keys
//             (a detail for the printed output) are left out.
//           environment: { name: text }   values are written as strings
//         resultDocument(cases, environment)  the document, without writing it
//         problemsWith(doc)  what would make the harness refuse the document, or rewrite a
//                            qualification (text shaped like a path): a list, empty when none
//         underRunner()      true when this process is the one the evidence runner started
//                            (GCG_RUN_ID and GCG_RESULT both set)
// OUTPUT: the file only, JSON with LF line endings.
// EXIT:   never exits; a write throws on a malformed document, before writing.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export const CASE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const SUBJECTS = ['source', 'harness', 'artifact'];
const OUTCOMES = ['pass', 'fail', 'skip'];
// A drive letter, a file: address, or two path separators around names: what the
// harness would rewrite as a path.
const PATHLIKE = /[A-Za-z]:[\\/]|file:[\\/]|[\w.-]+[\\/][\w.-]+[\\/]|(^|\s)[\\/][\w.-]+[\\/]/i;

export const underRunner = () => Boolean(process.env.GCG_RUN_ID) && Boolean(process.env.GCG_RESULT);

export function resultDocument(cases, environment = {}) {
  return {
    schema: 'gcg-result/1',
    environment: Object.fromEntries(Object.entries(environment).map(([k, v]) => [k, String(v)])),
    cases: cases.map((c) => ({
      id: c.id,
      outcome: c.outcome,
      ...(c.subject === undefined ? {} : { subject: c.subject }),
      qualifications: [...(c.qualifications ?? [])],
      ...(c.attempts === undefined ? {} : { attempts: c.attempts.map((a) => (a.note === undefined ? { outcome: a.outcome } : { outcome: a.outcome, note: a.note })) }),
    })),
  };
}

export function problemsWith(doc) {
  const p = [];
  if (doc.schema !== 'gcg-result/1') p.push('schema');
  if (!doc.environment || typeof doc.environment !== 'object') p.push('no environment');
  if (!Array.isArray(doc.cases)) p.push('no cases');
  for (const [k, v] of Object.entries(doc.environment ?? {})) if (!CASE_ID.test(k) || typeof v !== 'string') p.push(`environment ${k}`);
  const seen = new Set();
  for (const c of doc.cases ?? []) {
    if (typeof c.id !== 'string' || !CASE_ID.test(c.id) || seen.has(c.id)) p.push(`case id ${c.id}`);
    seen.add(c.id);
    if (!OUTCOMES.includes(c.outcome)) p.push(`outcome of ${c.id}`);
    if (c.subject !== undefined && !SUBJECTS.includes(c.subject)) p.push(`subject of ${c.id}`);
    if (!Array.isArray(c.qualifications) || c.qualifications.some((q) => typeof q !== 'string')) p.push(`qualifications of ${c.id}`);
    else if (c.qualifications.some((q) => PATHLIKE.test(q))) p.push(`a qualification of ${c.id} is shaped like a path`);
    if (c.attempts !== undefined && (!Array.isArray(c.attempts) || c.attempts.some((a) => !['pass', 'fail'].includes(a?.outcome)))) p.push(`attempts of ${c.id}`);
  }
  return p;
}

export function writeDocument(target, cases, environment) {
  const doc = resultDocument(cases, environment);
  const problems = problemsWith(doc);
  if (problems.length) throw new Error(`the result document is malformed: ${problems.join(', ')}`);
  const path = resolve(target);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(doc, null, 2) + '\n');
  return path;
}

export function writeResult(cases, environment) {
  const target = process.env.GCG_RESULT;
  if (!target) return null;
  return writeDocument(target, cases, environment);
}
