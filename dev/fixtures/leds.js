// leds: the fixture LED chunk. Owner: T00 (plans/T00-foundation.md, M3). Not the product
// (T03 writes src/leds): a LedChunk as the contract types it, with two patterns.
//   - hue by position (every pattern but 'solid'): psv_hue of the LED's world position,
//     the hue setting and a phase that advances by dt * speed, plus a little of u, so a
//     strip shows a gradient and the colour flows through the reflections without seams;
//   - one colour ('solid'): the palette's first colour, shifted by the hue setting.
// With frame.audio.on the brightness follows frame.audio.level (0.5 to 1.5 times), which
// exercises the AudioFrame path.
//
// USAGE:  import { leds } from '../fixtures/leds.js';
//         leds.glsl, leds.uniforms(settings, frame), leds.lamp(settings, frame)

const BASE = { neon: [1, 0.1, 0.8], rainbow: [1, 0.2, 0.1], ice: [0.3, 0.8, 1], ember: [1, 0.35, 0.05], synth: [0.7, 0.2, 1], forest: [0.2, 1, 0.4], gold: [1, 0.75, 0.2], white: [1, 1, 1] };

function hue(h) {
  const f = (o) => Math.min(1, Math.max(0, Math.abs((((h + o) % 1) + 1) % 1 * 6 - 3) - 1));
  return [f(0), f(2 / 3), f(1 / 3)];
}

function rotate(c, h) {
  // turn a colour around the grey axis by h of a turn (a cheap hue shift)
  const a = h * Math.PI * 2;
  const k = Math.cos(a);
  const s = Math.sin(a);
  const t = (1 - k) / 3;
  const q = Math.sqrt(1 / 3) * s;
  const m = [[k + t, t - q, t + q], [t + q, k + t, t - q], [t - q, t + q, k + t]];
  return m.map((row) => Math.max(0, row[0] * c[0] + row[1] * c[1] + row[2] * c[2]));
}

let phase = 0;
let lastTime = null;

export const leds = {
  glsl: `
uniform int uLedMode;
uniform float uLedPhase;
uniform float uLedHue;
uniform vec3 uLedColor;
uniform float uLedGain;
vec3 led_color(vec3 pos, float edge, float u) {
  if (uLedMode == 1) return uLedColor * uLedGain;
  float h = dot(pos, vec3(0.31, 0.17, 0.23)) + uLedHue + uLedPhase + u * 0.15;
  return psv_hue(h) * uLedGain;
}
`,
  uniforms(settings, frame) {
    if (lastTime !== frame.time) {
      phase = (phase + (frame.dt || 0) * settings.speed * 0.08) % 1;
      lastTime = frame.time;
    }
    const gain = frame.audio && frame.audio.on ? 0.5 + frame.audio.level : 1;
    return {
      uLedMode: settings.pattern === 'solid' ? 1 : 0,
      uLedPhase: phase,
      uLedHue: settings.hue,
      uLedColor: rotate(BASE[settings.palette] ?? BASE.neon, settings.hue),
      uLedGain: gain,
    };
  },
  lamp(settings, frame) {
    const gain = frame.audio && frame.audio.on ? 0.5 + frame.audio.level : 1;
    if (settings.pattern === 'solid') return rotate(BASE[settings.palette] ?? BASE.neon, settings.hue).map((x) => x * gain * 0.3);
    const c = hue(phase + settings.hue);
    return c.map((x) => (0.25 + 0.1 * x) * gain);
  },
};
