// Unit tests of src/scenes: the pure parts of the three settings. Owner: T02
// (plans/T02-scenes.md, M3). What is checked: one scene for each id of SCENES; each chunk
// defines the three functions of GLSL_CONTRACT with their exact signatures; declares only
// uScn uniforms and supplies a value of the right size for each; keeps its own names to
// the scn_ prefix; and stays out of what only the header may declare. For the studio's
// stand: every part lies at or below the solid's lowest point and outside the solid, it
// touches the solid there, and it stands on its base above the table.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULTS, SCENES, SOLIDS, STANDARD_UNIFORMS } from '../../../src/contracts.js';
import { isInside, solidData } from '../../../src/core/solids.js';
import { scenes, studioLights, studioStand } from '../../../src/scenes/index.js';

const FRAME = { time: 12.5, dt: 0.016, width: 1280, height: 720, dpr: 1, fade: 1, audio: null };
const SIZES = { float: 1, int: 1, bool: 1, vec2: 2, vec3: 3, vec4: 4, mat3: 9 };

/** The uniforms a chunk declares: [{ type, name, count }]. */
function declared(glsl) {
  return [...glsl.matchAll(/^\s*uniform\s+(\w+)\s+(\w+)\s*(?:\[\s*(\d+)\s*\])?\s*;/gm)].map((m) => ({ type: m[1], name: m[2], count: m[3] ? Number(m[3]) : 1 }));
}

/** The names a chunk defines at its top level (functions and constants). */
function topNames(glsl) {
  const names = [];
  for (const m of glsl.matchAll(/^(?:const\s+)?(?:\w+)(?:\[\d+\])?\s+(\w+)\s*(?:\(|=|\[)/gm)) names.push(m[1]);
  return names;
}

test('one scene for each id of SCENES, in that order', () => {
  assert.deepEqual(scenes.map((s) => s.id), SCENES.map((s) => s.id));
});

for (const scene of scenes) {
  test(`${scene.id}: defines scn_background, scn_env and scn_hit with the contract's signatures`, () => {
    const g = scene.glsl.replace(/\s+/g, ' ');
    assert.match(g, /vec3 scn_background\( ?vec3 \w+, vec3 \w+ ?\) ?\{/);
    assert.match(g, /vec3 scn_env\( ?vec3 \w+ ?\) ?\{/);
    assert.match(g, /bool scn_hit\( ?vec3 \w+, vec3 \w+, out ScnHit \w+ ?\) ?\{/);
  });

  test(`${scene.id}: declares only uScn uniforms and none of the standard ones`, () => {
    const standard = new Set(STANDARD_UNIFORMS.map((u) => u.name));
    for (const u of declared(scene.glsl)) {
      assert.match(u.name, /^uScn[A-Z]\w*$/, `uniform ${u.name}`);
      assert.ok(!standard.has(u.name), `${u.name} is a standard uniform`);
    }
  });

  test(`${scene.id}: supplies a value of the right size for every uniform it declares, and nothing else`, () => {
    for (const solid of SOLIDS.map((s) => s.id)) {
      const values = scene.uniforms({ ...DEFAULTS, solid, scene: scene.id }, FRAME);
      const decl = declared(scene.glsl);
      assert.deepEqual(Object.keys(values).sort(), decl.map((u) => u.name).sort());
      for (const u of decl) {
        const v = values[u.name];
        const flat = typeof v === 'number' ? [v] : v.flat();
        assert.equal(flat.length, SIZES[u.type] * u.count, `${u.name} (${solid})`);
        assert.ok(flat.every(Number.isFinite), `${u.name} is finite (${solid})`);
      }
    }
  });

  test(`${scene.id}: uniforms() survives a frame with no time`, () => {
    const values = scene.uniforms({ ...DEFAULTS }, {});
    for (const v of Object.values(values)) assert.ok((typeof v === 'number' ? [v] : v.flat()).every(Number.isFinite));
  });

  test(`${scene.id}: its own names start scn_, and it declares no output, version or precision`, () => {
    const names = topNames(scene.glsl);
    assert.ok(names.length >= 3);
    for (const n of names) assert.match(n, /^scn_/, `name ${n}`);
    assert.doesNotMatch(scene.glsl, /^\s*(?:layout|out\s|#version|precision)/m);
    assert.doesNotMatch(scene.glsl, /`/);
    assert.doesNotMatch(scene.glsl, /<\/script|<!-{2}/i);
  });
}

// The studio's stand. A leg is a round bar from A to B of radius r with round ends.
function standPoints(st) {
  const pts = [];
  const dirs = [];
  for (let i = 0; i < 26; i++) {
    const t = (i / 26) * Math.PI * 2;
    for (const z of [-1, -0.6, -0.2, 0.2, 0.6, 1]) {
      const c = Math.sqrt(1 - z * z);
      dirs.push([c * Math.cos(t), z, c * Math.sin(t)]);
    }
  }
  for (let k = 0; k < 4; k++) {
    const r = st.legR[k];
    if (r <= 0) continue;
    const a = st.legA[k];
    const b = st.legB[k];
    for (let s = 0; s <= 40; s++) {
      const f = s / 40;
      const c = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
      for (const d of dirs) pts.push([c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r]);
    }
  }
  return pts;
}

for (const { id } of SOLIDS) {
  test(`studio stand for ${id}: at or below the lowest point, outside the solid, touching it`, () => {
    const s = solidData(id);
    const st = studioStand(id);
    const pts = standPoints(st);
    assert.ok(pts.length > 1000);
    let top = -Infinity;
    for (const p of pts) {
      assert.ok(p[1] <= s.bottom + 1e-9, `a point of the stand is above the lowest point: ${p}`);
      assert.ok(!isInside(s, p), `a point of the stand is inside the solid: ${p}`);
      top = Math.max(top, p[1]);
    }
    // the highest point of the stand is the solid's lowest point (within the sampling)
    assert.ok(s.bottom - top < 2e-3, `the stand stops ${s.bottom - top} short of the solid`);
    // the exact top of each leg's upper end
    const tops = st.legB.map((b, k) => b[1] + st.legR[k]).filter((_, k) => st.legR[k] > 0);
    assert.ok(tops.every((y) => y <= s.bottom + 1e-12));
    assert.ok(Math.max(...tops) >= s.bottom - 1e-12);
  });

  test(`studio stand for ${id}: legs stand on the base ring, the ring on the table, under the solid`, () => {
    const s = solidData(id);
    const st = studioStand(id);
    const [ri, ro, hb] = st.base;
    assert.ok(st.floorY + hb < s.bottom - 0.1, 'the base is well below the solid');
    for (let k = 0; k < 3; k++) {
      const a = st.legA[k];
      const r = Math.hypot(a[0], a[2]);
      assert.ok(r > ri && r < ro, `leg ${k} foot is on the ring`);
      assert.ok(Math.abs(a[1] - (st.floorY + hb)) < 1e-12, `leg ${k} foot is on the ring's top`);
      const b = st.legB[k];
      assert.ok(Math.hypot(b[0], b[2]) <= st.top + 1e-12);
    }
    if (st.vertexDown) {
      assert.equal(st.top, 0);
      assert.ok(st.legR[3] > 0, 'a solid on a vertex has a hub');
    } else {
      assert.equal(st.legR[3], 0, 'a solid on a face has no hub');
      assert.ok(st.top > 0.1, 'the legs spread under the face');
      // each leg's top touches the resting face itself, well inside its edges
      for (let k = 0; k < 3; k++) {
        const b = st.legB[k];
        const p = [b[0], s.bottom, b[2]];
        for (const [j, n] of s.normals.entries()) {
          if (n[1] < -0.999) continue;
          assert.ok(n[0] * p[0] + n[1] * p[1] + n[2] * p[2] < s.offsets[j] - 0.05, `leg ${k} top is under the face, not past its edge`);
        }
      }
    }
  });
}

test('studio backdrop lights: unit directions above the horizon that drift slowly', () => {
  const a = studioLights(100);
  const b = studioLights(101);
  assert.equal(a.length, 6);
  a.forEach((d, i) => {
    assert.ok(Math.abs(Math.hypot(...d) - 1) < 1e-9);
    assert.ok(d[1] > 0.05, `light ${i} sits above the horizon`);
    const c = d[0] * b[i][0] + d[1] * b[i][1] + d[2] * b[i][2];
    assert.ok(Math.acos(Math.min(1, c)) < 0.01, `light ${i} moves less than 0.01 rad in a second`);
  });
  assert.ok(studioLights(undefined).flat().every(Number.isFinite));
});
