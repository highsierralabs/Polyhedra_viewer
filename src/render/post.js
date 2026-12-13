// post: the bloom and the composite, as three small programs of their own (not assembled
// from chunks). Owner: T01 (plans/T01-renderer.md). architecture.md D-12.
//
//   DOWN_SOURCE       a 5-tap downsample of uRndSrc into a target half its size; on the
//                     first level (uRndFirst 1) only what is over uRndThresh passes, each
//                     tap weighted by 1 / (1 + its brightness) so that one bright pixel
//                     cannot flicker the whole glow (a Karis average)
//   UP_SOURCE         this level's downsample (uRndBase) plus a 3x3 tent of the coarser,
//                     already summed level (uRndSrc) times uRndSpread
//   COMPOSITE_SOURCE  the traced picture plus uRndBloom times the summed glow, times the
//                     show's fade; tone mapped so that a saturated LED stays saturated
//                     (the largest channel is mapped and the others keep their ratio to
//                     it, with a little of a per-channel curve for very bright cores) and
//                     black stays black (a soft toe under about 0.002, then the sRGB curve
//                     with its linear foot); a dither of under one step where the picture
//                     is not black
// uRndEnc 1 means the targets are 8-bit and hold c / (1 + c); every pass decodes and
// encodes. No backtick anywhere in the text.

const HEAD = `#version 300 es
precision highp float;
precision highp int;
uniform float uRndEnc;
uniform vec2 uRndOut;
out vec4 rnd_o;
vec3 rnd_dec(vec3 e) { return uRndEnc > 0.5 ? e / max(1.0 - e, vec3(1e-3)) : e; }
vec3 rnd_enc(vec3 c) { return uRndEnc > 0.5 ? c / (1.0 + c) : c; }
`;

export const DOWN_SOURCE = `${HEAD}
uniform sampler2D uRndSrc;
uniform float uRndFirst;
uniform float uRndThresh;
vec3 rnd_tap(vec2 uv, float base, inout float wsum) {
  vec3 c = rnd_dec(texture(uRndSrc, uv).rgb);
  float w = base;
  if (uRndFirst > 0.5) {
    float l = max(c.r, max(c.g, c.b));
    c *= max(l - uRndThresh, 0.0) / max(l, 1e-4);
    w /= 1.0 + max(c.r, max(c.g, c.b));
  }
  wsum += w;
  return c * w;
}
void main() {
  vec2 uv = gl_FragCoord.xy / uRndOut;
  vec2 h = 1.0 / vec2(textureSize(uRndSrc, 0));
  float ws = 0.0;
  vec3 s = rnd_tap(uv, 4.0, ws);
  s += rnd_tap(uv + vec2(-h.x, -h.y), 1.0, ws);
  s += rnd_tap(uv + vec2(h.x, -h.y), 1.0, ws);
  s += rnd_tap(uv + vec2(-h.x, h.y), 1.0, ws);
  s += rnd_tap(uv + vec2(h.x, h.y), 1.0, ws);
  rnd_o = vec4(rnd_enc(s / max(ws, 1e-6)), 1.0);
}
`;

export const UP_SOURCE = `${HEAD}
uniform sampler2D uRndSrc;
uniform sampler2D uRndBase;
uniform float uRndSpread;
vec3 rnd_t(vec2 uv) { return rnd_dec(texture(uRndSrc, uv).rgb); }
void main() {
  vec2 uv = gl_FragCoord.xy / uRndOut;
  vec2 h = 1.0 / vec2(textureSize(uRndSrc, 0));
  vec3 s = rnd_t(uv) * 4.0;
  s += (rnd_t(uv + vec2(h.x, 0.0)) + rnd_t(uv - vec2(h.x, 0.0)) + rnd_t(uv + vec2(0.0, h.y)) + rnd_t(uv - vec2(0.0, h.y))) * 2.0;
  s += rnd_t(uv + h) + rnd_t(uv - h) + rnd_t(uv + vec2(h.x, -h.y)) + rnd_t(uv + vec2(-h.x, h.y));
  vec3 base = rnd_dec(texture(uRndBase, uv).rgb);
  rnd_o = vec4(rnd_enc(base + s / 16.0 * uRndSpread), 1.0);
}
`;

export const COMPOSITE_SOURCE = `${HEAD}
uniform sampler2D uRndScene;
uniform sampler2D uRndGlow;
uniform float uRndBloom;
uniform float uRndFadeV;
uniform float uRndExposure;
float rnd_srgb(float x) { return x <= 0.0031308 ? 12.92 * x : 1.055 * pow(x, 1.0 / 2.4) - 0.055; }
vec3 rnd_tone(vec3 c) {
  c = max(c, vec3(0.0)) * uRndExposure;
  c = c * c / (c + 0.002);
  float m = max(c.r, max(c.g, c.b));
  float mt = 1.0 - exp(-1.4 * m);
  vec3 hp = c * (mt / max(m, 1e-6));
  vec3 pc = 1.0 - exp(-1.4 * c);
  return mix(hp, pc, 0.15 + 0.35 * smoothstep(1.5, 6.0, m));
}
void main() {
  vec2 uv = gl_FragCoord.xy / uRndOut;
  vec3 c = rnd_dec(texture(uRndScene, uv).rgb) + uRndBloom * rnd_dec(texture(uRndGlow, uv).rgb);
  c = rnd_tone(c * uRndFadeV);
  vec3 o = vec3(rnd_srgb(c.r), rnd_srgb(c.g), rnd_srgb(c.b));
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  o += n / 255.0 * step(vec3(2.0 / 255.0), o);
  rnd_o = vec4(clamp(o, 0.0, 1.0), 1.0);
}
`;
