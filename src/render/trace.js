// trace: the renderer's own GLSL for the main program (the "host" piece of
// architecture.md §3 "GLSL assembly"). Owner: T01 (plans/T01-renderer.md).
//
// The mirror room is traced from the face planes alone (architecture.md §3, idea 1):
//   - outside, the primary ray meets the setting (scn_hit) or the solid (psv_enter),
//     nearest wins; a glossy surface continues along its reflected ray (with a shorter
//     bounce limit), so the floor shows the lamp;
//   - at the glass from outside: a frame band along every edge (dark, opaque), else a weak
//     Fresnel reflection of scn_env and the room behind the glass;
//   - in the room: the wall ahead (psv_exit); its two nearest real edges (adjacency
//     masks, so a plane that is not a neighbour never makes a phantom edge); the light of
//     those edges' LEDs along the segment just travelled; the frame band ends the ray;
//     the glass lets a little scn_env through, reflects, and loses light by uRndRefl.
// LEDs are lights in the room, not paint on the wall: a strip is a glowing capsule on the
// edge and a dot a glowing ball centred on the edge, both found by the closest approach of
// the ray's line, so a dot reads as round from every side and a strip keeps its width at a
// grazing angle. A light is counted on the segment whose line passes it ahead of the
// segment's start; past the wall it is its own mirror image (a point on a mirror is its own
// image), so it is counted once.
// Against shimmer: every width is at least the pixel's footprint at that path length
// (uPixel times the path), with the brightness scaled down by the same ratio (energy kept);
// dots merge into an even line once they are closer together than about a pixel; and once
// an edge spans only a few pixels the lattice is replaced by its average (the lamp's
// average colour times the light per unit of wall), with the rest of the bounces summed as
// a geometric series. Far reflections become even light.
//
// Built to compile fast (plans/T01-renderer.md M4, D9). The compilers here inline every
// function call, and Direct3D's (all three browsers on Windows go through ANGLE to it)
// unrolls a loop with a small constant trip count. So main is one straight path in three
// parts: outside (a loop of at most two passes, the primary ray and a glossy surface's
// reflected ray, with one psv_enter), then the glass seen from outside (once), then one
// room loop, which serves the view from inside, the lamp and the lamp's reflection in the
// floor alike. The heavy functions are called at one site each (led_color, scn_hit,
// scn_background, psv_enter, psv_exit) or two (scn_env and rnd_near2: the glass and the
// room; a single site there made the room loop carry the outside code, which cost about a
// fifth more frame time inside). The light of one bounce is a list of weighted LED samples (a
// strip: one per edge; dots: the two nearest dots and the even line they merge into) taken
// in a small loop with one led_color call. Every loop's exit depends on a uniform or on
// per-pixel data, so none is unrolled.
//
// Uniforms (set by src/render/index.js): uRndStyle (0 strip, 1 dots), uRndLeds (LEDs an
// edge), uRndRefl (mirror reflectance), uRndBounces, uRndBright, uRndAdj[20] (each face's
// neighbours as a bit mask, held in a float), uRndDensity (edge length per unit of face
// area), uRndFrameShare (the share of a face the frame band covers), uRndEnc (1: the target
// is 8-bit, so the output is encoded c / (1 + c)), uRndDebug (bits: 1 widths stop growing
// past the lamp's distance, 2 no far average, 4 the far average everywhere; for checks).
// No backtick anywhere in the text.

export const TRACE_GLSL = `
uniform int uRndStyle;
uniform float uRndLeds;
uniform float uRndRefl;
uniform int uRndBounces;
uniform float uRndBright;
uniform highp sampler2D uRndCrease;
uniform float uRndDensity;
uniform float uRndFrameShare;
uniform float uRndEnc;
uniform int uRndDebug;
out vec4 rnd_out;

uniform float uRndFrame;
uniform float uRndScale;
#define RND_STRIP (0.017 * uRndScale)
#define RND_DOT (0.0145 * uRndScale)
const float RND_AA = 0.75;
const vec3 RND_FRAME_COL = vec3(0.0035, 0.0035, 0.005);
const vec3 RND_TINT = vec3(0.975, 0.985, 1.0);
// light per unit of edge length of a strip and of a row of dots (core and glow, integrated
// across the line); the far average is this times uRndDensity
const float RND_STRIP_CORE = 2.0;
const float RND_STRIP_HALO = 0.05;
#define RND_STRIP_HW (0.035 * uRndScale)
// how far the brightest strips of the first wall go toward white (their colour stays in
// the glow round them, and in every reflection deeper in)
const float RND_HOT = 0.7;
const float RND_DOT_CORE = 3.6;
const float RND_DOT_GLOW = 0.26;
#define RND_DOT_GW (0.026 * uRndScale)

float rnd_aaLen(float len) {
  return (uRndDebug & 1) != 0 ? min(len, 3.4) : len;
}

// a footprint-aware profile: 1 at the centre for a feature of half width r, its width at
// least the footprint aa, its height scaled so that its integral across stays the same
float rnd_line(float D, float r, float aa) {
  float re = max(r, aa);
  return (1.0 - smoothstep(re - aa, re + aa, D)) * (r / re);
}

// the crease piece on the line of planes f and j that holds the foot of q (within tol of
// its ends), from the crease texture; false when that line has no crease there
bool rnd_piece(vec3 q, int f, int j, float tol, out vec2 seg, out float k) {
  int lo = min(f, j);
  int hi = max(f, j);
  vec4 c = texelFetch(uRndCrease, ivec2(hi, lo), 0);
  vec3 m;
  vec3 e;
  psv_line(lo, hi, m, e);
  float s = dot(q - m, e);
  seg = c.xy;
  k = 0.0;
  if (s > c.x - tol && s < c.y + tol) return true;
  seg = c.zw;
  k = 1.0;
  return s > c.z - tol && s < c.w + tol;
}

// the wall point q on face f: its two nearest creases and the distances to them, in the
// face's plane, with the crease pieces (along each line from its point nearest the centre)
void rnd_near2(vec3 q, int f, out int j1, out float d1, out int j2, out float d2, out vec4 segs, out vec2 ks) {
  vec3 nf = uPlaneN[f];
  d1 = 1e9;
  d2 = 1e9;
  j1 = f;
  j2 = f;
  segs = vec4(0.0);
  ks = vec2(0.0);
  for (int j = 0; j < PSV_MAX_PLANES; j++) {
    if (j >= uPlaneCount) break;
    if (j == f) continue;
    float c = dot(nf, uPlaneN[j]);
    if (abs(c) > 0.999) continue;
    float dj = abs(uPlaneH[j] - dot(q, uPlaneN[j])) / sqrt(max(1.0 - c * c, 1e-6));
    if (dj >= d2) continue;
    vec2 sg;
    float kk;
    if (!rnd_piece(q, f, j, dj + 0.01, sg, kk)) continue;
    if (dj < d1) { d2 = d1; j2 = j1; segs.zw = segs.xy; ks.y = ks.x; d1 = dj; j1 = j; segs.xy = sg; ks.x = kk; }
    else { d2 = dj; j2 = j; segs.zw = sg; ks.y = kk; }
  }
}

// A star's room has creases that jut into it, and a ray can pass close to one between two
// walls without ending near it. Of the interior plane crossings on the segment p + d t
// (0 < t < tEnd), the one nearest a real crease of its plane, with that crease (planes fx
// and jx, its piece and the piece's index in sx). A candidate line is taken only when the
// crease table has a piece there, so the nearest line with no crease does not hide a real
// one behind it; the end wall's own two creases (f with j1 or j2) are counted already and
// are passed over. False on a convex solid.
bool rnd_inner(vec3 p, vec3 d, float tEnd, int f, int j1, int j2, out int fx, out int jx, out vec4 sx) {
  fx = 0;
  jx = 0;
  sx = vec4(0.0);
  if (uLayer == 0) return false;
  float best = 0.08;
  bool found = false;
  for (int j = 0; j < PSV_MAX_PLANES; j++) {
    if (j >= uPlaneCount) break;
    vec3 nj = uPlaneN[j];
    float dn = dot(d, nj);
    if (abs(dn) < 1e-6) continue;
    float tj = (uPlaneH[j] - dot(p, nj)) / dn;
    if (tj < 1e-4 || tj > tEnd - 1e-4) continue;
    vec3 x = p + d * tj;
    for (int m = 0; m < PSV_MAX_PLANES; m++) {
      if (m >= uPlaneCount) break;
      if (m == j) continue;
      float c = dot(nj, uPlaneN[m]);
      if (abs(c) > 0.999) continue;
      float dm = abs(uPlaneH[m] - dot(x, uPlaneN[m])) / sqrt(1.0 - c * c);
      if (dm >= best) continue;
      if ((j == f && (m == j1 || m == j2)) || (m == f && (j == j1 || j == j2))) continue;
      vec2 sg;
      float kk;
      if (!rnd_piece(x, j, m, 0.01, sg, kk)) continue;
      best = dm;
      fx = j;
      jx = m;
      sx = vec4(sg, kk, 0.0);
      found = true;
    }
  }
  return found;
}

float rnd_avgLight() {
  float e = uRndStyle == 0
    ? RND_STRIP_CORE * 2.0 * RND_STRIP + RND_STRIP_HALO * RND_STRIP_HW * PSV_PI
    : (RND_DOT_CORE * RND_DOT * RND_DOT + RND_DOT_GLOW * RND_DOT_GW * RND_DOT_GW) * PSV_PI * max(uRndLeds, 1.0) / uEdgeLen;
  return e * uRndDensity;
}

// The LED light along the segment o + d t (t > 0), dist0 the path length before o, from
// the edge between face f and face j1, and also the edge with j2 when two is set: a list
// of weighted samples, each one led_color call at a single site.
vec3 rnd_lights(vec3 o, vec3 d, float dist0, int f, int j1, int j2, bool two, vec4 segs, vec2 ks, bool extra, int fx, int jx, vec4 sx) {
  int per = uRndStyle == 0 ? 1 : 3;
  int edges = 1 + (two ? 1 : 0) + (extra ? 1 : 0);
  int count = per * edges;
  float pitch = uEdgeLen / max(uRndLeds, 1.0);
  float L = uEdgeLen;
  float n = 1.0;
  float sp = pitch;
  bool ok = false;
  vec3 e = vec3(0.0);
  vec3 m = vec3(0.0);
  vec3 c = vec3(0.0);
  float edge = 0.0;
  float D = 0.0;
  float aa = 1e-6;
  float u = 0.0;
  float gd = 0.0;
  float k0 = 0.0;
  float k1 = 0.0;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 9; i++) {
    if (i >= count) break;
    int which = i / per;
    int slot = i - which * per;
    if (slot == 0) {
      // a new edge: the closest approach of the line to it
      bool ex = which == 2 || (which == 1 && !two);
      int fa = ex ? fx : f;
      int b = ex ? jx : which == 0 ? j1 : j2;
      ok = b != fa;
      if (ok) {
        int lo = min(fa, b);
        int hi = max(fa, b);
        vec3 m0;
        psv_line(lo, hi, m0, e);
        vec2 seg = ex ? sx.xy : which == 0 ? segs.xy : segs.zw;
        L = max(seg.y - seg.x, 1e-4);
        m = m0 + e * (0.5 * (seg.x + seg.y));
        n = max(1.0, floor(L / pitch + 0.5));
        sp = L / n;
        edge = float(lo * (uPlaneCount <= 20 ? 20 : 32) + hi) + 1024.0 * (ex ? sx.z : which == 0 ? ks.x : ks.y);
        vec3 w = o - m;
        float bb = dot(d, e);
        float wd = dot(w, d);
        float we = dot(w, e);
        float den = max(1.0 - bb * bb, 1e-4);
        float t = (bb * we - wd) / den;
        float s = clamp(we + bb * t, -0.5 * L, 0.5 * L);
        c = m + e * s;
        t = dot(c - o, d);
        ok = t > 0.0;
        D = length(o + d * t - c);
        aa = max(uPixel * rnd_aaLen(dist0 + t) * RND_AA, 1e-6);
        u = s / L + 0.5;
        gd = smoothstep(0.3, 0.8, aa / sp);
        float x = (s + 0.5 * L) / sp - 0.5;
        k0 = clamp(floor(x + 0.5), 0.0, n - 1.0);
        k1 = clamp(k0 + (x > k0 ? 1.0 : -1.0), 0.0, n - 1.0);
      }
    }
    if (!ok) continue;
    float wt = 0.0;
    vec3 lp = c;
    float lu = u;
    if (uRndStyle == 0) {
      float hw = max(RND_STRIP_HW, aa);
      float halo = RND_STRIP_HALO * (RND_STRIP_HW / hw) / (1.0 + (D / hw) * (D / hw));
      float k = RND_STRIP_CORE * rnd_line(D, RND_STRIP, aa) + halo;
      if (k >= 1e-5) wt = k;
    } else if (slot < 2) {
      // one of the two nearest dots, faded out as the row merges into a line
      if (gd < 1.0 && (slot == 0 || k1 != k0)) {
        float kk = slot == 0 ? k0 : k1;
        lu = (kk + 0.5) / n;
        lp = m + e * (lu - 0.5) * L;
        float tc = dot(lp - o, d);
        if (tc > 0.0) {
          float Dc = length(o + d * tc - lp);
          float a2 = max(uPixel * rnd_aaLen(dist0 + tc) * RND_AA, 1e-6);
          float re = max(RND_DOT, a2);
          float core = (1.0 - smoothstep(re - a2, re + a2, Dc)) * (RND_DOT * RND_DOT) / (re * re);
          float gw = max(RND_DOT_GW, a2);
          float q = 1.0 + (Dc / gw) * (Dc / gw);
          float glow = RND_DOT_GLOW * (RND_DOT_GW * RND_DOT_GW) / (gw * gw) / (q * q);
          float kd = RND_DOT_CORE * core + glow;
          if (kd > 1e-5) wt = kd * (1.0 - gd);
        }
      }
    } else if (gd > 0.0) {
      // the row as an even line of the same light per unit length
      float e1 = (RND_DOT_CORE * RND_DOT * RND_DOT + RND_DOT_GLOW * RND_DOT_GW * RND_DOT_GW) * PSV_PI / sp;
      float k = e1 / (2.0 * RND_DOT) * rnd_line(D, RND_DOT, aa);
      if (k > 1e-5) wt = k * gd;
    }
    led_n = n;
    led_len = L;
    if (wt > 0.0) acc += led_color(lp, edge, lu) * wt;
  }
  return acc * uRndBright;
}

void main() {
  vec3 p = uCamPos;
  vec3 d = psv_ray(gl_FragCoord.xy);
  vec3 col = vec3(0.0);
  float dist = 0.0;
  // pre: the weight in front of the room (the glass, a glossy surface)
  vec3 pre = vec3(1.0);
  int limit = uRndBounces;
  bool room = psv_inside(p);
  if (!room) {
    // Outside: the primary ray, then (from a glossy surface) its reflected ray, one pass
    // each of a loop, so psv_enter has one call. The setting's surface is met only by the
    // primary ray (scn_hit, one call, before the loop).
    ScnHit h;
    h.t = 1e9;
    h.n = vec3(0.0, 1.0, 0.0);
    h.color = vec3(0.0);
    h.gloss = 0.0;
    bool sh = scn_hit(p, d, h);
    bool primary = true;
    bool bg = false;
    bool sky = false;
    bool glass = false;
    float tg = 0.0;
    int fg = 0;
    for (int k = 0; k < PSV_MAX_PLANES; k++) {
      // two passes at most; the bound is a uniform so the loop is not unrolled
      if (k >= uPlaneCount) break;
      float tl;
      int f;
      bool lamp = psv_enter(p, d, tl, f);
      if (primary && sh && (!lamp || h.t < tl)) {
        col += h.color;
        if (h.gloss <= 0.001) break;
        p = p + d * h.t + h.n * 1e-3;
        dist = h.t;
        d = reflect(d, h.n);
        pre = vec3(h.gloss);
        limit = min(uRndBounces, 10);
        primary = false;
        continue;
      }
      if (lamp) { glass = true; tg = tl; fg = f; }
      else if (primary) bg = true;
      else sky = true;
      break;
    }
    if (bg) col = scn_background(p, d);
    if (sky || glass) {
      // the sky seen along d (a reflected ray that missed the lamp), or the glass's outer
      // reflection
      vec3 env = scn_env(glass ? reflect(d, uPlaneN[fg]) : d);
      if (sky) col += pre * env;
      else {
        // the glass seen from outside: the frame band, else a weak reflection and the room
        vec3 q = p + d * tg;
        float len = dist + tg;
        float aa = uPixel * rnd_aaLen(len) * RND_AA;
        int j1;
        int j2;
        float d1;
        float d2;
        vec4 segs;
        vec2 ks;
        rnd_near2(q, fg, j1, d1, j2, d2, segs, ks);
        float fm = 1.0 - smoothstep(uRndFrame - aa, uRndFrame + aa, d1);
        vec3 frame = RND_FRAME_COL + 0.12 * env;
        if (fm > 0.999) col += pre * frame;
        else {
          float ci = clamp(dot(-d, uPlaneN[fg]), 0.0, 1.0);
          float fr = 0.04 + 0.5 * pow(1.0 - ci, 5.0);
          col += pre * (fm * frame + (1.0 - fm) * fr * 0.8 * env);
          pre *= (1.0 - fm) * (1.0 - fr) * 0.85;
          p = q;
          dist = len;
          room = true;
        }
      }
    }
  }
  if (room) {
    // The room, from p along d (inside the solid), path length dist so far: one loop for
    // the direct view from inside and for the room behind the glass of the lamp and of its
    // reflection. thr is the room's own throughput, which alone decides its early end.
    vec3 thr = vec3(1.0);
    float R = uRndRefl;
    vec3 avg = uLamp * rnd_avgLight();
    vec3 acc = vec3(0.0);
    for (int b = 0; b < 64; b++) {
      if (b >= limit) break;
      int f;
      float t = psv_exit(p, d, f);
      if (t > 1e8) break;
      vec3 q = p + d * t;
      float len = dist + t;
      float la = rnd_aaLen(len);
      float aa = uPixel * la * RND_AA;
      float ppe = uEdgeLen / max(uPixel * la, 1e-7);
      float g = 1.0 - smoothstep(4.0, 14.0, ppe);
      if ((uRndDebug & 2) != 0) g = 0.0;
      if ((uRndDebug & 4) != 0) g = 1.0;
      int j1;
      int j2;
      float d1;
      float d2;
      vec4 segs;
      vec2 ks;
      rnd_near2(q, f, j1, d1, j2, d2, segs, ks);
      vec3 lit = vec3(0.0);
      if (g < 0.999) {
        int fx = 0;
        int jx = 0;
        vec4 sx = vec4(0.0);
        // the first bounces only: deeper, the far average soon takes over and the search
        // (planes times planes) would cost a star a third more frame time
        bool extra = b < 8 && rnd_inner(p, d, t, f, j1, j2, fx, jx, sx);
        lit = rnd_lights(p, d, dist, f, j1, j2, d2 < 0.1 + 6.0 * aa, segs, ks, extra, fx, jx, sx);
      }
      if (b == 0 && uRndStyle == 0) {
        // the near strips burn white-hot at their core, as in the first photograph
        float mx = max(lit.r, max(lit.g, lit.b));
        lit = mix(lit, vec3(mx), RND_HOT * smoothstep(0.4, 1.6, mx));
      }
      acc += thr * mix(lit, avg, g);
      float fm = 1.0 - smoothstep(uRndFrame - aa, uRndFrame + aa, d1);
      fm = mix(fm, uRndFrameShare, g);
      acc += thr * fm * RND_FRAME_COL;
      thr *= 1.0 - fm;
      vec3 env = (1.0 - R) * 0.35 * scn_env(d);
      acc += thr * env;
      thr *= R * RND_TINT;
      if (g >= 0.999) {
        // the rest of the bounces, all at the average: a geometric series
        float n = float(limit - b - 1);
        vec3 k = (1.0 - uRndFrameShare) * R * RND_TINT;
        vec3 sum = (1.0 - pow(k, vec3(n))) / max(1.0 - k, vec3(1e-3));
        acc += thr * sum * (avg + (1.0 - uRndFrameShare) * env);
        break;
      }
      d = reflect(d, uPlaneN[f]);
      p = q;
      dist = len;
      if (max(thr.x, max(thr.y, thr.z)) < 0.002) break;
    }
    col += pre * acc;
  }
  col = max(col, vec3(0.0));
  if (any(isnan(col)) || any(isinf(col))) col = vec3(0.0);
  col = min(col, vec3(6.0e4));
  rnd_out = vec4(uRndEnc > 0.5 ? col / (1.0 + col) : col, 1.0);
}
`;
