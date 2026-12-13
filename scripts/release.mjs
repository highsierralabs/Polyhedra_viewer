// release: the release file is the built file. Owner: T00 (plans/T00-foundation.md, M2);
// run by T08. architecture.md §6 ("Release checks outside the gate"). Adapted from
// Synthwave_Fractal_Viewer_E scripts/release.mjs.
//
// USAGE:   node scripts/release.mjs copy    dist/polyhedra-viewer.html -> docs/release/
//          node scripts/release.mjs check   the two files are the same bytes
//          (npm run release:copy, npm run release:check)
// OUTPUT:  "release: copied <n> bytes to <file>, sha256 <hex>" or
//          "release: the release file is the built file (<n> bytes, sha256 <hex>)" or
//          "release: FAILED: <why>".
// EXIT:    0 done or the same; 1 a file is missing or they differ; 2 bad usage.

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { PRODUCT, PRODUCT_NAME } from './build.mjs';
import { ROOT, isMain, rel } from './lib/cli.mjs';

export const RELEASE = join(ROOT, 'docs', 'release', PRODUCT_NAME);
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

function main(argv) {
  const [command, ...rest] = argv;
  if (rest.length || !['copy', 'check'].includes(command)) {
    console.error('usage: node scripts/release.mjs copy|check');
    return 2;
  }
  if (!existsSync(PRODUCT)) {
    console.log(`release: FAILED: ${rel(PRODUCT)} is missing (npm run build writes it)`);
    return 1;
  }
  const built = readFileSync(PRODUCT);
  if (command === 'copy') {
    mkdirSync(dirname(RELEASE), { recursive: true });
    copyFileSync(PRODUCT, RELEASE);
    console.log(`release: copied ${built.length} bytes to ${rel(RELEASE)}, sha256 ${sha(built)}`);
    return 0;
  }
  if (!existsSync(RELEASE)) {
    console.log(`release: FAILED: ${rel(RELEASE)} is missing (npm run release:copy writes it)`);
    return 1;
  }
  const released = readFileSync(RELEASE);
  if (!built.equals(released)) {
    console.log(`release: FAILED: ${rel(RELEASE)} (${released.length} bytes, sha256 ${sha(released)}) is not ${rel(PRODUCT)} (${built.length} bytes, sha256 ${sha(built)})`);
    return 1;
  }
  console.log(`release: the release file is the built file (${built.length} bytes, sha256 ${sha(built)})`);
  return 0;
}

if (isMain(import.meta.url)) process.exit(main(process.argv.slice(2)));
