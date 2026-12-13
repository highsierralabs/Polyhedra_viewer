// host: the fixture renderer. Owner: T00 (plans/T00-foundation.md, M3). Not the product:
// a one-pass stand-in for src/render (T01) with every member of the contract's Renderer,
// so that a scene (T02), the LED chunk (T03), a camera (T04) or the controls (T05) can be
// seen running without any sibling's code. T06 replaces it with src/render.
//
// It honours the GLSL chunk contract exactly as architecture.md §3 "GLSL assembly" says:
// the program is GLSL_HEADER + GLSL_COMMON + leds.glsl + one scene's glsl + the host's own
// source (assemble in src/core/glsl.js); one program per scene id, compiled on first use;
// every active uniform is set by name through setUniforms (src/core/gl.js) from the
// standard uniforms, the scene's uniforms(), the LED chunk's uniforms() and the host's own
// uRnd values. An active uniform that nothing gave a value is named once in a console
// warning ("fixture host: no value for ..."), which is how a chunk's author learns of a
// missing value.
//
// The trace is the prototype's (.tmp/proto/proto.html) without bloom: the eye inside the
// solid or entering through a glass face; at each wall the edge distance from the planes
// (psv_edge); frame bars end the ray; glass lets a little of scn_env through and reflects;
// LED widths grow with the distance travelled and their brightness falls in proportion.
// Strips are a line centred on the edge; dots are one row of round lights on the edge
// itself (settings.leds a edge), each passed to led_color with its centre's pos and u.
// A scn_hit nearer than the lamp is drawn as h.color plus h.gloss times the lamp seen in
// the reflected ray (a short trace) or scn_env. Tone mapping: 1 - exp(-1.6 c), then
// gamma 2.2, times uFade.
//
// USAGE:  import { createRenderer } from '../fixtures/host.js';
//         const renderer = createRenderer(canvas, { scenes, leds });
//           scenes: an array of Scene (the one whose id is settings.scene is used; when no
//                   scene has that id, the first one is)
//           leds:   a LedChunk
//         renderer.ok, draw(settings, view, frame), still(...) -> Promise<Blob>, info(), dispose()
//         info() also has `missing`: the uniforms of the last program that had no value.
//         The canvas is sized to its CSS size times min(devicePixelRatio, 2) (never 0).
// OUTPUT: a console warning per program with uniforms that had no value; nothing else.

import { CONTEXT_ATTRIBUTES } from '../../src/contracts.js';
import { compile, setUniforms, standardUniforms } from '../../src/core/gl.js';
import { VERTEX_SOURCE, assemble } from '../../src/core/glsl.js';

export const HOST_GLSL = `
uniform int uRndStyle;
uniform float uRndLeds;
uniform float uRndRefl;
uniform int uRndBounces;
uniform float uRndBright;
out vec4 rnd_out;
const float RND_FRAME = 0.035;

vec3 rnd_led(vec3 p, float d, float u, float edge, float aa) {
  float halo = 0.05 / (1.0 + (d / 0.045) * (d / 0.045));
  if (uRndStyle == 0) {
    float w = 0.009;
    float we = max(w, aa);
    float core = smoothstep(we + aa, we - aa, abs(d)) * (w / we);
    return led_color(p, edge, clamp(u, 0.0, 1.0)) * (core * 2.2 + halo) * uRndBright;
  }
  float k = max(uRndLeds, 1.0);
  float cell = floor(clamp(u, 0.0, 0.99999) * k);
  float cu = (cell + 0.5) / k;
  int lo = int(floor(edge / 20.0 + 0.001));
  int hi = int(edge + 0.5) - lo * 20;
  vec3 nl = uPlaneN[lo];
  vec3 nh = uPlaneN[hi];
  vec3 e = normalize(cross(nl, nh));
  vec3 m = (nl + nh) * uInradius / (1.0 + dot(nl, nh));
  vec3 centre = m + e * (cu - 0.5) * uEdgeLen;
  float dd = length(p - centre);
  float r = 0.011;
  float re = max(r, aa);
  float core = smoothstep(re + aa, re - aa, dd) * (r * r / (re * re));
  return led_color(centre, edge, cu) * (core * 3.5 + 0.35 * halo + 0.02 / (1.0 + (dd / 0.02) * (dd / 0.02))) * uRndBright;
}

vec3 rnd_room(vec3 p, vec3 d, float dist, int bounces) {
  vec3 col = vec3(0.0);
  vec3 thr = vec3(1.0);
  for (int b = 0; b < 48; b++) {
    if (b >= bounces) break;
    int f;
    float t = psv_exit(p, d, f);
    if (t > 1e8) break;
    p += d * t;
    dist += t;
    float de;
    float u;
    float edge;
    psv_edge(p, f, de, u, edge);
    float aa = uPixel * dist * 1.2;
    col += thr * rnd_led(p, de, u, edge, aa);
    float fm = smoothstep(RND_FRAME + aa, RND_FRAME - aa, de);
    col += thr * fm * vec3(0.004, 0.004, 0.006);
    thr *= 1.0 - fm;
    col += thr * (1.0 - uRndRefl) * 0.35 * scn_env(d);
    thr *= uRndRefl * vec3(0.97, 0.985, 1.0);
    d = reflect(d, uPlaneN[f]);
    if (max(thr.x, max(thr.y, thr.z)) < 0.003) break;
  }
  return col;
}

vec3 rnd_glass(vec3 ro, vec3 rd, float t, int f, float dist0, int bounces) {
  vec3 p = ro + rd * t;
  float de;
  float u;
  float edge;
  psv_edge(p, f, de, u, edge);
  float aa = uPixel * (dist0 + t) * 1.2;
  float fm = smoothstep(RND_FRAME * 0.9 + aa, RND_FRAME * 0.9 - aa, de);
  vec3 n = uPlaneN[f];
  float fr = 0.04 + 0.5 * pow(1.0 - clamp(dot(-rd, n), 0.0, 1.0), 5.0);
  vec3 r = reflect(rd, n);
  vec3 glass = fr * scn_env(r) * 3.0 + (1.0 - fr) * 0.8 * rnd_room(p, rd, dist0 + t, bounces);
  vec3 frame = vec3(0.006, 0.006, 0.009) + 0.25 * scn_env(r);
  return mix(glass, frame, fm);
}

void main() {
  vec3 ro = uCamPos;
  vec3 rd = psv_ray(gl_FragCoord.xy);
  vec3 col;
  if (psv_inside(ro)) {
    col = rnd_room(ro, rd, 0.0, uRndBounces);
  } else {
    float tl;
    int f;
    bool lamp = psv_enter(ro, rd, tl, f);
    ScnHit h;
    h.t = 1e9;
    h.n = vec3(0.0, 1.0, 0.0);
    h.color = vec3(0.0);
    h.gloss = 0.0;
    bool sh = scn_hit(ro, rd, h);
    if (sh && (!lamp || h.t < tl)) {
      vec3 p = ro + rd * h.t + h.n * 1e-3;
      vec3 r = reflect(rd, h.n);
      vec3 seen = scn_env(r);
      float t2;
      int f2;
      if (h.gloss > 0.0 && psv_enter(p, r, t2, f2)) seen = rnd_glass(p, r, t2, f2, h.t, 6);
      col = h.color + h.gloss * seen;
    } else if (lamp) {
      col = rnd_glass(ro, rd, tl, f, 0.0, uRndBounces);
    } else {
      col = scn_background(ro, rd);
    }
  }
  col = max(col, vec3(0.0)) * uFade;
  col = 1.0 - exp(-col * 1.6);
  rnd_out = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}
`;

/** The fixture's own reading of depth: mirror reflectance and the bounce limit. */
export function depthToTrace(depth) {
  const d = Math.min(1, Math.max(0, depth));
  return { refl: 0.55 + 0.4 * d, bounces: Math.round(2 + 46 * d * d) };
}

export function createRenderer(canvas, { scenes, leds }) {
  const gl = canvas.getContext('webgl2', CONTEXT_ATTRIBUTES);
  const noop = {
    ok: false,
    draw() {},
    still: () => Promise.reject(new Error('no WebGL2')),
    info: () => ({ renderer: 'no WebGL2', width: 0, height: 0, scale: 1, bounces: 0, floatTargets: false, ms: 0, missing: [] }),
    dispose() {},
  };
  if (!gl) return noop;
  const programs = new Map();
  const warned = new Set();
  const pixel = new Uint8Array(4);
  let width = 0;
  let height = 0;
  let ms = 0;
  let bounces = 0;
  let missing = [];
  let lost = false;
  const firefox = /firefox/i.test(navigator.userAgent);
  const dbg = firefox ? null : gl.getExtension('WEBGL_debug_renderer_info');
  const rendererName = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER));

  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });
  canvas.addEventListener('webglcontextrestored', () => { programs.clear(); lost = false; });

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round((canvas.clientWidth || 1) * dpr));
    const h = Math.max(1, Math.round((canvas.clientHeight || 1) * dpr));
    if (w !== width || h !== height) {
      width = w;
      height = h;
      canvas.width = w;
      canvas.height = h;
    }
  }

  function sceneFor(id) {
    return scenes.find((s) => s.id === id) ?? scenes[0];
  }

  function programFor(scene) {
    let p = programs.get(scene.id);
    if (!p) {
      p = compile(gl, VERTEX_SOURCE, assemble(leds.glsl, scene.glsl, HOST_GLSL));
      programs.set(scene.id, p);
    }
    return p;
  }

  function draw(settings, view, frame) {
    if (lost) return;
    resize();
    const scene = sceneFor(settings.scene);
    const program = programFor(scene);
    const trace = depthToTrace(settings.depth);
    bounces = trace.bounces;
    const values = {
      ...standardUniforms(settings, view, frame, { width, height }, leds.lamp(settings, frame)),
      ...scene.uniforms(settings, frame),
      ...leds.uniforms(settings, frame),
      uRndStyle: settings.style === 'dots' ? 1 : 0,
      uRndLeds: settings.leds,
      uRndRefl: trace.refl,
      uRndBounces: trace.bounces,
      uRndBright: settings.bright,
    };
    const t0 = performance.now();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    missing = setUniforms(gl, program, values);
    if (missing.length && !warned.has(scene.id)) {
      warned.add(scene.id);
      console.warn(`fixture host: no value for ${missing.join(', ')} (scene ${scene.id})`);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // ends the frame on the GPU, so ms is the draw's real time
    ms = performance.now() - t0;
  }

  return {
    ok: true,
    draw,
    still(settings, view, frame) {
      draw(settings, view, frame);
      return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('toBlob gave nothing'))), 'image/png'));
    },
    info: () => ({ renderer: rendererName, width, height, scale: 1, bounces, floatTargets: false, ms, missing: [...missing] }),
    dispose() {
      for (const p of programs.values()) gl.deleteProgram(p);
      programs.clear();
    },
  };
}
