// leds: the LED show as the contract's LedChunk. Owner: T03 (plans/T03-leds-sound.md).
//
// USAGE:  import { leds, createLeds } from './leds/index.js';
//   leds                  the one LedChunk the product uses: { glsl, uniforms, lamp, ... }
//   createLeds()          a fresh LedChunk with its own clock (unit tests, dev pages)
//   leds.glsl             defines led_color (src/leds/chunk.js says what each pattern does)
//   leds.uniforms(settings, frame) -> a value for every uLed uniform the chunk declares
//   leds.lamp(settings, frame)     -> [r, g, b], the mean of what the LEDs show now (linear,
//                                     before the brightness setting)
//   leds.clock()          the animation clock, seconds at speed 1 (for checks)
//   leds.mirror(settings, pos, edge, u)  led_color as JavaScript, at the last frame's state
//                         (unit tests and the probe page)
//
// Time. The chunk keeps its own clock: each new frame.time advances it by
// frame.dt * settings.speed (times 0.5 + 1.5 * level in sound mode, so loud music runs the
// patterns faster). uniforms() and lamp() may both be called for one frame, in either order
// and more than once (a still draws the frame again): the clock moves once per distinct
// frame.time. Speed 0 holds every pattern still; a change of speed changes only how fast
// the clock runs from now on, so the picture never jumps. The shader never sees the clock:
// patternTerms turns it into wrapped phases (uLedP), so precision does not decay over a
// long run.
//
// Sound (frame.audio.on): the brightness follows the level (uLedGain 0.4 + 0.9 level + 0.3
// beat, eased over about 60 ms so turning sound on or off fades rather than jumps); each
// beat onset kicks the palette walk on by 0.08, eased over about 120 ms; sparkle grows
// denser with the treble; spectrum shows frame.audio.bands. Without sound spectrum's bands
// are a slow synthetic signal from the clock. The beat kick and the gain move with sound
// even at speed 0 (sound mode is driven by the sound).
//
// lamp(): for chase and sparkle the expected value of the pattern's arithmetic; for the
// others the mean of the JavaScript mirror of led_color over points along every edge of
// the solid (16 an edge). dev/leds/probe.js compares it with the shader's own output.

import { PATTERNS } from '../contracts.js';
import { solidData } from '../core/solids.js';
import { LED_GLSL } from './chunk.js';
import { paletteColours, paletteMean, palAt } from './palettes.js';

const TAU = Math.PI * 2;
const fract = (x) => x - Math.floor(x);
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- the shader's hashes, mirrored (src/core/glsl.js GLSL_COMMON) ----
const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);
const bits = (x) => { f32[0] = x; return u32[0]; };
function mix32(x) {
  x = (x ^ (x >>> 16)) >>> 0; x = Math.imul(x, 0x7feb352d) >>> 0;
  x = (x ^ (x >>> 15)) >>> 0; x = Math.imul(x, 0x846ca68b) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}
const u01 = (x) => (x >>> 8) / 16777216;
export const hash11 = (x) => u01(mix32((bits(x) ^ 0x9e3779b9) >>> 0));
const hash21 = (x, y) => u01(mix32((bits(x) ^ mix32((bits(y) + 0x632be5ab) >>> 0)) >>> 0));
const f = Math.fround;

// ---- points along every edge of a solid (lamp's sample, and pulse's midradius) ----
const PER_EDGE = 16;
const sampleCache = new Map();
export function solidSamples(id, perEdge = PER_EDGE) {
  const key = `${id}|${perEdge}`;
  let s = sampleCache.get(key);
  if (s) return s;
  const data = solidData(id);
  const points = [];
  // samples along each crease in proportion to its length (a star's creases differ), so the
  // lamp's average weighs each by the light it gives
  data.creases.forEach((c) => {
    const k = Math.max(2, Math.round((perEdge * c.len) / data.edge));
    for (let j = 0; j < k; j++) {
      const u = (j + 0.5) / k;
      points.push({ pos: [0, 1, 2].map((i) => c.a[i] + (c.b[i] - c.a[i]) * u), edge: c.id, u, len: c.len });
    }
  });
  s = { points, edgeIds: data.edgeIds, mid: Math.sqrt(Math.max(0, 1 - (data.edge / 2) ** 2)), edge: data.edge };
  sampleCache.set(key, s);
  return s;
}

// ---- expected values of chase's and sparkle's profiles (numerical, once) ----
function meanOver(fn, n = 4000) {
  let s = 0;
  for (let i = 0; i < n; i++) s += fn((i + 0.5) / n);
  return s / n;
}
const comet = (d) => Math.max(Math.exp(-2.6 * d), smoothstep(0.96, 1, d));
// the dim bases under chase's comets and sparkle's flashes (chunk.js keeps the same numbers)
const CHASE_BASE = 0.16;
const SPARKLE_BASE = 0.2;
const CHASE_B = meanOver(comet);
const CHASE_B4 = meanOver((d) => comet(d) ** 4);
const SPARKLE_FLASH = meanOver((t) => Math.min(t * 16, 1) * Math.exp(-6 * t));
const SPARKLE_WIN = meanOver((c) => Math.sqrt(4 * c * (1 - c)));

/** The synthetic spectrum used without sound: 16 slow levels from the clock. */
export function syntheticBands(clock, out = new Array(16)) {
  for (let i = 0; i < 16; i++) {
    const v = 0.42 + 0.28 * Math.sin(clock * (0.55 + 0.09 * i) + i * 1.7) + 0.18 * Math.sin(clock * (1.3 - 0.04 * i) + i * 0.6);
    out[i] = clamp(v, 0, 1);
  }
  return out;
}

/**
 * uLedP: a pattern's time terms at clock T (seconds at speed 1), phases wrapped here in
 * double precision. dens: sparkle's density.
 */
export function patternTerms(pattern, T, dens = 0.25) {
  switch (pattern) {
    case 0: return [fract(-T * 0.1), 0, 0, 0];
    case 1: return [fract(T * 0.05), 0, 0, 0];
    case 2: return [fract(T * 0.45), fract(T * 0.02), 0, 0];
    case 3: return [fract(T * 0.3), fract(-T * 0.05), 0, 0];
    case 4: return [(T * 1.5) % 900, 0, dens, 0];
    case 5: return [smoothstep(0.25, 0.75, 0.5 - 0.5 * Math.cos(TAU * fract(T * 0.125))), fract(T * 0.5), 0, 0];
    case 6: return [0.72 + 0.28 * Math.sin(TAU * fract(T / 6)), 0, 0, 0];
    case 7: return [TAU * fract(T / 60), fract(T * 0.02), 0, 0];
    default: return [0, 0, 0, 0];
  }
}

const PATTERN_INDEX = Object.fromEntries(PATTERNS.map((p, i) => [p.id, i]));

/** A LedChunk with its own clock. */
export function createLeds() {
  let clock = 0;
  let lastTime = null;
  let kick = 0;
  let kickTarget = 0;
  let gain = 1;
  let prevBeat = 0;
  let bands = syntheticBands(0);
  let treble = 0;

  function step(settings, frame) {
    const time = frame && typeof frame.time === 'number' ? frame.time : 0;
    if (time === lastTime) return;
    lastTime = time;
    const dt = clamp(Number(frame && frame.dt) || 0, 0, 0.25);
    const a = frame && frame.audio && frame.audio.on ? frame.audio : null;
    const level = a ? clamp(Number(a.level) || 0, 0, 1) : 0;
    const beat = a ? clamp(Number(a.beat) || 0, 0, 1) : 0;
    const speed = clamp(Number(settings.speed) || 0, 0, 2);
    clock += dt * speed * (a ? 0.5 + 1.5 * level : 1);
    if (a && beat > 0.5 && prevBeat <= 0.5) kickTarget += 0.08;
    prevBeat = beat;
    kick += (kickTarget - kick) * (1 - Math.exp(-dt / 0.12));
    if (kickTarget >= 1) { kickTarget -= 1; kick -= 1; }
    const target = a ? 0.4 + 0.9 * level + 0.3 * beat : 1;
    gain += (target - gain) * (1 - Math.exp(-dt / 0.06));
    treble = a ? clamp(Number(a.treble) || 0, 0, 1) : 0;
    if (a && a.bands && a.bands.length >= 16) bands = Array.from(a.bands, (v) => clamp(Number(v) || 0, 0, 1)).slice(0, 16);
    else bands = syntheticBands(clock);
  }

  function frameState(settings) {
    const samples = solidSamples(settings.solid);
    const pattern = PATTERN_INDEX[settings.pattern] ?? 0;
    const dens = 0.25 + 0.5 * treble;
    return {
      pattern,
      pal: paletteColours(settings.palette, clamp(Number(settings.hue) || 0, 0, 1)),
      P: patternTerms(pattern, clock, dens),
      kick: fract(kick),
      bands,
      mid: samples.mid,
      samples,
      count: Number(settings.leds) || 14,
      dens,
    };
  }

  // The chunk's led_color, mirrored, without uLedGain (the caller multiplies).
  // n: the LEDs on this edge, len: its length (the host's led_n and led_len); by default the
  // solid's count and mean length.
  function ledColor(st, pos, edge, u, len = st.samples.edge) {
    const nLed = Math.max(1, Math.floor((len * st.count) / st.samples.edge + 0.5));
    const P = st.P;
    const h = hash11(edge);
    const uc = clamp(u, 0, 1);
    let x = P[0];
    let b = 1;
    let w = 0;
    switch (st.pattern) {
      case 0: x += pos[0] * 0.42 + pos[1] * 0.3 + pos[2] * 0.2; break;
      case 1: x += pos[1] * 0.2; break;
      case 2: {
        const k = comet(fract(P[0] + h - u));
        x = h + P[1]; b = CHASE_BASE + k; w = 0.5 * k ** 4;
        break;
      }
      case 3: {
        const hl = len * (uc - 0.5);
        const he = 0.5 * len;
        const r = clamp((Math.sqrt(st.mid * st.mid + hl * hl) - st.mid) / Math.max(Math.sqrt(st.mid * st.mid + he * he) - st.mid, 1e-3), 0, 1);
        const v = 0.5 + 0.5 * Math.cos(TAU * (r - P[0]));
        x = r * 0.3 + P[1]; b = 0.2 + 0.95 * v * v * v;
        break;
      }
      case 4: {
        const cu = uc * nLed;
        const cell = Math.min(Math.floor(cu), nLed - 1);
        let t = f(P[0]) + fract(h * 61 + cell * 0.618034) * 7;
        const n = Math.floor(t);
        const on = hash21(edge * 64 + cell, n % 900) <= P[2] ? 1 : 0;
        const c = clamp(cu - cell, 0, 1);
        t -= n;
        const k = on * Math.sqrt(4 * c * (1 - c)) * Math.min(t * 16, 1) * Math.exp(-6 * t);
        x = on ? fract(h * 7 + cell * 0.381966) : pos[0] * 0.3 + pos[1] * 0.2 + pos[2] * 0.25;
        b = SPARKLE_BASE + 1.6 * k; w = 0.85 * k;
        break;
      }
      case 5:
        x = 0.5 * ((Math.floor(Math.min(uc, 0.999) * 2) + Math.floor(h * 2)) % 2) + 0.5 * P[0];
        b = 0.8 + 0.2 * Math.cos(TAU * (uc * 2 - P[1]));
        break;
      case 6: x = 0.12 * h; b = P[0] * (0.35 + 0.65 * Math.sin(Math.PI * uc)); break;
      case 7: {
        const q = [pos[0] * 2.2, pos[1] * 2.2, pos[2] * 2.2];
        const a = P[0];
        const n = 0.5 + 0.5 * Math.sin(q[0] * 1.3 + 1.4 * Math.sin(q[1] * 1.1 + a) + a) * Math.sin(q[2] * 1.2 + 1.2 * Math.sin(q[0] * 0.9 - 2 * a) - a);
        x = n * 0.8 + pos[1] * 0.25 + P[1];
        const m = smoothstep(0.55, 0.85, n);
        b = 0.12 + 1.1 * m * Math.sqrt(m);
        break;
      }
      default: {
        const lv = st.bands[Math.floor(h * 16) & 15];
        const d = Math.abs(uc - 0.5) * 2;
        x = 0.15 + d * 0.5; b = 0.04 + 1.1 * (1 - smoothstep(lv - 0.08, lv, d));
      }
    }
    const c = palAt(st.pal, x + st.kick);
    return [c[0] * b + w, c[1] * b + w, c[2] * b + w];
  }

  return {
    glsl: LED_GLSL,
    uniforms(settings, frame) {
      step(settings, frame);
      const st = frameState(settings);
      return {
        uLedPattern: st.pattern,
        uLedPal0: st.pal.colours[0],
        uLedPal1: st.pal.colours[1],
        uLedPal2: st.pal.colours[2],
        uLedPal3: st.pal.colours[3],
        uLedRainbow: st.pal.rainbow ? 1 : 0,
        uLedHue: st.pal.hue,
        uLedP: st.P,
        uLedKick: st.kick,
        uLedGain: gain,
        uLedBands: [...st.bands],
        uLedCount: clamp(st.count, 1, 64),
        uLedMid: st.mid,
      };
    },
    lamp(settings, frame) {
      step(settings, frame);
      const st = frameState(settings);
      const out = [0, 0, 0];
      if (st.pattern === 2) {
        // chase: each edge's colour times the comet's mean brightness, and the white head
        const ids = st.samples.edgeIds;
        for (const id of ids) {
          const c = palAt(st.pal, hash11(id) + st.P[1] + st.kick);
          for (let k = 0; k < 3; k++) out[k] += (c[k] * (CHASE_BASE + CHASE_B)) / ids.length;
        }
        for (let k = 0; k < 3; k++) out[k] += 0.5 * CHASE_B4;
      } else if (st.pattern === 4) {
        // sparkle: the dim base and the expected flashes
        const m = paletteMean(st.pal);
        const flash = st.dens * (settings.style === 'dots' ? 1 : SPARKLE_WIN) * SPARKLE_FLASH;
        for (let k = 0; k < 3; k++) out[k] = m[k] * (SPARKLE_BASE + 1.6 * flash) + 0.85 * flash;
      } else {
        const pts = st.samples.points;
        for (const p of pts) {
          const c = ledColor(st, p.pos, p.edge, p.u, p.len);
          out[0] += c[0]; out[1] += c[1]; out[2] += c[2];
        }
        for (let k = 0; k < 3; k++) out[k] /= pts.length;
      }
      return out.map((v) => v * gain);
    },
    clock: () => clock,
    mirror(settings, pos, edge, u, len) {
      const st = frameState(settings);
      return ledColor(st, pos, edge, u, len ?? st.samples.edge).map((v) => v * gain);
    },
  };
}

/** The LED chunk the product uses. */
export const leds = createLeds();
