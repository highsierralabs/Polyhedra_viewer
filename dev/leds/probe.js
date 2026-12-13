// probe: T03's check page for the LED chunk (plans/T03-leds-sound.md, M1 and M2). Owner: T03.
// Not a picture: it runs the real chunk (src/leds) in a tiny program whose every pixel is
// one LED sample (row: an edge of the solid; column: a place along it), reads the colours
// back from a float target, and compares them with what the JavaScript side says.
//
// window.__probe.run(config) -> results, where config is
//   { solid, style ('strip' | 'dots'), pattern, palette, hue, speed, leds, frames, dt,
//     audio (an AudioFrame or null), speeds (optional array: speed per frame) }
// and results, per frame: gpu mean colour, lamp(), the mirror's mean, the largest
// difference between the shader and the mirror on any sample, and the field's mean
// luminance; plus the samples of the last frame. Strips are sampled at 64 places an edge,
// dots at the centres of settings.leds cells (as the hosts pass them).
// Build: node scripts/build.mjs --entry dev/leds/probe.js --out .tmp/T03/
// Drive: a scratch script (.tmp/T03/probe-run.mjs) opens it and calls run.

import { DEFAULTS, IDS } from '../../src/contracts.js';
import { compile, setUniforms } from '../../src/core/gl.js';
import { VERTEX_SOURCE, assemble } from '../../src/core/glsl.js';
import { solidData } from '../../src/core/solids.js';
import { createLeds } from '../../src/leds/index.js';

const PROBE_GLSL = `
uniform vec3 uPrbM[30];
uniform vec3 uPrbE[30];
uniform float uPrbId[30];
uniform float uPrbN;
uniform float uPrbLen;
out vec4 prb_out;
void main() {
  int e = int(gl_FragCoord.y);
  float u = (floor(gl_FragCoord.x) + 0.5) / uPrbN;
  vec3 pos = uPrbM[e] + uPrbE[e] * ((u - 0.5) * uPrbLen);
  prb_out = vec4(led_color(pos, uPrbId[e], u), 1.0);
}
`;

const canvas = document.getElementById(IDS.canvas);
const gl = canvas.getContext('webgl2');
const errors = [];
let program = null;
let ok = false;
try {
  if (!gl) throw new Error('no WebGL2');
  if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('no EXT_color_buffer_float');
  const leds0 = createLeds();
  program = compile(gl, VERTEX_SOURCE, assemble(leds0.glsl, '', PROBE_GLSL));
  ok = true;
} catch (e) {
  errors.push(String(e && e.message ? e.message : e));
}

function edgesOf(solid) {
  const d = solidData(solid);
  return d.edgeFaces.map(([lo, hi], k) => {
    const nl = d.normals[lo];
    const nh = d.normals[hi];
    const c = nl[0] * nh[0] + nl[1] * nh[1] + nl[2] * nh[2];
    const e = [nl[1] * nh[2] - nl[2] * nh[1], nl[2] * nh[0] - nl[0] * nh[2], nl[0] * nh[1] - nl[1] * nh[0]];
    const l = Math.hypot(...e);
    return { m: [0, 1, 2].map((i) => ((nl[i] + nh[i]) * d.inradius) / (1 + c)), e: e.map((x) => x / l), id: d.edgeIds[k], len: d.edge };
  });
}

function target(w, h) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.bindTexture(gl.TEXTURE_2D, null);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return { tex, fb };
}

function run(config) {
  if (!ok) return { ok, errors };
  const settings = { ...DEFAULTS, ...config };
  const leds = createLeds();
  const edges = edgesOf(settings.solid);
  const n = settings.style === 'dots' ? settings.leds : 64;
  const rows = edges.length;
  const t = target(n, rows);
  const M = new Array(90).fill(0);
  const E = new Array(90).fill(0);
  const I = new Array(30).fill(0);
  edges.forEach((ed, i) => { M.splice(i * 3, 3, ...ed.m); E.splice(i * 3, 3, ...ed.e); I[i] = ed.id; });
  const px = new Float32Array(n * rows * 4);
  const frames = [];
  let last = null;
  const count = config.frames ?? 1;
  const dt = config.dt ?? 1 / 60;
  for (let k = 0; k < count; k++) {
    const s = { ...settings, speed: config.speeds ? config.speeds[k] : settings.speed };
    const frame = { time: k * dt + 1, dt: k === 0 ? 0 : dt, width: 1, height: 1, dpr: 1, fade: 1, audio: (config.audios ? config.audios[k] : config.audio) ?? { on: false, level: 0, bass: 0, mid: 0, treble: 0, beat: 0, bands: new Float32Array(16) } };
    const lamp = leds.lamp(s, frame);
    const values = { ...leds.uniforms(s, frame), uPrbM: M, uPrbE: E, uPrbId: I, uPrbN: n, uPrbLen: edges[0].len };
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
    gl.viewport(0, 0, n, rows);
    const missing = setUniforms(gl, program, values).filter((name) => /^uLed|^uPrb/.test(name));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.readPixels(0, 0, n, rows, gl.RGBA, gl.FLOAT, px);
    const mean = [0, 0, 0];
    const mir = [0, 0, 0];
    let maxErr = 0;
    const samples = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < n; c++) {
        const i = (r * n + c) * 4;
        const u = (c + 0.5) / n;
        const ed = edges[r];
        const pos = [0, 1, 2].map((j) => ed.m[j] + ed.e[j] * (u - 0.5) * ed.len);
        const m = leds.mirror(s, pos, ed.id, u);
        for (let j = 0; j < 3; j++) {
          mean[j] += px[i + j];
          mir[j] += m[j];
          maxErr = Math.max(maxErr, Math.abs(px[i + j] - m[j]));
        }
        samples.push(px[i], px[i + 1], px[i + 2]);
      }
    }
    const N = n * rows;
    for (let j = 0; j < 3; j++) { mean[j] /= N; mir[j] /= N; }
    frames.push({ gpu: mean, lamp, mirror: mir, maxErr, luma: 0.2126 * mean[0] + 0.7152 * mean[1] + 0.0722 * mean[2], missing });
    last = samples;
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(t.fb);
  gl.deleteTexture(t.tex);
  return { ok, errors, frames, samples: last, n, rows };
}

// The cost of the chunk alone: a 1920x1080 target, every pixel calling led_color `calls`
// times (a stand-in for the bounces of a lamp that fills the view), for T03's chunk or the
// fixture's. Each draw is ended by a one-pixel readPixels; the result is the smallest mean
// of `reps` runs of `draws` draws, so another task's load on the GPU inflates it less.
const BENCH_GLSL = `
uniform float uBnCalls;
out vec4 bn_out;
void main() {
  vec2 p = gl_FragCoord.xy / vec2(1920.0, 1080.0);
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 64; i++) {
    if (float(i) >= uBnCalls) break;
    vec3 pos = normalize(vec3(p * 2.0 - 1.0, 0.3 + 0.01 * float(i)));
    float edge = float((i * 37 + int(p.x * 97.0)) % 400);
    acc += led_color(pos, edge, fract(p.y * 7.0 + float(i) * 0.13));
  }
  bn_out = vec4(acc * 0.01, 1.0);
}
`;
const benchPrograms = new Map();
async function bench({ chunk = 't03', pattern = 'rainbow', calls = 24, draws = 10, reps = 5, glsl = null } = {}) {
  if (!gl) return { ok: false };
  const key = glsl ? `${chunk}|${glsl}` : chunk;
  let entry = benchPrograms.get(key);
  if (!entry) {
    const leds = chunk === 'fixture' ? (await import('../fixtures/leds.js')).leds : createLeds();
    entry = { leds, program: compile(gl, VERTEX_SOURCE, assemble(glsl ?? leds.glsl, '', BENCH_GLSL)), target: null };
    benchPrograms.set(key, entry);
  }
  if (!entry.target) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1920, 1080, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    entry.target = fb;
  }
  const s = { ...DEFAULTS, pattern, solid: 'dodeca' };
  const values = { ...entry.leds.uniforms(s, { time: 1, dt: 0.016, audio: { on: false, level: 0, bass: 0, mid: 0, treble: 0, beat: 0, bands: new Float32Array(16) } }), uBnCalls: calls };
  const one = new Uint8Array(4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, entry.target);
  gl.viewport(0, 0, 1920, 1080);
  setUniforms(gl, entry.program, values);
  for (let i = 0; i < 3; i++) gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);
  let best = Infinity;
  for (let r = 0; r < reps; r++) {
    const t0 = performance.now();
    for (let i = 0; i < draws; i++) {
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);
    }
    best = Math.min(best, (performance.now() - t0) / draws);
    await new Promise((done) => setTimeout(done, 30));
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { ok: true, chunk, pattern, calls, ms: best };
}

window.__probe = { ok, errors, run, bench, glsl: () => createLeds().glsl };
