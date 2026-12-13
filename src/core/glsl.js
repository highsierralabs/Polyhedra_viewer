// glsl: the start of every main program: the header (version, precision, the standard
// uniforms, ScnHit) and the shared helpers; and the full-screen triangle's vertex shader.
// Owner: T00 (plans/T00-foundation.md, M1). The contract these carry is GLSL_CONTRACT and
// STANDARD_UNIFORMS in src/contracts.js.
//
// USAGE:  import { GLSL_HEADER, GLSL_COMMON, VERTEX_SOURCE, assemble } from './glsl.js';
//   assemble(ledGlsl, sceneGlsl, hostGlsl) -> GLSL_HEADER + GLSL_COMMON + the three, in the
//     order of architecture.md §3 "GLSL assembly".
//
// The helpers of GLSL_COMMON (all names start psv_):
//   float psv_hash11(float x)          0..1, from the bits of x (good for whole numbers too)
//   float psv_hash21(vec2 p)           0..1
//   float psv_hash31(vec3 p)           0..1
//   float psv_noise3(vec3 p)           smooth value noise, 0..1
//   float psv_fbm3(vec3 p)             four octaves of psv_noise3, about 0..1
//   vec3  psv_hue(float h)             a fully saturated colour around the hue circle
//                                      (0 red, 1/3 green, 2/3 blue; wraps)
//   vec3  psv_ray(vec2 fragCoord)      the unit view ray of a pixel (the formula of viewRay
//                                      in src/core/vec.js)
//   bool  psv_inside(vec3 p)           p is inside every face plane
//   bool  psv_enter(vec3 ro, vec3 rd, out float t, out int f)   a ray from outside meets the
//                                      solid: t the entry distance (>= 0: an eye on a face
//                                      enters at 0), f the face entered
//   float psv_exit(vec3 p, vec3 d, out int f)   from inside: the distance to the wall
//                                      ahead and its face
//   void  psv_edge(vec3 p, int f, out float d, out float u, out float edge)   for a point p
//                                      on face f: d the distance to the nearest edge of that
//                                      face (in the face's plane), u 0..1 along that edge,
//                                      edge its id (lo * 20 + hi). src/core/solids.js edgeU
//                                      is the same arithmetic.
// GLSL lives in template strings: no backtick, no closing script tag and no HTML comment
// opener anywhere in the text.

import { GLSL_CONTRACT, MAX_PLANES } from '../contracts.js';

export const VERTEX_SOURCE = `#version 300 es
void main() {
  vec2 p = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 4.0 - 1.0;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

// The contract's text as comments. Quotes and anything outside printable ASCII are taken
// out: they are outside GLSL's source character set, which WebGL 1 refused even in
// comments (kept safe here rather than tested in every engine).
const contractComment = GLSL_CONTRACT.trim().split('\n').map((l) => `// ${l.replace(/['"\\]|[^\x20-\x7e]/g, '')}`.trimEnd()).join('\n');

export const GLSL_HEADER = `#version 300 es
precision highp float;
precision highp int;
${contractComment}
#define PSV_MAX_PLANES ${MAX_PLANES}
const float PSV_PI = 3.14159265359;
uniform vec2 uRes;
uniform float uTime;
uniform vec3 uCamPos;
uniform mat3 uCamBasis;
uniform float uFov;
uniform float uPixel;
uniform vec3 uPlaneN[PSV_MAX_PLANES];
uniform int uPlaneCount;
uniform float uInradius;
uniform float uPlaneH[PSV_MAX_PLANES];
uniform int uLayer;
uniform float uEdgeLen;
uniform float uBottom;
uniform vec3 uLamp;
uniform float uFade;
struct ScnHit { float t; vec3 n; vec3 color; float gloss; };
`;

export const GLSL_COMMON = `
uint psv_mix32(uint x) {
  x ^= x >> 16; x *= 0x7feb352du;
  x ^= x >> 15; x *= 0x846ca68bu;
  x ^= x >> 16;
  return x;
}
float psv_u01(uint x) { return float(x >> 8) * (1.0 / 16777216.0); }
float psv_hash11(float x) { return psv_u01(psv_mix32(floatBitsToUint(x + 0.0) ^ 0x9e3779b9u)); }
float psv_hash21(vec2 p) {
  uvec2 b = floatBitsToUint(p + 0.0);
  return psv_u01(psv_mix32(b.x ^ psv_mix32(b.y + 0x632be5abu)));
}
float psv_hash31(vec3 p) {
  uvec3 b = floatBitsToUint(p + 0.0);
  return psv_u01(psv_mix32(b.x ^ psv_mix32(b.y ^ psv_mix32(b.z + 0x85157af5u))));
}
float psv_noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = p - i;
  vec3 w = f * f * (3.0 - 2.0 * f);
  float a = mix(psv_hash31(i), psv_hash31(i + vec3(1.0, 0.0, 0.0)), w.x);
  float b = mix(psv_hash31(i + vec3(0.0, 1.0, 0.0)), psv_hash31(i + vec3(1.0, 1.0, 0.0)), w.x);
  float c = mix(psv_hash31(i + vec3(0.0, 0.0, 1.0)), psv_hash31(i + vec3(1.0, 0.0, 1.0)), w.x);
  float d = mix(psv_hash31(i + vec3(0.0, 1.0, 1.0)), psv_hash31(i + vec3(1.0, 1.0, 1.0)), w.x);
  return mix(mix(a, b, w.y), mix(c, d, w.y), w.z);
}
// Four octaves. The exit of the loop depends on a uniform (uPlaneCount is 4 or more, so it is
// always four) so that the compiler does not unroll and inline the noise four times: that
// alone cut the compile of the space program by about a third. Each octave is turned (an
// orthonormal matrix) so that the grid of the value noise does not line up from one octave to
// the next and show as blocks.
const mat3 PSV_FBM_TURN = mat3(0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64);
float psv_fbm3(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  int octaves = min(uPlaneCount, 4);
  for (int i = 0; i < PSV_MAX_PLANES; i++) {
    if (i >= octaves) break;
    s += a * psv_noise3(p);
    p = PSV_FBM_TURN * p * 2.03 + vec3(17.1, 5.3, 11.7);
    a *= 0.5;
  }
  return s / 0.9375;
}
vec3 psv_hue(float h) {
  return clamp(abs(fract(h + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
}
vec3 psv_ray(vec2 fragCoord) {
  vec2 uv = (fragCoord - 0.5 * uRes) / min(uRes.x, uRes.y) * (2.0 * tan(0.5 * uFov));
  return normalize(uCamBasis * vec3(uv, -1.0));
}
int psv_count(vec3 p) {
  int c = 0;
  for (int i = 0; i < PSV_MAX_PLANES; i++) {
    if (i >= uPlaneCount) break;
    if (dot(p, uPlaneN[i]) > uPlaneH[i]) c++;
  }
  return c;
}
bool psv_inside(vec3 p) {
  return psv_count(p) <= uLayer;
}
// From outside: walk the plane crossings ahead in order, counting, until the count falls to
// the layer: that crossing is the glass entered (its plane is f, facing the eye). Planes
// crossed at one point (within 1e-6) are counted together.
bool psv_enter(vec3 ro, vec3 rd, out float t, out int f) {
  f = 0;
  t = 1e9;
  int c = psv_count(ro);
  float tc = -1e-6;
  for (int s = 0; s < PSV_MAX_PLANES; s++) {
    if (s >= uPlaneCount) break;
    float tn = 1e9;
    int jn = -1;
    int dc = 0;
    for (int j = 0; j < PSV_MAX_PLANES; j++) {
      if (j >= uPlaneCount) break;
      float dn = dot(rd, uPlaneN[j]);
      if (abs(dn) < 1e-7) continue;
      float tj = (uPlaneH[j] - dot(ro, uPlaneN[j])) / dn;
      if (tj <= tc) continue;
      int sg = dn > 0.0 ? 1 : -1;
      if (tj < tn - 1e-6) { tn = tj; jn = j; dc = sg; }
      else if (tj < tn + 1e-6) dc += sg;
    }
    if (jn < 0) return false;
    c += dc;
    tc = tn + 1e-6;
    if (c <= uLayer) { t = max(tn, 0.0); f = jn; return true; }
  }
  return false;
}
// From inside: the distance to the wall ahead and its plane. A convex solid (layer 0) leaves
// through the nearest plane ahead; a star walks its crossings until the count passes the layer.
float psv_exit(vec3 p, vec3 d, out int f) {
  f = 0;
  if (uLayer == 0) {
    float t = 1e9;
    for (int i = 0; i < PSV_MAX_PLANES; i++) {
      if (i >= uPlaneCount) break;
      float dn = dot(d, uPlaneN[i]);
      if (dn > 1e-6) { float ti = (uPlaneH[i] - dot(p, uPlaneN[i])) / dn; if (ti < t) { t = ti; f = i; } }
    }
    return t;
  }
  int c = psv_count(p + d * 1e-4);
  float tc = 1e-4;
  for (int s = 0; s < PSV_MAX_PLANES; s++) {
    if (s >= uPlaneCount) break;
    float tn = 1e9;
    int jn = -1;
    int dc = 0;
    for (int j = 0; j < PSV_MAX_PLANES; j++) {
      if (j >= uPlaneCount) break;
      float dn = dot(d, uPlaneN[j]);
      if (abs(dn) < 1e-7) continue;
      float tj = (uPlaneH[j] - dot(p, uPlaneN[j])) / dn;
      if (tj <= tc) continue;
      int sg = dn > 0.0 ? 1 : -1;
      if (tj < tn - 1e-6) { tn = tj; jn = j; dc = sg; }
      else if (tj < tn + 1e-6) dc += sg;
    }
    if (jn < 0) return 1e9;
    c += dc;
    tc = tn + 1e-6;
    if (c > uLayer) { f = jn; return tn; }
  }
  return 1e9;
}
// The line of planes lo and hi: m its point nearest the centre, e its direction.
void psv_line(int lo, int hi, out vec3 m, out vec3 e) {
  vec3 nl = uPlaneN[lo];
  vec3 nh = uPlaneN[hi];
  float c = dot(nl, nh);
  float k = max(1.0 - c * c, 1e-6);
  m = nl * ((uPlaneH[lo] - c * uPlaneH[hi]) / k) + nh * ((uPlaneH[hi] - c * uPlaneH[lo]) / k);
  e = normalize(cross(nl, nh));
}
void psv_edge(vec3 p, int f, out float d, out float u, out float edge) {
  vec3 nf = uPlaneN[f];
  d = 1e9;
  int jb = 0;
  for (int j = 0; j < PSV_MAX_PLANES; j++) {
    if (j >= uPlaneCount) break;
    if (j == f) continue;
    float c = dot(nf, uPlaneN[j]);
    if (abs(c) > 0.99) continue;
    float dj = abs(uPlaneH[j] - dot(p, uPlaneN[j])) / sqrt(max(1.0 - c * c, 1e-6));
    if (dj < d) { d = dj; jb = j; }
  }
  int lo = min(f, jb);
  int hi = max(f, jb);
  vec3 m;
  vec3 e;
  psv_line(lo, hi, m, e);
  u = dot(p - m, e) / uEdgeLen + 0.5;
  edge = float(lo * (uPlaneCount <= 20 ? 20 : 32) + hi);
}
`;

/** The main program's fragment source, in the order of architecture.md §3. */
export function assemble(ledGlsl, sceneGlsl, hostGlsl) {
  return `${GLSL_HEADER}${GLSL_COMMON}\n// ---- LED chunk ----\n${ledGlsl}\n// ---- scene chunk ----\n${sceneGlsl}\n// ---- host ----\n${hostGlsl}\n`;
}
