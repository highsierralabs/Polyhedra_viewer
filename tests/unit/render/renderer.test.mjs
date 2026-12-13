// Unit tests of src/render/index.js on a stand-in WebGL2 context (review round 1, findings
// 11 and 12): every render target is clamped to the device's limits and checked complete on
// both paths, an incomplete set falls back (8-bit, a smaller size, then no bloom) and is
// never drawn into, and a setup that fails is tried again on a later frame. Owner: T01
// (plans/T01-renderer.md). The picture itself is checked by the browser cases.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaults } from '../../../src/contracts.js';
import { createRenderer } from '../../../src/render/index.js';

/**
 * A stand-in context. cfg: float (EXT_color_buffer_float there), maxTex, maxRb,
 * complete(format, w, h) -> bool, compileFails (how many shader compiles fail first).
 */
function fakeGl(cfg = {}) {
  const c = { float: true, maxTex: 16384, maxRb: 16384, complete: () => true, compileFails: 0, ...cfg };
  const log = { draws: 0, badDraws: 0, sizes: [], formats: new Set(), compiles: 0 };
  const consts = new Map();
  let nextConst = 0x9000;
  let boundTex = null;
  let boundFb = null;
  const statusOf = (fb) => (fb && fb.tex && c.complete(fb.tex.fmt, fb.tex.w, fb.tex.h) ? 'COMPLETE' : 'INCOMPLETE');
  const own = {
    getParameter: (p) => (p === gl.MAX_TEXTURE_SIZE ? c.maxTex : p === gl.MAX_RENDERBUFFER_SIZE ? c.maxRb : 'stand-in'),
    getExtension: (name) => (name === 'EXT_color_buffer_float' && c.float ? {} : null),
    isContextLost: () => false,
    getShaderParameter: () => { log.compiles++; return log.compiles > c.compileFails; },
    getShaderInfoLog: () => 'planted compile failure',
    getProgramParameter: (p, what) => (what === gl.ACTIVE_UNIFORMS ? 0 : true),
    createTexture: () => ({ kind: 'tex' }),
    createFramebuffer: () => ({ kind: 'fb' }),
    bindTexture: (t, tex) => { boundTex = tex; },
    texImage2D: (t, level, fmt, w, h) => { if (boundTex) Object.assign(boundTex, { fmt: fmt === gl.RGBA16F ? 'RGBA16F' : 'RGBA8', w, h }); },
    bindFramebuffer: (t, fb) => { boundFb = fb; },
    framebufferTexture2D: (t, a, tt, tex) => { if (boundFb) boundFb.tex = tex; },
    checkFramebufferStatus: () => (statusOf(boundFb) === 'COMPLETE' ? gl.FRAMEBUFFER_COMPLETE : 0),
    drawArrays: () => {
      log.draws++;
      if (boundFb) {
        log.sizes.push([boundFb.tex.w, boundFb.tex.h]);
        log.formats.add(boundFb.tex.fmt);
        if (statusOf(boundFb) !== 'COMPLETE') log.badDraws++;
      }
    },
  };
  const gl = new Proxy(own, {
    get(target, name) {
      if (name in target) return target[name];
      if (typeof name === 'string' && /^[A-Z0-9_]+$/.test(name)) {
        if (!consts.has(name)) consts.set(name, nextConst++);
        return consts.get(name);
      }
      return () => ({});
    },
  });
  return { gl, log };
}

function setup(cfg, { width = 1280, height = 720 } = {}) {
  const { gl, log } = fakeGl(cfg);
  const canvas = { width: 0, height: 0, clientWidth: width, clientHeight: height, getContext: () => gl, addEventListener() {}, removeEventListener() {} };
  const scene = { id: 'void', glsl: '', uniforms: () => ({}) };
  const leds = { glsl: '', uniforms: () => ({}), lamp: () => [0, 0, 0] };
  const renderer = createRenderer(canvas, { scenes: [scene], leds, scale: 1 });
  const settings = { ...defaults(), scene: 'void', spin: 0 };
  const view = { pos: [0, 0, 3.4], right: [1, 0, 0], up: [0, 1, 0], back: [0, 0, 1], fov: 0.75, inside: false, moving: false };
  let t = 0;
  const draw = () => { t += 1 / 60; renderer.draw(settings, view, { time: t, dt: 1 / 60, width, height, dpr: 1, fade: 1, audio: { on: false } }); };
  return { renderer, log, draw };
}

function quiet(fn) {
  const was = { error: console.error, warn: console.warn };
  const said = { error: [], warn: [] };
  console.error = (...a) => said.error.push(a.join(' '));
  console.warn = (...a) => said.warn.push(a.join(' '));
  try { fn(); } finally { Object.assign(console, was); }
  return said;
}

test('R1: where every target is complete, the targets are as asked, half-float, with the full bloom', () => {
  const { renderer, log, draw } = setup();
  const said = quiet(draw);
  const info = renderer.info();
  assert.equal(info.floatTargets, true);
  assert.deepEqual([info.width, info.height], [1280, 720]);
  assert.ok(log.draws >= 8, `draws ${log.draws}: the bloom chain is there`);
  assert.equal(log.badDraws, 0);
  assert.deepEqual(said, { error: [], warn: [] });
});

test('R1: an incomplete 8-bit set is not drawn into: a smaller size, then no bloom', () => {
  // no half float; 8-bit targets wider than 400 px are incomplete
  const small = setup({ float: false, complete: (fmt, w) => w <= 400 });
  quiet(small.draw);
  const a = small.renderer.info();
  assert.equal(a.floatTargets, false);
  assert.equal(small.log.badDraws, 0, `draws into an incomplete target: ${small.log.badDraws}`);
  assert.ok(a.width <= 400 && a.width > 0, `trace width ${a.width}`);
  assert.ok(small.log.draws >= 8, 'the bloom is kept at the smaller size');
  // 8-bit targets with a side under 64 px are incomplete: the bloom chain cannot be made
  const nobloom = setup({ float: false, complete: (fmt, w, h) => Math.min(w, h) >= 64 });
  quiet(nobloom.draw);
  assert.equal(nobloom.log.badDraws, 0, `draws into an incomplete target: ${nobloom.log.badDraws}`);
  assert.deepEqual([nobloom.renderer.info().width, nobloom.renderer.info().height], [1280, 720]);
  assert.equal(nobloom.log.draws, 2, 'the trace and the composite only');
  // nothing complete at all: nothing is drawn, nothing thrown
  const none = setup({ float: false, complete: () => false });
  const said = quiet(() => { none.draw(); none.draw(); });
  assert.equal(none.log.badDraws, 0);
  assert.equal(said.error.length, 1, 'one error, not one a frame');
});

test('R1: an incomplete half-float bloom target sends the whole set to the 8-bit path', () => {
  const { renderer, log, draw } = setup({ complete: (fmt, w) => fmt === 'RGBA8' || w > 500 });
  quiet(draw);
  assert.equal(renderer.info().floatTargets, false);
  assert.equal(log.badDraws, 0);
  assert.deepEqual([renderer.info().width, renderer.info().height], [1280, 720]);
  assert.deepEqual([...log.formats], ['RGBA8']);
});

test('R1: every target is clamped to the device limits (MAX_TEXTURE_SIZE, MAX_RENDERBUFFER_SIZE)', () => {
  const tex = setup({ maxTex: 512 });
  quiet(tex.draw);
  assert.ok(tex.log.sizes.every(([w, h]) => w <= 512 && h <= 512), `sizes ${JSON.stringify(tex.log.sizes.slice(0, 3))}`);
  const rb = setup({ maxRb: 300 });
  quiet(rb.draw);
  assert.ok(rb.log.sizes.every(([w, h]) => w <= 300 && h <= 300));
  assert.equal(rb.log.badDraws, 0);
});

test('R1 (finding 11): a setup whose compile fails is tried again on a later frame, with one error', () => {
  const { renderer, log, draw } = setup({ compileFails: 3 });
  const said = quiet(() => { for (let i = 0; i < 8; i++) draw(); });
  assert.equal(said.error.length, 1, `errors: ${said.error.length}`);
  assert.ok(log.draws > 0, 'drawn once the compile works');
  assert.equal(log.badDraws, 0);
  assert.deepEqual([renderer.info().width, renderer.info().height], [1280, 720]);
});
