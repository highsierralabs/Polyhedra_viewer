// chunk: the LED chunk's GLSL. Owner: T03 (plans/T03-leds-sound.md, M1 and M2).
// GLSL_CONTRACT in src/contracts.js says what a chunk may do: it defines
// vec3 led_color(vec3 pos, float edge, float u); its own names start led_ and its
// uniforms uLed; it declares no output, version, precision or standard uniform.
//
// Written to compile fast. A host inlines led_color at every call site (Direct3D's compiler
// inlines everything; the fixture host has six sites), and the compile time grows with the
// body's size times the sites. So the body is small: everything that depends only on time
// is worked out in JavaScript (uLedP); each pattern's branch works out three numbers (x,
// where on the palette walk; b, the brightness; w, white added on top) and one led_pal
// call at the end turns them into colour. No noise function. A first version with a
// led_pal call and value noise in every branch took about 30 s to compile in Chromium on
// Direct3D 11 (plans/T03-leds-sound.md, Surprises).
//
// The uniforms (values from src/leds/index.js, uniforms()):
//   int   uLedPattern    the index of settings.pattern in PATTERNS
//   vec3  uLedPal0..3    the palette's four colours, hue already turned
//   float uLedRainbow    1: walk the hue wheel instead (the rainbow palette)
//   float uLedHue        the hue setting (used by the hue wheel only)
//   vec4  uLedP          this pattern's time terms for this frame (index.js, patternTerms):
//                        phases already wrapped, so the shader never sees a large time
//   float uLedKick       a palette offset that steps on each beat in sound mode (0..1)
//   float uLedGain       the overall brightness: 1 without sound; with sound the level and
//                        the beat
//   float uLedBands[16]  the spectrum's bands (with sound) or a slow synthetic signal
//   float uLedCount      LEDs per edge of the mean length (the host gives each edge its own count in led_n)
//   float uLedMid        the solid's midradius from its mean edge: pulse runs from an edge's middle to
//                        its ends as on a chord of that midradius and the edge's own length led_len
//
// The patterns, in PATTERNS order (each a few operations, called at every bounce):
//   0 rainbow   the palette laid across the solid by world position, drifting
//   1 cycle     the whole lamp drifts through the palette, a slight vertical gradient
//   2 chase     one comet a strip, head bright and whitish, a long fading tail, a base
//               dim enough for the comets to stand out and bright enough to show the lamp
//   3 pulse     waves of brightness from the middle of every edge out to its corners
//   4 sparkle   single LEDs (cells on a strip) flashing over a dim base; denser with the
//               treble in sound mode
//   5 duo       two palette colours on alternate half-edges; every 4 s they trade places,
//               each walking the palette to the other's colour; a gentle ripple runs
//               along the strips so it never stands still
//   6 solid     the palette's first colour (each edge a little apart), a slow breath;
//               each strip brightest at its middle, so the lattice keeps its shape
//   7 aurora    slow broad curtains from a warped field of sines in world position
//   8 spectrum  every edge a level meter from its middle out, fed by one of 16 bands
// GLSL lives in a template string: no backtick, no closing script tag and no HTML comment
// opener anywhere in the text.

export const LED_GLSL = `
uniform int uLedPattern;
uniform vec3 uLedPal0;
uniform vec3 uLedPal1;
uniform vec3 uLedPal2;
uniform vec3 uLedPal3;
uniform float uLedRainbow;
uniform float uLedHue;
uniform vec4 uLedP;
uniform float uLedKick;
uniform float uLedGain;
uniform float uLedBands[16];
uniform float uLedCount;
uniform float uLedMid;
// Set by the host before each led_color call: the LEDs on this edge and its length (an edge
// of a star is not the solid's mean length). On a Platonic or Archimedean solid they are
// uLedCount and the edge length, and the patterns are as they were.
float led_n = 1.0;
float led_len = 1.0;

vec3 led_pal(float x) {
  x = fract(x + uLedKick);
  if (uLedRainbow > 0.5) return psv_hue(x + uLedHue);
  float s = min(x, 0.9999999) * 4.0;
  float f = fract(s);
  f = f * f * (3.0 - 2.0 * f);
  vec3 a = s < 1.0 ? uLedPal0 : s < 2.0 ? uLedPal1 : s < 3.0 ? uLedPal2 : uLedPal3;
  vec3 b = s < 1.0 ? uLedPal1 : s < 2.0 ? uLedPal2 : s < 3.0 ? uLedPal3 : uLedPal0;
  return mix(a, b, f);
}

vec3 led_color(vec3 pos, float edge, float u) {
  vec4 P = uLedP;
  float h = psv_hash11(edge);
  float uc = clamp(u, 0.0, 1.0);
  float x = P.x;
  float b = 1.0;
  float w = 0.0;
  if (uLedPattern == 0) {
    x += dot(pos, vec3(0.42, 0.3, 0.2));
  } else if (uLedPattern == 1) {
    x += pos.y * 0.2;
  } else if (uLedPattern == 2) {
    float d = fract(P.x + h - u);
    float k = max(exp(-2.6 * d), smoothstep(0.96, 1.0, d));
    x = h + P.y;
    b = 0.16 + k;
    k *= k;
    w = 0.5 * k * k;
  } else if (uLedPattern == 3) {
    float hl = led_len * (uc - 0.5);
    float he = 0.5 * led_len;
    float r = clamp((sqrt(uLedMid * uLedMid + hl * hl) - uLedMid) / max(sqrt(uLedMid * uLedMid + he * he) - uLedMid, 1e-3), 0.0, 1.0);
    float v = 0.5 + 0.5 * cos(6.2831853 * (r - P.x));
    x = r * 0.3 + P.y;
    b = 0.2 + 0.95 * v * v * v;
  } else if (uLedPattern == 4) {
    float cu = uc * led_n;
    float cell = min(floor(cu), led_n - 1.0);
    float t = P.x + fract(h * 61.0 + cell * 0.618034) * 7.0;
    float n = floor(t);
    float on = step(psv_hash21(vec2(edge * 64.0 + cell, mod(n, 900.0))), P.z);
    float c = clamp(cu - cell, 0.0, 1.0);
    t -= n;
    float k = on * sqrt(4.0 * c * (1.0 - c)) * min(t * 16.0, 1.0) * exp(-6.0 * t);
    x = on > 0.5 ? fract(h * 7.0 + cell * 0.381966) : dot(pos, vec3(0.3, 0.2, 0.25));
    b = 0.2 + 1.6 * k;
    w = 0.85 * k;
  } else if (uLedPattern == 5) {
    x = 0.5 * mod(floor(min(uc, 0.999) * 2.0) + floor(h * 2.0), 2.0) + 0.5 * P.x;
    b = 0.8 + 0.2 * cos(6.2831853 * (uc * 2.0 - P.y));
  } else if (uLedPattern == 6) {
    x = 0.12 * h;
    b = P.x * (0.35 + 0.65 * sin(3.1415927 * uc));
  } else if (uLedPattern == 7) {
    vec3 q = pos * 2.2;
    float n = 0.5 + 0.5 * sin(q.x * 1.3 + 1.4 * sin(q.y * 1.1 + P.x) + P.x) * sin(q.z * 1.2 + 1.2 * sin(q.x * 0.9 - 2.0 * P.x) - P.x);
    x = n * 0.8 + pos.y * 0.25 + P.y;
    n = smoothstep(0.55, 0.85, n);
    b = 0.12 + 1.1 * n * sqrt(n);
  } else {
    float lv = uLedBands[int(h * 16.0) & 15];
    float d = abs(uc - 0.5) * 2.0;
    x = 0.15 + d * 0.5;
    b = 0.04 + 1.1 * (1.0 - smoothstep(lv - 0.08, lv, d));
  }
  return (led_pal(x) * b + w) * uLedGain;
}
`;
