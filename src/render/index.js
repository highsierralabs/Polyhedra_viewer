// render: the WebGL2 renderer. Owner: T01 (plans/T01-renderer.md). architecture.md §3
// (idea 1, "One frame", "GLSL assembly"), D-05, D-06, D-12; the Renderer of
// src/contracts.js.
//
// USAGE:  import { createRenderer } from './render/index.js';
//         const renderer = createRenderer(canvas, { scenes, leds });
//           scenes  an array of Scene; the one whose id is settings.scene is drawn (the
//                   first one when none has that id)
//           leds    the LedChunk
//         renderer.ok, draw(settings, view, frame), still(settings, view, frame) -> Promise<Blob>,
//         renderer.info(), renderer.dispose()
//
// One frame: the trace (GLSL_HEADER + GLSL_COMMON + the LED chunk + the scene's chunk +
// TRACE_GLSL, one program per scene, compiled on first use) into a half-float target at
// the trace size; the bloom (downsample chain, then upsample-and-add chain, each into a
// target of its own, every texture unit rebound before each draw so no target is ever
// left bound to a sampler while it is drawn into); the composite to the canvas (tone map,
// fade, sRGB). Without EXT_color_buffer_float (or when an RGBA16F target is incomplete)
// every target is 8-bit and holds c / (1 + c). Every target is clamped to the device's
// limits and checked complete; an incomplete set falls back to a smaller size, then to no
// bloom (buildTargets).
// Every active uniform of the main program is set through setUniforms from the standard
// uniforms, the scene's uniforms(), the LED chunk's uniforms() and the renderer's own; an
// active uniform with no value is named once per scene in a console warning.
// Sizes: the canvas is its CSS size times min(devicePixelRatio, 2), never 0; the trace and
// the bloom run at that times the resolution scale (src/render/params.js SCALES), stepped
// by the measured frame time (each frame ends with a one-pixel readPixels, so the time is
// the GPU's), at most once a second, never under half. The canvas itself keeps its size
// when the scale changes (the composite stretches the trace), so a scale change never
// resizes the canvas.
// Context loss: the default is prevented; draw does nothing while lost; on restore every
// program and target is made again at the next draw.
//
// Beyond the contract (additive):
//   createRenderer(canvas, { scenes, leds, floatTargets, scale, debug })
//     floatTargets: false forces the 8-bit path (to look at it); scale: a fixed resolution
//     scale in (0, 1] (the stepper is then off); debug: an int handed to the trace
//     (src/render/trace.js uRndDebug; 0 in the product).
//   info() also has `missing` (the uniforms the last main program had no value for) and
//   `canvasWidth`, `canvasHeight`.
// OUTPUT: console.warn once per scene for uniforms with no value; console.error once per
// scene when its program does not compile (that scene is then drawn black).

import { CONTEXT_ATTRIBUTES } from '../contracts.js';
import { compile, setUniforms, standardUniforms } from '../core/gl.js';
import { VERTEX_SOURCE, assemble } from '../core/glsl.js';
import { creaseTexture, solidData, solidWalls } from '../core/solids.js';
import { MAX_PLANES } from '../contracts.js';
import { COMPOSITE_SOURCE, DOWN_SOURCE, UP_SOURCE } from './post.js';
import { SCALES, bandShare, depthToTrace, faceStats, scaleState, stepScale, targetSize } from './params.js';
import { TRACE_GLSL } from './trace.js';

const BLOOM = { thresh: 0.12, spread: 0.85, strength: 0.8, exposure: 1.0, maxLevels: 6 };

const solidCache = new Map();
function solidExtras(id) {
  let x = solidCache.get(id);
  if (!x) {
    const data = solidData(id);
    const w = solidWalls(id, data.frame);
    x = { density: w.density, frameShare: w.frameShare, frame: data.frame, scale: data.ledScale, tex: creaseTexture(data, MAX_PLANES) };
    solidCache.set(id, x);
  }
  return x;
}

export function createRenderer(canvas, { scenes, leds, floatTargets: allowFloat = true, scale: fixedScale = null, debug = 0 } = {}) {
  let gl = null;
  try {
    gl = canvas.getContext('webgl2', CONTEXT_ATTRIBUTES);
  } catch {
    gl = null;
  }
  if (!gl) {
    return {
      ok: false,
      draw() {},
      still: () => Promise.reject(new Error('no WebGL2')),
      info: () => ({ renderer: 'no WebGL2', width: 0, height: 0, scale: 1, bounces: 0, floatTargets: false, ms: 0, missing: [], canvasWidth: 0, canvasHeight: 0 }),
      dispose() {},
    };
  }

  const firefox = typeof navigator !== 'undefined' && /firefox/i.test(navigator.userAgent);
  const readName = () => {
    const dbg = firefox ? null : gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  };
  let rendererName = readName();
  const programs = new Map(); // scene id -> program | null (failed)
  const creaseTex = new Map();
  const warned = new Set();
  let post = null; // { down, up, comp }
  let useFloat = false;
  let targets = null; // { w, h, scene, levels: [{ down, up }] }
  let lost = false;
  let fresh = true; // (re)make programs and targets at the next draw
  let setupFailed = false; // the last setup failed (logged once until one succeeds)
  let maxTexture = 4096; // the device's limits, read at setup
  let maxRenderbuffer = 4096;
  let canvasW = 0;
  let canvasH = 0;
  let ms = 0;
  let bounces = 0;
  let missing = [];
  let scaler = scaleState();
  const pixel = new Uint8Array(4);

  const onLost = (e) => { e.preventDefault(); lost = true; };
  const onRestored = () => { lost = false; fresh = true; };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  function deleteTarget(t) {
    gl.deleteFramebuffer(t.fb);
    gl.deleteTexture(t.tex);
  }

  function freeTargets() {
    if (!targets) return;
    const all = targets.scene ? [targets.scene, ...targets.levels.flatMap((l) => [l.down, l.up])] : [];
    for (const t of all) deleteTarget(t);
    targets = null;
  }

  function makeTarget(w, h) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (useFloat) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fb, w, h, complete };
  }

  // The scene target and (with bloom) the bloom chain at w x h, every one of them complete,
  // or null (and nothing kept).
  function tryTargets(w, h, bloom) {
    const scene = makeTarget(w, h);
    const levels = [];
    let lw = w;
    let lh = h;
    for (let i = 0; bloom && i < BLOOM.maxLevels; i++) {
      lw = Math.max(1, lw >> 1);
      lh = Math.max(1, lh >> 1);
      if (Math.min(lw, lh) < 4 && levels.length >= 2) break;
      levels.push({ down: makeTarget(lw, lh), up: makeTarget(lw, lh) });
    }
    const all = [scene, ...levels.flatMap((l) => [l.down, l.up])];
    if (all.every((t) => t.complete)) return { w, h, scene, levels };
    for (const t of all) deleteTarget(t);
    return null;
  }

  // Every target is clamped to the device's limits and checked complete, on both paths. An
  // incomplete one is never drawn into: an RGBA16F set this device will not complete falls
  // back to the 8-bit path; an incomplete 8-bit set to a smaller size (down to an eighth),
  // then to no bloom; with nothing complete, nothing is drawn (`scene` null). Where every
  // target is complete this is the size asked for with the full bloom, as before.
  function buildTargets(w, h) {
    freeTargets();
    const lim = Math.max(1, Math.min(maxTexture, maxRenderbuffer));
    const cw = Math.min(w, lim);
    const ch = Math.min(h, lim);
    let made = null;
    if (useFloat) {
      made = tryTargets(cw, ch, true);
      if (!made) useFloat = false;
    }
    for (let s = 1; !made && s >= 1 / 8; s /= 2) made = tryTargets(Math.max(1, Math.round(cw * s)), Math.max(1, Math.round(ch * s)), true);
    if (!made) made = tryTargets(cw, ch, false);
    for (let s = 1 / 2; !made && s >= 1 / 8; s /= 2) made = tryTargets(Math.max(1, Math.round(cw * s)), Math.max(1, Math.round(ch * s)), false);
    if (made && (made.w !== w || made.h !== h || !made.levels.length) && !warned.has('targets')) {
      warned.add('targets');
      console.warn(`renderer: targets of ${w}x${h} with bloom are not complete here; drawing at ${made.w}x${made.h}${made.levels.length ? '' : ' with no bloom'}`);
    }
    if (!made && !warned.has('targets-none')) {
      warned.add('targets-none');
      console.error('renderer: no render target is complete here; nothing is drawn');
    }
    targets = { reqW: w, reqH: h, ...(made ?? { w: 0, h: 0, scene: null, levels: [] }) };
  }

  // First use, and after a restore: the objects of a lost context are gone with it (and
  // deleting them would only log an error), so they are forgotten, not deleted.
  // All or nothing: when a compile fails (a context lost during it, say) nothing is kept,
  // `fresh` stays true and the next draw tries again; one console error for a run of
  // failures. Returns whether the renderer is ready to draw.
  function setup() {
    const made = [];
    try {
      for (const source of [DOWN_SOURCE, UP_SOURCE, COMPOSITE_SOURCE]) made.push(compile(gl, VERTEX_SOURCE, source));
    } catch (e) {
      if (!gl.isContextLost()) for (const p of made) gl.deleteProgram(p);
      if (!setupFailed) console.error(`renderer: setup failed; it is tried again on a later frame: ${e.message}`);
      setupFailed = true;
      return false;
    }
    setupFailed = false;
    programs.clear();
    creaseTex.clear();
    targets = null;
    post = { down: made[0], up: made[1], comp: made[2] };
    useFloat = Boolean(allowFloat && gl.getExtension('EXT_color_buffer_float'));
    maxTexture = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096;
    maxRenderbuffer = Number(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)) || 4096;
    rendererName = readName();
    canvasW = 0;
    canvasH = 0;
    fresh = false;
    return true;
  }

  function sceneFor(id) {
    return scenes.find((s) => s.id === id) ?? scenes[0];
  }

  function programFor(scene) {
    if (programs.has(scene.id)) return { program: programs.get(scene.id), compiled: false };
    let p = null;
    try {
      p = compile(gl, VERTEX_SOURCE, assemble(leds.glsl, scene.glsl, TRACE_GLSL));
    } catch (e) {
      console.error(`renderer: the program for scene ${scene.id} did not compile: ${e.message}`);
    }
    programs.set(scene.id, p);
    return { program: p, compiled: true };
  }

  // Binds the target (null: the canvas), then puts exactly the given sources on units 0
  // and 1 and nothing else: no texture stays bound while it is the target (WebKit).
  function into(target, sources) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null);
    gl.viewport(0, 0, target ? target.w : canvasW, target ? target.h : canvasH);
    for (let unit = 0; unit < 2; unit++) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, sources[unit] ? sources[unit].tex : null);
    }
    gl.activeTexture(gl.TEXTURE0);
  }

  function currentScale() {
    if (fixedScale !== null && Number.isFinite(fixedScale)) return Math.min(1, Math.max(0.05, fixedScale));
    return SCALES[scaler.index];
  }

  function draw(settings, view, frame) {
    if (lost || gl.isContextLost()) return;
    if (fresh && !setup()) return;
    const t0 = performance.now();
    const scale = currentScale();
    const size = targetSize(frame && frame.width > 0 ? frame.width : canvas.clientWidth, frame && frame.height > 0 ? frame.height : canvas.clientHeight, frame && frame.dpr > 0 ? frame.dpr : (typeof window !== 'undefined' ? window.devicePixelRatio : 1), scale);
    if (size.canvasW !== canvasW || size.canvasH !== canvasH) {
      canvasW = size.canvasW;
      canvasH = size.canvasH;
      if (canvas.width !== canvasW) canvas.width = canvasW;
      if (canvas.height !== canvasH) canvas.height = canvasH;
    }
    let rebuilt = false;
    if (!targets || targets.reqW !== size.traceW || targets.reqH !== size.traceH) {
      buildTargets(size.traceW, size.traceH);
      rebuilt = true;
    }
    if (!targets.scene) return; // no complete target: never draw into an invalid one

    const scene = sceneFor(settings.scene);
    const { program, compiled } = programFor(scene);
    const trace = depthToTrace(settings.depth, scale);
    bounces = trace.bounces;
    const extra = solidExtras(settings.solid);
    const enc = useFloat ? 0 : 1;

    into(targets.scene, []);
    let ct = creaseTex.get(settings.solid);
    if (!ct) {
      ct = gl.createTexture();
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, ct);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, MAX_PLANES, MAX_PLANES, 0, gl.RGBA, gl.FLOAT, extra.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      creaseTex.set(settings.solid, ct);
    }
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, ct);
    gl.activeTexture(gl.TEXTURE0);
    if (program) {
      const values = {
        ...standardUniforms(settings, view, frame, { width: targets.w, height: targets.h }, leds.lamp(settings, frame)),
        ...scene.uniforms(settings, frame),
        ...leds.uniforms(settings, frame),
        uRndStyle: settings.style === 'dots' ? 1 : 0,
        uRndLeds: settings.leds,
        uRndRefl: trace.refl,
        uRndBounces: trace.bounces,
        uRndBright: settings.bright,
        uRndCrease: 2,
        uRndFrame: extra.frame,
        uRndScale: extra.scale,
        uRndDensity: extra.density,
        uRndFrameShare: extra.frameShare,
        uRndEnc: enc,
        uRndDebug: debug | 0,
      };
      missing = setUniforms(gl, program, values);
      if (missing.length && !warned.has(scene.id)) {
        warned.add(scene.id);
        console.warn(`renderer: no value for ${missing.join(', ')} (scene ${scene.id})`);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else {
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }

    // bloom: down the chain, then up it
    const L = targets.levels;
    for (let i = 0; i < L.length; i++) {
      const src = i === 0 ? targets.scene : L[i - 1].down;
      into(L[i].down, [src]);
      setUniforms(gl, post.down, { uRndSrc: 0, uRndOut: [L[i].down.w, L[i].down.h], uRndEnc: enc, uRndFirst: i === 0 ? 1 : 0, uRndThresh: BLOOM.thresh });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    for (let i = L.length - 2; i >= 0; i--) {
      const coarse = i === L.length - 2 ? L[i + 1].down : L[i + 1].up;
      into(L[i].up, [coarse, L[i].down]);
      setUniforms(gl, post.up, { uRndSrc: 0, uRndBase: 1, uRndOut: [L[i].up.w, L[i].up.h], uRndEnc: enc, uRndSpread: BLOOM.spread });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // with no bloom (a device whose bloom targets are not complete) the glow is weighed 0
    const glow = L.length > 1 ? L[0].up : L.length ? L[0].down : targets.scene;
    into(null, [targets.scene, glow]);
    const fade = frame && typeof frame.fade === 'number' ? Math.min(1, Math.max(0, frame.fade)) : 1;
    setUniforms(gl, post.comp, { uRndScene: 0, uRndGlow: 1, uRndOut: [canvasW, canvasH], uRndEnc: enc, uRndBloom: L.length ? BLOOM.strength / L.length : 0, uRndFadeV: fade, uRndExposure: BLOOM.exposure });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    into(null, []);
    // ends the frame on the GPU, so ms is the draw's real time
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    ms = performance.now() - t0;
    // a frame that compiled a program or made targets is not a measure of the picture
    if (!compiled && !rebuilt && fixedScale === null) scaler = stepScale(scaler, ms, performance.now() / 1000);
  }

  return {
    ok: true,
    draw,
    still(settings, view, frame) {
      if (lost || gl.isContextLost()) return Promise.reject(new Error('the WebGL context is lost'));
      try {
        draw(settings, view, frame);
      } catch (e) {
        return Promise.reject(e);
      }
      // encoded in the same task as the draw, so the picture is the one just drawn
      return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('toBlob gave nothing'))), 'image/png'));
    },
    info: () => ({
      renderer: rendererName,
      width: targets ? targets.w : 0,
      height: targets ? targets.h : 0,
      scale: currentScale(),
      bounces,
      floatTargets: useFloat,
      ms,
      missing: [...missing],
      canvasWidth: canvasW,
      canvasHeight: canvasH,
    }),
    dispose() {
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      if (gl.isContextLost()) return;
      freeTargets();
      for (const p of programs.values()) if (p) gl.deleteProgram(p);
      programs.clear();
      for (const t of creaseTex.values()) gl.deleteTexture(t);
      creaseTex.clear();
      if (post) for (const p of Object.values(post)) gl.deleteProgram(p);
      post = null;
      fresh = true;
    },
  };
}
