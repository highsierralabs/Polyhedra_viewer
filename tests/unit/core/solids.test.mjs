// Unit tests of src/core/solids.js: the thirteen solids as planes, offsets and a layer
// (architecture.md §3). Owner: T00-build. The expected counts are the known ones of each
// solid: its corners, its visible creases (straight edges of its outer surface, ridges and
// valleys), its flat wall pieces, and for the convex solids the faces of each kind.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EDGE_ID_STRIDE, MAX_PLANES, SOLIDS } from '../../../src/contracts.js';
import { creaseTexture, edgeId, isInside, solidData, solidWalls } from '../../../src/core/solids.js';

const PHI = (1 + Math.sqrt(5)) / 2;
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

// planes, layer, corners on the circumsphere, creases, wall pieces
const KNOWN = {
  tetra: [4, 0, 4, 6, 4], cube: [6, 0, 8, 12, 6], octa: [8, 0, 6, 12, 8], dodeca: [12, 0, 20, 30, 12], icosa: [20, 0, 12, 30, 20],
  cubocta: [14, 0, 12, 24, 14], icosid: [32, 0, 30, 60, 32], trunci: [32, 0, 60, 90, 32], rhombc: [26, 0, 24, 48, 26],
  ssd: [12, 1, 12, 30, 60], gd: [12, 2, 12, 90, 60], gsd: [12, 3, 20, 30, 60], gi: [20, 6, 12, 210, 180],
};

test('every solid of the list has its known planes, layer, corners, creases and wall pieces', () => {
  assert.equal(SOLIDS.length, 13);
  for (const { id } of SOLIDS) {
    const d = solidData(id);
    const [planes, layer, corners, creases, pieces] = KNOWN[id];
    assert.equal(d.normals.length, planes, `${id} planes`);
    assert.ok(planes <= MAX_PLANES);
    assert.equal(d.layer, layer, `${id} layer`);
    assert.equal(d.hull.length, corners, `${id} corners on the circumsphere`);
    assert.equal(d.creases.length, creases, `${id} creases`);
    assert.equal(solidWalls(id).doors.length, pieces, `${id} wall pieces`);
    assert.equal(d.edges.length, d.creases.length);
    for (const [i, j] of d.edges) assert.ok(i !== j && d.vertices[i] && d.vertices[j]);
  }
});

test('circumradius 1, unit normals, positive offsets, the lowest corner at bottom', () => {
  for (const { id } of SOLIDS) {
    const d = solidData(id);
    assert.ok(Math.abs(Math.max(...d.vertices.map(len)) - 1) < 1e-9, id);
    for (const p of d.hull) assert.ok(Math.abs(len(p) - 1) < 1e-9, id);
    for (const n of d.normals) assert.ok(Math.abs(len(n) - 1) < 1e-12, id);
    for (const h of d.offsets) assert.ok(h > 0 && h < 1, id);
    assert.equal(d.inradius, Math.min(...d.offsets));
    assert.equal(d.bottom, Math.min(...d.vertices.map((v) => v[1])));
  }
});

test('the convex solids have every edge the same length, at the known value for circumradius 1', () => {
  // edge / circumradius: tetrahedron sqrt(8/3), cube 2/sqrt(3), octahedron sqrt(2),
  // dodecahedron 4/(sqrt(3)(1+sqrt(5))), icosahedron 1/sin(2 pi / 5), cuboctahedron 1,
  // icosidodecahedron 1/phi, truncated icosahedron 2/sqrt(9 phi + 10)... from its coordinates,
  // rhombicuboctahedron 2/sqrt(5 + 2 sqrt(2)).
  const want = {
    tetra: Math.sqrt(8 / 3), cube: 2 / Math.sqrt(3), octa: Math.SQRT2, dodeca: 4 / (Math.sqrt(3) * (1 + Math.sqrt(5))),
    icosa: 1 / Math.sin((2 * Math.PI) / 5), cubocta: 1, icosid: 1 / PHI, trunci: 2 / Math.sqrt(1 + 9 * PHI * PHI), rhombc: 2 / Math.sqrt(5 + 2 * Math.SQRT2),
  };
  for (const [id, e] of Object.entries(want)) {
    const d = solidData(id);
    for (const c of d.creases) assert.ok(Math.abs(c.len - e) < 1e-9, `${id}: ${c.len} against ${e}`);
    assert.ok(Math.abs(d.edge - e) < 1e-9);
  }
});

test('the stars: their long creases are the known edges, shared as the solids share them', () => {
  const longest = (id) => Math.max(...solidData(id).creases.map((c) => c.len));
  // the great dodecahedron's ridges are the icosahedron's edges (same twelve corners)
  assert.ok(Math.abs(longest('gd') - solidData('icosa').edge) < 1e-9);
  // the small stellated dodecahedron and the great icosahedron share their edges
  assert.ok(Math.abs(longest('gi') - longest('ssd')) < 1e-9);
  // the small stellated dodecahedron's edge for circumradius 1: its corners are an icosahedron's,
  // and an edge joins corners at the icosahedron's second distance: edge phi times the icosahedron's
  assert.ok(Math.abs(longest('ssd') - PHI * solidData('icosa').edge) < 1e-9);
  // the great stellated dodecahedron's edge joins dodecahedron corners: phi squared times its edge
  assert.ok(Math.abs(longest('gsd') - PHI * PHI * solidData('dodeca').edge) < 1e-9);
});

test('inside: the centre of every solid; the outside of its corners; star-shaped about the centre', () => {
  for (const { id } of SOLIDS) {
    const d = solidData(id);
    assert.equal(isInside(d, [0, 0, 0]), true, id);
    for (const v of d.hull) assert.equal(isInside(d, v.map((x) => x * 1.01)), false, id);
    // along rays from the centre, once outside stays outside
    for (let i = 0; i < 200; i++) {
      const y = 1 - (2 * (i + 0.5)) / 200;
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.399963;
      const u = [r * Math.cos(a), y, r * Math.sin(a)];
      let out = false;
      for (let t = 0.01; t <= 1.2; t += 0.01) {
        const ins = isInside(d, u.map((x) => x * t));
        if (out) assert.equal(ins, false, `${id}: re-entered along a ray`);
        if (!ins) out = true;
      }
      assert.equal(out, true, id);
    }
  }
});

test('the pose: stars on a corner, convex solids on a face or a corner as before', () => {
  const down = (id) => solidData(id).pose;
  for (const id of ['ssd', 'gd', 'gsd', 'gi', 'octa', 'icosa']) assert.equal(down(id), 'vertex', id);
  for (const id of ['tetra', 'cube', 'dodeca', 'cubocta', 'icosid', 'trunci', 'rhombc']) {
    const d = solidData(id);
    assert.equal(d.pose, 'face', id);
    const f = d.normals.findIndex((n) => n[1] < -1 + 1e-9);
    assert.ok(f >= 0, `${id} has a face straight down`);
    assert.ok(Math.abs(d.offsets[f] - d.inradius) < 1e-9, `${id} rests on its largest face`);
  }
});

test('edge ids and the crease texture', () => {
  assert.equal(edgeId(3, 1), 1 * EDGE_ID_STRIDE + 3);
  for (const { id } of SOLIDS) {
    const d = solidData(id);
    const ids = new Set(d.creases.map((c) => c.id));
    assert.equal(ids.size, d.creases.length, `${id}: ids are distinct`);
    for (const c of d.creases) assert.ok(c.id < 2048);
    const t = creaseTexture(d, MAX_PLANES);
    assert.equal(t.length, MAX_PLANES * MAX_PLANES * 4);
    for (const c of d.creases) {
      const o = (c.lo * MAX_PLANES + c.hi) * 4 + c.k * 2;
      assert.ok(Math.abs(t[o] - c.s0) < 1e-5 && Math.abs(t[o + 1] - c.s1) < 1e-5);
      // the crease's ends are on both its planes
      for (const p of [c.a, c.b]) {
        assert.ok(Math.abs(dot(d.normals[c.lo], p) - d.offsets[c.lo]) < 1e-9);
        assert.ok(Math.abs(dot(d.normals[c.hi], p) - d.offsets[c.hi]) < 1e-9);
      }
      assert.ok(Math.abs(len(sub(c.a, c.b)) - c.len) < 1e-9);
    }
  }
});

test('the walls: doors sit on a wall, away from its creases; density and frame share', () => {
  for (const { id } of SOLIDS) {
    const d = solidData(id);
    const w = solidWalls(id);
    assert.ok(w.area > 3 && w.area < 13, `${id} area ${w.area}`);
    assert.ok(w.density > 3 && w.density < 25, `${id} density ${w.density}`);
    assert.ok(w.frameShare > 0.05 && w.frameShare < 0.7, `${id} frame share ${w.frameShare}`);
    for (const door of w.doors) {
      assert.ok(Math.abs(dot(door.n, door.c) - d.offsets[door.f]) < 1e-9, `${id}: door on its plane`);
      assert.ok(door.r > 0.03, `${id}: door ${door.r} from a crease`);
      // just inside the door is inside the solid; just outside is not
      assert.equal(isInside(d, door.c.map((x, i) => x - door.n[i] * 1e-4)), true, id);
      assert.equal(isInside(d, door.c.map((x, i) => x + door.n[i] * 1e-4)), false, id);
    }
  }
});

test('an unknown id throws', () => {
  assert.throws(() => solidData('sphere'), /unknown solid/);
});

test('R3: the five Platonic solids keep the edge ids of Platonic Solids Viewer (lo * 20 + hi)', () => {
  for (const id of ['tetra', 'cube', 'octa', 'dodeca', 'icosa']) {
    for (const c of solidData(id).creases) assert.equal(c.id, c.lo * 20 + c.hi, `${id} ${c.lo},${c.hi}`);
  }
  // a solid of more than 20 planes needs the wider stride, and its ids stay distinct
  for (const c of solidData('icosid').creases) assert.equal(c.id, c.lo * 32 + c.hi + 1024 * c.k);
});
