// Unit tests of src/core/gl.js and src/core/glsl.js with a recording stand-in for a WebGL2
// context (no browser): setUniforms by reflected type, the missing list, compile errors,
// standardUniforms, and the header declaring every standard uniform. Owner: T00.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULTS, STANDARD_UNIFORMS } from '../../../src/contracts.js';
import { compile, setUniforms, standardUniforms } from '../../../src/core/gl.js';
import { GLSL_COMMON, GLSL_HEADER, VERTEX_SOURCE, assemble } from '../../../src/core/glsl.js';
import { solidData } from '../../../src/core/solids.js';
import { lookBasis } from '../../../src/core/vec.js';

// The WebGL2 enum values the code reads.
const E = {
  FLOAT: 0x1406, INT: 0x1404, BOOL: 0x8b56, SAMPLER_2D: 0x8b5e, SAMPLER_3D: 0x8b5f, SAMPLER_CUBE: 0x8b60, SAMPLER_2D_ARRAY: 0x8dc1,
  FLOAT_VEC2: 0x8b50, FLOAT_VEC3: 0x8b51, FLOAT_VEC4: 0x8b52, INT_VEC2: 0x8b53, INT_VEC3: 0x8b54, INT_VEC4: 0x8b55,
  FLOAT_MAT3: 0x8b5b, FLOAT_MAT4: 0x8b5c, ACTIVE_UNIFORMS: 0x8b86, COMPILE_STATUS: 0x8b81, LINK_STATUS: 0x8b82,
  VERTEX_SHADER: 0x8b31, FRAGMENT_SHADER: 0x8b30,
};

function fakeGl(uniforms, { failCompile = null, failLink = false } = {}) {
  const calls = [];
  const gl = {
    ...E,
    calls,
    useProgram: (p) => calls.push(['useProgram', p]),
    getProgramParameter: (p, k) => (k === E.ACTIVE_UNIFORMS ? uniforms.length : k === E.LINK_STATUS ? !failLink : null),
    getActiveUniform: (p, i) => uniforms[i],
    getUniformLocation: (p, name) => `loc:${name}`,
    createShader: (type) => ({ type }),
    shaderSource: (sh, src) => { sh.src = src; },
    compileShader: () => {},
    getShaderParameter: (sh) => !(failCompile && sh.type === E.FRAGMENT_SHADER),
    getShaderInfoLog: () => failCompile,
    deleteShader: () => calls.push(['deleteShader']),
    createProgram: () => ({ id: Math.random() }),
    attachShader: () => {},
    linkProgram: () => {},
    getProgramInfoLog: () => 'link failed: something',
    deleteProgram: () => calls.push(['deleteProgram']),
  };
  for (const fn of ['uniform1f', 'uniform1fv', 'uniform1i', 'uniform2fv', 'uniform3fv', 'uniform4fv', 'uniform2iv', 'uniform3iv', 'uniform4iv', 'uniformMatrix3fv', 'uniformMatrix4fv']) {
    gl[fn] = (loc, ...args) => calls.push([fn, loc, ...args.map((a) => (ArrayBuffer.isView(a) ? [...a] : a))]);
  }
  return gl;
}

test('setUniforms sets each active uniform by its reflected type and lists the missing', () => {
  const gl = fakeGl([
    { name: 'uA', type: E.FLOAT, size: 1 },
    { name: 'uB', type: E.INT, size: 1 },
    { name: 'uC', type: E.FLOAT_VEC2, size: 1 },
    { name: 'uD', type: E.FLOAT_VEC3, size: 1 },
    { name: 'uE', type: E.FLOAT_VEC4, size: 1 },
    { name: 'uF', type: E.FLOAT_MAT3, size: 1 },
    { name: 'uG[0]', type: E.FLOAT, size: 4 },
    { name: 'uH[0]', type: E.FLOAT_VEC3, size: 3 },
    { name: 'uI', type: E.BOOL, size: 1 },
    { name: 'uTex', type: E.SAMPLER_2D, size: 1 },
    { name: 'uNoValue', type: E.FLOAT, size: 1 },
  ]);
  const prog = {};
  const missing = setUniforms(gl, prog, {
    uA: 0.5, uB: 2.7, uC: [1, 2], uD: [1, 2, 3], uE: [1, 2, 3, 4], uF: [1, 0, 0, 0, 1, 0, 0, 0, 1],
    uG: [1, 2, 3, 4], uH: [[1, 0, 0], [0, 1, 0]], uI: true, uTex: 3, uUnused: 9,
  });
  assert.deepEqual(missing, ['uNoValue']);
  const c = gl.calls;
  assert.deepEqual(c[0], ['useProgram', prog]);
  assert.deepEqual(c.find((x) => x[1] === 'loc:uA'), ['uniform1f', 'loc:uA', 0.5]);
  assert.deepEqual(c.find((x) => x[1] === 'loc:uB'), ['uniform1i', 'loc:uB', 3]);
  assert.deepEqual(c.find((x) => x[1] === 'loc:uC'), ['uniform2fv', 'loc:uC', [1, 2]]);
  assert.deepEqual(c.find((x) => x[1] === 'loc:uD'), ['uniform3fv', 'loc:uD', [1, 2, 3]]);
  assert.deepEqual(c.find((x) => x[1] === 'loc:uE'), ['uniform4fv', 'loc:uE', [1, 2, 3, 4]]);
  assert.deepEqual(c.find((x) => x[1] === 'loc:uF'), ['uniformMatrix3fv', 'loc:uF', false, [1, 0, 0, 0, 1, 0, 0, 0, 1]]);
  assert.deepEqual(c.find((x) => x[1] === 'loc:uG[0]'), ['uniform1fv', 'loc:uG[0]', [1, 2, 3, 4]]);
  assert.deepEqual(c.find((x) => x[1] === 'loc:uH[0]'), ['uniform3fv', 'loc:uH[0]', [1, 0, 0, 0, 1, 0]]);
  assert.deepEqual(c.find((x) => x[1] === 'loc:uI'), ['uniform1i', 'loc:uI', 1]);
  assert.deepEqual(c.find((x) => x[1] === 'loc:uTex'), ['uniform1i', 'loc:uTex', 3]);
});

test('setUniforms throws on a value of the wrong length, naming the uniform', () => {
  const gl = fakeGl([{ name: 'uD', type: E.FLOAT_VEC3, size: 1 }]);
  assert.throws(() => setUniforms(gl, {}, { uD: [1, 2] }), /uD/);
});

test('compile throws with the log and the numbered line', () => {
  const gl = fakeGl([], { failCompile: "ERROR: 0:3: 'oops' : syntax error" });
  const src = 'line one\nline two\nline three bad\nline four\nline five\nline six';
  assert.throws(() => compile(gl, VERTEX_SOURCE, src), (e) => /syntax error/.test(e.message) && /\s3\| line three bad/.test(e.message) && !/\s6\| line six/.test(e.message));
  const linkFail = fakeGl([], { failLink: true });
  assert.throws(() => compile(linkFail, VERTEX_SOURCE, 'x'), /did not link/);
});

test('standardUniforms gives a value for every standard uniform', () => {
  const view = { pos: [0, 0, 3], ...lookBasis(0, 0), fov: 0.7, inside: false, moving: false };
  const frame = { time: 2.5, dt: 0.016, width: 640, height: 360, dpr: 2, fade: 0.5 };
  const v = standardUniforms({ ...DEFAULTS, solid: 'cube', bright: 2 }, view, frame, { width: 1280, height: 720 }, [0.1, 0.2, 0.3]);
  for (const u of STANDARD_UNIFORMS) assert.ok(u.name in v, u.name);
  assert.equal(Object.keys(v).length, STANDARD_UNIFORMS.length);
  assert.deepEqual(v.uRes, [1280, 720]);
  assert.equal(v.uTime, 2.5);
  assert.equal(v.uPixel, 0.7 / 720);
  assert.equal(v.uPlaneCount, 6);
  assert.equal(v.uPlaneN.length, 96);
  assert.equal(v.uPlaneH.length, 32);
  assert.deepEqual(v.uPlaneH.slice(0, 6), solidData('cube').offsets);
  assert.equal(v.uLayer, 0);
  assert.deepEqual(v.uPlaneN.slice(0, 3), solidData('cube').normals[0]);
  assert.equal(v.uInradius, solidData('cube').inradius);
  assert.equal(v.uBottom, solidData('cube').bottom);
  assert.deepEqual(v.uLamp.map((x) => Math.round(x * 1000) / 1000), [0.2, 0.4, 0.6]);
  assert.equal(v.uFade, 0.5);
  assert.deepEqual(v.uCamBasis.map((x) => x + 0), [1, 0, 0, 0, 1, 0, 0, 0, 1]);
  assert.equal(standardUniforms(DEFAULTS, view, { time: 0 }, { width: 10, height: 10 }).uFade, 1);
});

test('GLSL_HEADER declares every standard uniform with its type, and ScnHit', () => {
  assert.match(GLSL_HEADER, /^#version 300 es\n/);
  for (const u of STANDARD_UNIFORMS) {
    const arr = /^(\w+)\[(\d+)\]$/.exec(u.type);
    const decl = arr ? new RegExp(`uniform ${arr[1]} ${u.name}\\[PSV_MAX_PLANES\\];`) : new RegExp(`uniform ${u.type} ${u.name};`);
    assert.match(GLSL_HEADER, decl, u.name);
  }
  assert.equal((GLSL_HEADER.match(/^uniform /gm) || []).length, STANDARD_UNIFORMS.length, 'no other uniform in the header');
  assert.match(GLSL_HEADER, /struct ScnHit \{ float t; vec3 n; vec3 color; float gloss; \};/);
});

test('the GLSL text is safe to inline and keeps to its prefix', () => {
  for (const text of [GLSL_HEADER, GLSL_COMMON, VERTEX_SOURCE]) {
    assert.ok(!text.includes('`'));
    assert.ok(!/<\/script/i.test(text));
    assert.ok(!text.includes('<' + '!--'));
    assert.ok(!/[^\x09\x0a\x20-\x7e]/.test(text), 'printable ASCII only');
    assert.ok(!/['"]/.test(text), 'no quotes (outside the GLSL character set)');
  }
  const fns = [...GLSL_COMMON.matchAll(/^\s*(?:float|vec3|vec2|bool|void|uint|int)\s+(\w+)\s*\(/gm)].map((m) => m[1]);
  assert.ok(fns.length >= 10);
  for (const f of fns) assert.match(f, /^psv_/);
  for (const name of ['psv_hash11', 'psv_hash21', 'psv_hash31', 'psv_noise3', 'psv_fbm3', 'psv_hue', 'psv_ray', 'psv_edge', 'psv_inside', 'psv_enter', 'psv_exit']) assert.ok(fns.includes(name), name);
  const program = assemble('// led', '// scene', '// host');
  assert.ok(program.indexOf('// led') > program.indexOf('psv_edge') && program.indexOf('// scene') > program.indexOf('// led') && program.indexOf('// host') > program.indexOf('// scene'));
});
