// palettes: the eight palettes of PALETTES and how a pattern walks one. Owner: T03
// (plans/T03-leds-sound.md, M1).
//
// A palette is four linear colours walked as a loop: x in [0, 1) passes colour 0 at 0,
// colour 1 at 1/4, colour 2 at 1/2, colour 3 at 3/4, with a smoothstep between neighbours.
// `rainbow` is not four colours but the hue wheel (psv_hue in the shader, hueColour here),
// and the hue setting is added to x. For every other palette the hue setting turns each
// colour's hue in HSV (greys have none, so `white` stays white at any hue). The chunk's
// led_pal and palAt below are the same arithmetic.
//
// USAGE:  import { PALETTE_COLOURS, paletteColours, palAt, paletteMean, hueColour } from './palettes.js';
//   paletteColours(id, hue) -> { rainbow: boolean, colours: number[3][4] }  (hue 0..1)
//   palAt(pal, x, hue)       the colour of the walk at x (pal from paletteColours)
//   paletteMean(pal, hue)    the mean colour of the whole walk

/** The four colours of each palette, linear RGB. `rainbow` uses the hue wheel instead. */
export const PALETTE_COLOURS = {
  neon: [[0.55, 0.12, 1.0], [0.1, 0.3, 1.0], [0.05, 0.85, 1.0], [1.0, 0.15, 0.75]],
  rainbow: [[1, 0, 0], [0.5, 1, 0], [0, 1, 1], [0.5, 0, 1]],
  ice: [[0.7, 0.88, 1.0], [0.08, 0.55, 1.0], [0.06, 0.16, 0.95], [0.25, 1.0, 0.92]],
  ember: [[1.0, 0.07, 0.01], [1.0, 0.36, 0.02], [1.0, 0.68, 0.12], [0.75, 0.03, 0.03]],
  synth: [[1.0, 0.06, 0.5], [0.5, 0.06, 1.0], [0.04, 0.7, 1.0], [1.0, 0.38, 0.04]],
  forest: [[0.08, 0.9, 0.2], [0.55, 1.0, 0.08], [0.02, 0.5, 0.22], [0.08, 0.85, 0.6]],
  gold: [[1.0, 0.7, 0.14], [1.0, 0.45, 0.04], [1.0, 0.9, 0.5], [0.85, 0.32, 0.02]],
  white: [[0.8, 0.8, 0.8], [0.3, 0.3, 0.3], [0.8, 0.8, 0.8], [0.3, 0.3, 0.3]],
};

const fract = (x) => x - Math.floor(x);
const smooth = (f) => f * f * (3 - 2 * f);
const clamp01 = (x) => Math.min(1, Math.max(0, x));

/** The shader's psv_hue: a fully saturated colour around the hue circle. */
export function hueColour(h) {
  return [0, 2 / 3, 1 / 3].map((o) => clamp01(Math.abs(fract(h + o) * 6 - 3) - 1));
}

function rgbToHsv([r, g, b]) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 1e-9) {
    if (max === r) h = ((g - b) / d) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return [fract(h), max > 0 ? d / max : 0, max];
}

function hsvToRgb([h, s, v]) {
  const k = (n) => fract(n / 6 + h) * 6;
  const f = (n) => v - v * s * Math.max(0, Math.min(k(n), 4 - k(n), 1));
  return [f(5), f(3), f(1)];
}

/** A colour with its hue turned by `hue` of a turn (greys unchanged). */
export function shiftHue(c, hue) {
  if (!hue) return [...c];
  const [h, s, v] = rgbToHsv(c);
  return hsvToRgb([fract(h + hue), s, v]);
}

const cache = new Map();

/** The palette as the chunk receives it: the rainbow flag and four hue-shifted colours. */
export function paletteColours(id, hue = 0) {
  const key = `${id}|${hue}`;
  let pal = cache.get(key);
  if (!pal) {
    const base = PALETTE_COLOURS[id] ?? PALETTE_COLOURS.neon;
    const rainbow = id === 'rainbow';
    pal = { rainbow, hue, colours: rainbow ? base.map((c) => [...c]) : base.map((c) => shiftHue(c, hue)) };
    if (cache.size > 64) cache.clear();
    cache.set(key, pal);
  }
  return pal;
}

/** The walk at x (the chunk's led_pal without the beat kick, which the caller adds to x). */
export function palAt(pal, x) {
  const t = Math.min(fract(x), 0.9999999);
  if (pal.rainbow) return hueColour(t + pal.hue);
  const s = t * 4;
  const a = Math.min(3, Math.floor(s));
  const f = smooth(s - a);
  const A = pal.colours[a];
  const B = pal.colours[(a + 1) & 3];
  return [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f];
}

/** The mean of the whole walk (64 samples). */
export function paletteMean(pal) {
  if (pal.mean) return pal.mean;
  const m = [0, 0, 0];
  for (let i = 0; i < 64; i++) {
    const c = palAt(pal, (i + 0.5) / 64);
    m[0] += c[0] / 64; m[1] += c[1] / 64; m[2] += c[2] / 64;
  }
  pal.mean = m;
  return m;
}
