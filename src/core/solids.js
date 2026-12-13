// solids (PROTOTYPE, design 1 of Polyhedra Viewer): thirteen solids as plane sets with a
// layer. A solid is its face planes (unit normal n_i, offset h_i) and a layer k: a point is
// inside when it is outside (n.p > h) of at most k planes. k = 0 is the convex solid (the
// five Platonic and the Archimedean); k = 1, 2, 3 on the dodecahedron's twelve planes are
// the small stellated dodecahedron, the great dodecahedron and the great stellated
// dodecahedron; the great icosahedron is a layer of the icosahedron's twenty planes.
// The walls are the region's boundary; a crease is a straight piece of the boundary where
// two planes meet, found by walking every plane pair's line (creases[]).

import { EDGE_ID_STRIDE, MAX_PLANES, SOLIDS } from '../contracts.js';

const PHI = (1 + Math.sqrt(5)) / 2;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

function signs(v) {
  let out = [[]];
  for (const x of v) out = out.flatMap((p) => (x === 0 ? [[...p, 0]] : [[...p, x], [...p, -x]]));
  return out;
}
const cyc = (v) => [[v[0], v[1], v[2]], [v[2], v[0], v[1]], [v[1], v[2], v[0]]];
const allPerm = (v) => [[v[0], v[1], v[2]], [v[0], v[2], v[1]], [v[1], v[0], v[2]], [v[1], v[2], v[0]], [v[2], v[0], v[1]], [v[2], v[1], v[0]]];
function points(groups) {
  const out = [];
  for (const [v, even] of groups) {
    for (const p of (even ? cyc(v) : allPerm(v))) for (const s of signs(p)) {
      if (!out.some((q) => len(sub(q, s)) < 1e-9)) out.push(s);
    }
  }
  return out;
}

const DODECA_N = () => { const n = []; for (const a of [1, -1]) for (const b of [1, -1]) n.push(...cyc([0, a, b * PHI])); return n.map(unit); };
const ICOSA_N = () => { const n = signs([1, 1, 1]); for (const a of [1, -1]) for (const b of [1, -1]) n.push(...cyc([0, a / PHI, b * PHI])); return n.map(unit); };

/** Face planes of the convex hull of points: [{ n, h }]. */
function hull(pts) {
  const planes = [];
  for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++) for (let c = b + 1; c < pts.length; c++) {
    let n = cross(sub(pts[b], pts[a]), sub(pts[c], pts[a]));
    if (len(n) < 1e-9) continue;
    n = unit(n);
    let h = dot(n, pts[a]);
    if (h < 0) { n = mul(n, -1); h = -h; }
    if (pts.some((p) => dot(n, p) > h + 1e-7)) continue;
    if (planes.some((q) => len(sub(q.n, n)) < 1e-6)) continue;
    planes.push({ n, h });
  }
  return planes;
}

function defOf(id) {
  const eq = (normals, layer) => ({ normals, offsets: normals.map(() => 1), layer });
  const fromHull = (pts) => { const p = hull(pts); return { normals: p.map((x) => x.n), offsets: p.map((x) => x.h), layer: 0 }; };
  switch (id) {
    case 'tetra': return eq([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map(unit), 0);
    case 'cube': return eq([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], 0);
    case 'octa': return eq(signs([1, 1, 1]).map(unit), 0);
    case 'dodeca': return eq(DODECA_N(), 0);
    case 'icosa': return eq(ICOSA_N(), 0);
    case 'cubocta': return fromHull(points([[[1, 1, 0], false]]));
    case 'icosid': return fromHull(points([[[0, 0, PHI], false], [[0.5, PHI / 2, PHI * PHI / 2], true]]));
    case 'trunci': return fromHull(points([[[0, 1, 3 * PHI], true], [[1, 2 + PHI, 2 * PHI], true], [[PHI, 2, 2 * PHI + 1], true]]));
    case 'rhombc': return fromHull(points([[[1, 1, 1 + Math.SQRT2], false]]));
    case 'ssd': return eq(DODECA_N(), 1);
    case 'gd': return eq(DODECA_N(), 2);
    case 'gsd': return eq(DODECA_N(), 3);
    case 'gi': return eq(ICOSA_N(), STAR_GI_LAYER);
    default: throw new Error(`unknown solid "${id}"`);
  }
}
export const STAR_GI_LAYER = 6;

const POSE = { octa: 'vertex', icosa: 'vertex', ssd: 'vertex', gd: 'vertex', gsd: 'vertex', gi: 'vertex' };

function outside(normals, offsets, p, eps = 1e-7) {
  let c = 0;
  for (let i = 0; i < normals.length; i++) if (dot(normals[i], p) > offsets[i] + eps) c++;
  return c;
}

function meet(n1, n2, n3, h1, h2, h3) {
  const c23 = cross(n2, n3);
  const det = dot(n1, c23);
  if (Math.abs(det) < 1e-9) return null;
  const c31 = cross(n3, n1);
  const c12 = cross(n1, n2);
  return [0, 1, 2].map((k) => (h1 * c23[k] + h2 * c31[k] + h3 * c12[k]) / det);
}

function closureVertices(normals, offsets, layer) {
  const out = [];
  const N = normals.length;
  for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) for (let c = b + 1; c < N; c++) {
    const p = meet(normals[a], normals[b], normals[c], offsets[a], offsets[b], offsets[c]);
    if (!p || len(p) > 50) continue;
    if (outside(normals, offsets, p) > layer) continue;
    if (out.some((v) => len(sub(v, p)) < 1e-7)) continue;
    out.push(p);
  }
  return out;
}

/** The line of planes a and b: foot of the origin m and unit direction e. */
export function pairLine(normals, offsets, a, b) {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const nl = normals[lo];
  const nh = normals[hi];
  const c = dot(nl, nh);
  const k = 1 - c * c;
  const al = (offsets[lo] - c * offsets[hi]) / k;
  const ah = (offsets[hi] - c * offsets[lo]) / k;
  return { m: add(mul(nl, al), mul(nh, ah)), e: unit(cross(nl, nh)) };
}

function creaseAt(normals, offsets, layer, p, a, b) {
  const d = 2e-6;
  let inside = 0;
  const q = [];
  for (const s1 of [1, -1]) for (const s2 of [1, -1]) {
    const x = add(p, add(mul(normals[a], s1 * d), mul(normals[b], s2 * d)));
    const ins = outside(normals, offsets, x, 0) <= layer;
    q.push(ins);
    if (ins) inside++;
  }
  if (inside === 1 || inside === 3) return true;
  if (inside === 2) return q[0] === q[3]; // opposite quadrants: a crossing
  return false;
}

function pairCreases(normals, offsets, layer, a, b) {
  const { m, e } = pairLine(normals, offsets, a, b);
  const br = [];
  for (let j = 0; j < normals.length; j++) {
    if (j === a || j === b) continue;
    const de = dot(normals[j], e);
    if (Math.abs(de) < 1e-10) continue;
    br.push((offsets[j] - dot(normals[j], m)) / de);
  }
  br.sort((x, y) => x - y);
  const cuts = br.filter((s, i) => i === 0 || s - br[i - 1] > 1e-9);
  const pieces = [];
  for (let i = -1; i < cuts.length; i++) {
    const s0 = i < 0 ? -Infinity : cuts[i];
    const s1 = i + 1 < cuts.length ? cuts[i + 1] : Infinity;
    const mid = !Number.isFinite(s0) ? s1 - 1 : !Number.isFinite(s1) ? s0 + 1 : 0.5 * (s0 + s1);
    if (!Number.isFinite(mid)) continue;
    if (creaseAt(normals, offsets, layer, add(m, mul(e, mid)), a, b)) {
      if (!Number.isFinite(s0) || !Number.isFinite(s1)) throw new Error('an unbounded crease: the region is not bounded');
      const last = pieces[pieces.length - 1];
      if (last && Math.abs(last[1] - s0) < 1e-9) last[1] = s1;
      else pieces.push([s0, s1]);
    }
  }
  return { m, e, pieces };
}

function rotationTo(a, b) {
  const c = dot(a, b);
  if (c > 1 - 1e-12) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  let axis = cross(a, b);
  let s = len(axis);
  if (s < 1e-12) { axis = unit(Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0])); s = 0; } else axis = mul(axis, 1 / s);
  const [x, y, z] = axis;
  const t = 1 - c;
  return [
    [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
    [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
    [t * x * z - s * y, t * y * z + s * x, t * z * z + c],
  ];
}
const apply = (m, v) => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
const clean = (v) => v.map((x) => (Math.abs(x) < 1e-12 ? 0 : x));

function build(id) {
  const def = defOf(id);
  let { normals, offsets } = def;
  const layer = def.layer;
  // circumradius 1: the farthest point of the region
  let verts = closureVertices(normals, offsets, layer);
  const R = Math.max(...verts.map(len));
  offsets = offsets.map((h) => h / R);
  verts = verts.map((v) => mul(v, 1 / R));
  // pose: a vertex of the hull or the largest face (smallest offset) straight down
  let down;
  if (POSE[id] === 'vertex') {
    const far = verts.filter((v) => len(v) > 1 - 1e-6);
    down = unit(far.reduce((best, v) => (v[1] < best[1] - 1e-9 ? v : best)));
  } else {
    const hmin = Math.min(...offsets);
    down = normals.filter((n, i) => offsets[i] < hmin + 1e-9).reduce((best, n) => (n[1] < best[1] - 1e-9 ? n : best));
  }
  const rot = rotationTo(down, [0, -1, 0]);
  normals = normals.map((n) => clean(unit(apply(rot, n))));
  verts = verts.map((v) => clean(apply(rot, v)));
  const hull = verts.filter((v) => len(v) > 1 - 1e-6);
  // creases on every plane pair
  const creases = [];
  const N = normals.length;
  for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) {
    if (Math.abs(dot(normals[a], normals[b])) > 1 - 1e-9) continue;
    const { m, e, pieces } = pairCreases(normals, offsets, layer, a, b);
    pieces.forEach(([s0, s1], k) => {
      if (k > 1) throw new Error(`${id}: more than two creases on one plane pair`);
      creases.push({ lo: a, hi: b, k, s0, s1, m, e, a: add(m, mul(e, s0)), b: add(m, mul(e, s1)), len: s1 - s0, id: a * strideOf(N) + b + 1024 * k });
    });
  }
  const lens = creases.map((c) => c.len);
  const edge = lens.reduce((x, y) => x + y, 0) / lens.length;
  // the corners of the outer surface: every crease's two ends
  const vertices = [];
  const index = (p) => {
    let i = vertices.findIndex((v) => len(sub(v, p)) < 1e-7);
    if (i < 0) { i = vertices.length; vertices.push(clean(p)); }
    return i;
  };
  const edges = creases.map((c) => [index(c.a), index(c.b)]);
  const bottom = Math.min(...vertices.map((v) => v[1]));
  const inradius = Math.min(...offsets);
  return {
    id, normals, offsets, layer, inradius, edge, vertices, hull, creases, edges, pose: POSE[id] === 'vertex' ? 'vertex' : 'face', frame: layer > 0 ? STAR_FRAME : FRAME_BAND, ledScale: layer > 0 ? STAR_LED : 1,
    edgeFaces: creases.map((c) => [c.lo, c.hi]),
    edgeIds: creases.map((c) => c.id),
    bottom,
  };
}

const cache = new Map();
export function solidData(id) {
  if (!SOLIDS.some((s) => s.id === id)) throw new Error(`unknown solid "${id}"`);
  if (!cache.has(id)) cache.set(id, build(id));
  return cache.get(id);
}

/**
 * The edge id stride for a solid of n planes: 20 up to 20 planes, which keeps the ids of
 * Platonic Solids Viewer (lo * 20 + hi), so its patterns look the same here; 32 above.
 */
export function strideOf(n) { return n <= 20 ? 20 : EDGE_ID_STRIDE; }

/** The id of the edge of planes a and b (the first crease on their line) in a solid of n planes. */
export function edgeId(a, b, n = MAX_PLANES) { return Math.min(a, b) * strideOf(n) + Math.max(a, b); }

/**
 * p is inside the solid, off its walls: inside even when every plane it lies on (within
 * 1e-9) is counted as outside. A point on a convex solid's face is not inside (as before);
 * a point on one of a star's inner planes is, as the shader's count has it.
 */
export function isInside(data, p) {
  return outside(data.normals, data.offsets, p, -1e-9) <= data.layer;
}

/** The crease texture: MAX x MAX texels, texel (hi, lo) = (s0, s1) of piece 0 and of piece 1, empty (1e4, -1e4). */
export function creaseTexture(data, max) {
  const t = new Float32Array(max * max * 4);
  for (let i = 0; i < max * max; i++) t.set([1e4, -1e4, 1e4, -1e4], i * 4);
  for (const c of data.creases) {
    const o = (c.lo * max + c.hi) * 4 + c.k * 2;
    t[o] = c.s0;
    t[o + 1] = c.s1;
  }
  return t;
}

/**
 * The walls of a solid, sampled on a grid in each face plane (step in units of the
 * circumradius), cached: { area, density, frameShare, doors }.
 *   area        the wall area
 *   density     crease length per unit of wall area, each crease counted on both its walls
 *   frameShare  the share of the wall within `band` of a crease
 *   doors       one per wall piece (a connected flat piece of wall): { c, n, f, r }, c the
 *               piece's centre (the face centre n h on a convex solid, the mean of its samples
 *               on a star), n its plane's normal, f the plane's index, r the distance from c to
 *               the piece's nearest crease. The camera passes through a door's centre.
 */
export function solidWalls(id, band = solidData(id).frame, step = 0.02) {
  const key = `${id}|${band}|${step}`;
  if (wallCache.has(key)) return wallCache.get(key);
  const data = solidData(id);
  const { normals, offsets, layer, creases } = data;
  const N = normals.length;
  let area = 0;
  let inBand = 0;
  const doors = [];
  const nearest = (q, lines) => {
    let dmin = 1e9;
    for (const c of lines) {
      const s = Math.min(c.s1, Math.max(c.s0, dot(sub(q, c.m), c.e)));
      dmin = Math.min(dmin, len(sub(q, add(c.m, mul(c.e, s)))));
    }
    return dmin;
  };
  for (let f = 0; f < N; f++) {
    const n = normals[f];
    const u = unit(cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const v = cross(n, u);
    const c0 = mul(n, offsets[f]);
    const lines = creases.filter((c) => c.lo === f || c.hi === f);
    const pieces = new Map();
    for (let x = -1; x <= 1; x += step) for (let y = -1; y <= 1; y += step) {
      if (x * x + y * y > 1) continue;
      const q = add(c0, add(mul(u, x), mul(v, y)));
      let cnt = 0;
      let sig = '';
      for (let j = 0; j < N; j++) {
        if (j === f) continue;
        const o = dot(normals[j], q) > offsets[j];
        if (o) cnt++;
        sig += o ? '1' : '0';
      }
      if (cnt !== layer) continue;
      area += step * step;
      if (nearest(q, lines) < band) inBand += step * step;
      const p = pieces.get(sig) ?? { s: [0, 0, 0], k: 0 };
      p.s = add(p.s, q);
      p.k++;
      pieces.set(sig, p);
    }
    const big = Math.max(0, ...[...pieces.values()].map((p) => p.k));
    for (const p of pieces.values()) {
      if (p.k < 0.05 * big) continue;
      const c = layer === 0 ? c0 : mul(p.s, 1 / p.k);
      doors.push({ c, n, f, r: nearest(c, lines) });
    }
  }
  const total = creases.reduce((s, c) => s + c.len, 0);
  const w = { area, density: (2 * total) / area, frameShare: inBand / area, doors };
  wallCache.set(key, w);
  return w;
}
const wallCache = new Map();
/** The frame band's half width on a convex solid, in units of the circumradius (uRndFrame in the trace). */
export const FRAME_BAND = 0.034;
/** The frame band's half width on a star, whose wall pieces are smaller. */
export const STAR_FRAME = 0.014;
/** The LEDs' width on a star, against a convex solid's. */
export const STAR_LED = 0.5;
