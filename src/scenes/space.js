// space: the outer-space setting. Owner: T02 (plans/T02-scenes.md, M2). A Scene as
// src/contracts.js types it.
//
// What is drawn (all by direction only: space is infinitely far, so it turns with the view
// and never moves with the eye's position):
//   - stars in two layers (a sparse layer of brighter, larger stars and a dense layer of
//     faint ones). Each star is anchored to a cell of a cube map of directions (six faces,
//     a grid on each): its place, size, brightness and colour come from a hash of its cell,
//     so a star stays where it is as the view turns. Each is a round Gaussian measured in
//     angle (not in cube-map units), at least 0.8 of a pixel wide (uPixel), with its peak
//     scaled by its true size over its drawn size, so a star smaller than a pixel neither
//     swims nor flickers. The 3 x 3 cells round a pixel's own are summed, so a star near a
//     cell's edge is not cut; stars too near a cube face's edge are left out, so none is cut
//     at a seam.
//   - a nebula along a tilted band of the sky: two fbm fields (shape and dark lanes), three
//     colours (magenta, blue, teal), drifting slowly with uScnDrift. Its dark lanes also dim
//     the faint stars behind them.
//   - scn_env: a cheap stand-in (one exp): a faint violet and blue glow along the band, so
//     the glass has something to reflect and the inside shows a hint of the sky.
// No surface: scn_hit is always false.
//
// USAGE:  import { space } from './space.js';   { id: 'space', glsl, uniforms(settings, frame) }
// Uniforms: uScnDrift float (seconds since the page opened, times 0.004).

const glsl = `
uniform float uScnDrift;

const vec3 scn_bandN = vec3(0.4196, 0.8192, -0.3896);
const vec3 scn_bandT = vec3(0.6806, 0.0, 0.7330);

vec3 scn_env(vec3 rd) {
  float across = dot(rd, scn_bandN);
  float band = exp(-across * across * 5.0);
  float side = dot(rd, scn_bandT) * 0.5 + 0.5;
  return vec3(0.0004, 0.0004, 0.0009) + mix(vec3(0.045, 0.01, 0.04), vec3(0.012, 0.022, 0.065), side) * band;
}

void scn_cube(vec3 d, out float face, out vec2 uv) {
  vec3 a = abs(d);
  if (a.x >= a.y && a.x >= a.z) { face = d.x > 0.0 ? 0.0 : 1.0; uv = d.yz / a.x; }
  else if (a.y >= a.z) { face = d.y > 0.0 ? 2.0 : 3.0; uv = d.xz / a.y; }
  else { face = d.z > 0.0 ? 4.0 : 5.0; uv = d.xy / a.z; }
}

vec3 scn_uncube(float face, vec2 uv) {
  float s = mod(face, 2.0) < 0.5 ? 1.0 : -1.0;
  vec3 d = face < 1.5 ? vec3(s, uv) : (face < 3.5 ? vec3(uv.x, s, uv.y) : vec3(uv, s));
  return normalize(d);
}

vec3 scn_stars(vec3 rd, float face, vec2 uv, float n, float seed, float density, float size, float gain) {
  vec2 g = (uv * 0.5 + 0.5) * n;
  vec2 c0 = floor(g);
  vec3 col = vec3(0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 c = c0 + vec2(float(i), float(j));
      if (c.x < 0.0 || c.y < 0.0 || c.x >= n || c.y >= n) continue;
      float h0 = psv_hash31(vec3(c, face + seed));
      if (h0 > density) continue;
      float h1 = psv_hash11(h0 * 911.0 + 0.5);
      float h2 = psv_hash11(h1 * 613.0 + 1.5);
      float h3 = psv_hash11(h2 * 457.0 + 2.5);
      vec2 suv = (c + 0.15 + 0.7 * vec2(h1, h2)) / n * 2.0 - 1.0;
      if (max(abs(suv.x), abs(suv.y)) > 0.97) continue;
      vec3 dv = rd - scn_uncube(face, suv);
      float s0 = size * (0.5 + h3);
      float s = max(s0, uPixel * 0.8);
      float peak = gain * (0.12 + 0.88 * h3 * h3 * h3) * (s0 / s);
      vec3 tint = mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.85, 0.66), h1);
      col += tint * (peak * exp(-0.5 * dot(dv, dv) / (s * s)));
    }
  }
  return col;
}

vec3 scn_nebula(vec3 rd, out float shade) {
  shade = 1.0;
  float across = dot(rd, scn_bandN);
  float band = exp(-across * across * 5.0);
  if (band < 0.004) return vec3(0.0);
  vec3 drift = vec3(uScnDrift, 0.0, uScnDrift * 0.6);
  vec3 q = rd * 2.2 + drift;
  // the turned octaves of psv_fbm3 gather nearer 0.5 than unturned ones: each field is
  // stretched about 0.5 so that the clouds keep their contrast and their colours
  float w = clamp(0.5 + 1.7 * (psv_fbm3(q) - 0.5), 0.0, 1.0);
  float n = clamp(0.5 + 1.7 * (psv_fbm3(q * 1.8 + vec3(w * 2.2, -w * 1.6, w)) - 0.5), 0.0, 1.0);
  float dens = smoothstep(0.34, 0.84, n * (0.7 + 0.45 * band)) * band;
  float dust = smoothstep(0.5, 0.62, 0.5 + 1.7 * (psv_fbm3(rd * 4.0 + vec3(3.1, -1.7, 0.4) - drift * 1.3 + w * 0.8) - 0.5));
  shade = 1.0 - 0.85 * dust * band;
  vec3 c = mix(vec3(0.06, 0.12, 0.65), vec3(0.6, 0.05, 0.45), smoothstep(0.4, 0.6, w));
  c = mix(c, vec3(0.06, 0.5, 0.55), smoothstep(0.7, 0.92, n) * 0.55);
  return c * (dens * dens * 0.36 + band * 0.005) * shade;
}

vec3 scn_background(vec3 ro, vec3 rd) {
  float face;
  vec2 uv;
  scn_cube(rd, face, uv);
  float shade;
  vec3 c = vec3(0.0004, 0.0004, 0.0009) + scn_nebula(rd, shade);
  c += scn_stars(rd, face, uv, 60.0, 17.0, 0.55, 0.00035, 0.22) * shade;
  c += scn_stars(rd, face, uv, 22.0, 29.0, 0.6, 0.0008, 0.8);
  return c;
}

bool scn_hit(vec3 ro, vec3 rd, out ScnHit h) {
  h.t = 1e9;
  h.n = vec3(0.0, 1.0, 0.0);
  h.color = vec3(0.0);
  h.gloss = 0.0;
  return false;
}
`;

export const space = {
  id: 'space',
  glsl,
  uniforms(settings, frame) {
    const t = frame && Number.isFinite(frame.time) ? frame.time : 0;
    return { uScnDrift: t * 0.004 };
  },
};
