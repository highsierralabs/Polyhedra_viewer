// studio: the dark studio setting. Owner: T02 (plans/T02-scenes.md, M1). A Scene as
// src/contracts.js types it.
//
// What is drawn:
//   - a glass table: a horizontal plane at uScnFloorY, dark and glossy, lit by the lamp
//     (uLamp at the origin) and fading into black with distance, so no horizon line shows.
//     Only a ray that starts above it sees it: from below it is clear glass (no hit).
//   - a stand on the table: a dark ring for a base, three slim legs, and for the two
//     solids that stand on a vertex (octahedron, icosahedron) a small hub under that
//     vertex. Every part of the stand lies at or below uBottom (studioStand checks this),
//     so it touches the solid at its lowest point and never enters it.
//   - a soft contact shadow round the base, and the legs in the table (the reflected ray
//     is tested against them; the lamp in the table is the renderer's reflected ray).
//   - a dark room behind: six round out-of-focus lights (bokeh) of a few sizes that drift
//     a little. scn_env carries the lights (cheaply) and the lamp's glow
//     on the table below, so the glass reflects them and they show dimly from inside.
//
// USAGE:  import { studio, studioStand, studioLights } from './studio.js';
//   studio                   { id: 'studio', glsl, uniforms(settings, frame) }
//   studioStand(solidId)     the stand for one solid, in world units (cached):
//     { floorY, base: [inner radius, outer radius, height], legA: [[x,y,z] x4],
//       legB: [[x,y,z] x4], legR: [r x4], top, vertexDown }
//       legs 0..2 run from the base (A) to under the solid (B); entry 3 is the hub (a
//       sphere at A = B, radius 0 when the solid rests on a face).
//   studioLights(time)       six unit directions [[x,y,z] x6] of the backdrop lights
//
// Uniforms (all uScn): uScnFloorY float, uScnBase vec3, uScnLegA vec3[4], uScnLegB vec3[4],
// uScnLegR float[4], uScnLight vec3[6].

import { solidData } from '../core/solids.js';

const LEG_R = 0.016;
const HUB_R = 0.03;
const BASE = [0.23, 0.34, 0.045];
const LEG_FOOT = 0.285; // the legs stand on the middle of the ring
const LEG_AZ = 0.35;

const stands = new Map();

/** The radius of the incircle of the face the solid rests on, or 0 when it stands on a vertex. */
function restingFace(s) {
  const f = s.normals.findIndex((n) => n[1] < -0.999);
  if (f < 0 || s.pose === 'vertex') return 0;
  const nf = s.normals[f];
  const c = [0, s.bottom, 0];
  let best = Infinity;
  s.normals.forEach((n, j) => {
    if (j === f) return;
    const cj = nf[0] * n[0] + nf[1] * n[1] + nf[2] * n[2];
    if (cj < -0.99) return;
    const d = (s.offsets[j] - (c[0] * n[0] + c[1] * n[1] + c[2] * n[2])) / Math.sqrt(Math.max(1 - cj * cj, 1e-12));
    best = Math.min(best, d);
  });
  return best;
}

export function studioStand(solidId) {
  if (stands.has(solidId)) return stands.get(solidId);
  const s = solidData(solidId);
  const bottom = s.bottom;
  const face = restingFace(s);
  const vertexDown = face === 0;
  const floorY = Math.min(-1.1, bottom - 0.3);
  const footY = floorY + BASE[2];
  const topR = vertexDown ? 0 : 0.5 * face;
  const topY = vertexDown ? bottom - HUB_R : bottom - LEG_R;
  const legA = [];
  const legB = [];
  for (let k = 0; k < 3; k++) {
    const a = LEG_AZ + (k * 2 * Math.PI) / 3;
    legA.push([LEG_FOOT * Math.sin(a), footY, LEG_FOOT * Math.cos(a)]);
    legB.push([topR * Math.sin(a), topY, topR * Math.cos(a)]);
  }
  const hub = [0, bottom - HUB_R, 0];
  legA.push(hub);
  legB.push(hub);
  const out = { floorY, base: [...BASE], legA, legB, legR: [LEG_R, LEG_R, LEG_R, vertexDown ? HUB_R : 0], top: topR, vertexDown };
  stands.set(solidId, out);
  return out;
}

// The backdrop lights: out-of-focus round lights, as azimuth (radians, atan2(x, z)) and
// elevation of the centre; their angular radii are scn_lightCos in the GLSL. F is the
// direction the default view (yaw 0.6) looks in; a positive offset from it is to the left
// on the screen. Placed so that the default view holds each light whole or not at all at
// 1280x720 (half-width 0.6 rad, top edge 0.125 rad above the horizon), 412x915 (half-width
// 0.315) and 915x412 (half-width 0.72), and none sits only behind the panel (offsets
// right of -0.33 at 1280x720): three low over the lamp, three round the rest of the room.
const F = -2.54;
const LIGHTS = [
  [F + 0.4, 0.06],
  [F + 0.2, 0.09],
  [F - 0.16, 0.06],
  [F + 0.95, 0.1],
  [F - 1.6, 0.2],
  [F + 2.6, 0.15],
];

export function studioLights(time) {
  const t = Number.isFinite(time) ? time : 0;
  return LIGHTS.map(([az0, el0], i) => {
    const az = az0 + 0.025 * Math.sin(t * 0.045 + i * 1.7);
    const el = el0 + 0.008 * Math.sin(t * 0.06 + i * 2.3);
    return [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
  });
}

const glsl = `
uniform float uScnFloorY;
uniform vec3 uScnBase;
uniform vec3 uScnLegA[4];
uniform vec3 uScnLegB[4];
uniform float uScnLegR[4];
uniform vec3 uScnLight[6];

const vec3 scn_lightCol[6] = vec3[6](
  vec3(0.36, 0.045, 0.33),
  vec3(0.16, 0.06, 0.36),
  vec3(0.03, 0.11, 0.45),
  vec3(0.03, 0.22, 0.3),
  vec3(0.34, 0.045, 0.2),
  vec3(0.3, 0.14, 0.03)
);
// cosines of the lights angular radii: 0.03, 0.022, 0.03, 0.04, 0.045, 0.04 rad
const float scn_lightCos[6] = float[6](0.99955, 0.99976, 0.99955, 0.9992, 0.99899, 0.9992);

vec3 scn_env(vec3 rd) {
  vec3 c = vec3(0.006, 0.006, 0.011) * clamp(rd.y * 1.25, 0.0, 1.0);
  for (int i = 0; i < 6; i++) {
    float k = scn_lightCos[i];
    float f = clamp((dot(rd, uScnLight[i]) - k) / (1.0 - k), 0.0, 1.0);
    c += scn_lightCol[i] * (f * f * (3.0 - 2.0 * f));
  }
  return c + uLamp * (0.03 * clamp(-rd.y * 2.0, 0.0, 1.0));
}

vec3 scn_background(vec3 ro, vec3 rd) {
  if (ro.y < uScnFloorY && rd.y < 0.0) return vec3(0.0);
  // below the table: the room is seen through its glass, a little darker
  float under = smoothstep(uScnFloorY - 0.6, uScnFloorY, ro.y);
  vec3 c = vec3(0.006, 0.006, 0.011) * clamp(rd.y * 1.25, 0.0, 1.0);
  // the far walls, faintly lit by the lamp: nothing at the horizon (where the table fades
  // to black, so no line shows), most a little above it, fading upward
  c += uLamp * (0.007 * smoothstep(0.0, 0.14, rd.y) * exp(-rd.y * 5.0));
  float lift = smoothstep(0.0, 0.01, rd.y);
  for (int i = 0; i < 6; i++) {
    // a round out-of-focus light: an even disc with a soft edge and a slightly brighter rim
    float k = scn_lightCos[i];
    float f = clamp((dot(rd, uScnLight[i]) - k) / (1.0 - k), 0.0, 1.0);
    float disc = smoothstep(0.0, 0.5, f) * (0.75 + 0.25 * (1.0 - f));
    c += scn_lightCol[i] * disc * lift;
  }
  if (under < 1.0 && rd.y > 1e-4) {
    // the underside of the table, where the ray crosses it: the glow of the lamp through it
    vec2 q = ro.xz + rd.xz * ((uScnFloorY - ro.y) / rd.y);
    c = c * mix(0.3, 1.0, under) + uLamp * ((0.004 + 0.05 * exp(-dot(q, q) * 1.2)) * (1.0 - under));
    // the base ring's underside through the glass: a dark band against that glow, so the
    // legs stand on something (only where the line of sight misses the lamp: it never
    // covers the lamp, as the ring itself would from here)
    float rq = length(q);
    float band = smoothstep(uScnBase.x - 0.012, uScnBase.x, rq) * (1.0 - smoothstep(uScnBase.y, uScnBase.y + 0.012, rq));
    c *= 1.0 - 0.85 * band * (1.0 - under);
    // a faint sheen on the glass, strongest where it is seen at a grazing angle
    float graze = 1.0 - clamp(rd.y, 0.0, 1.0);
    c += uLamp * (0.012 * graze * graze * graze * (1.0 - under));
  }
  return c;
}

float scn_ball(vec3 ro, vec3 rd, vec3 c, float r) {
  if (r <= 0.0) return -1.0;
  vec3 oc = ro - c;
  float b = dot(oc, rd);
  float disc = b * b - (dot(oc, oc) - r * r);
  if (disc < 0.0) return -1.0;
  float t = -b - sqrt(disc);
  return t > 1e-4 ? t : -1.0;
}

float scn_bar(vec3 ro, vec3 rd, vec3 a, vec3 w, float len, float r) {
  vec3 o = ro - a;
  vec3 op = o - w * dot(o, w);
  vec3 dp = rd - w * dot(rd, w);
  float qa = dot(dp, dp);
  if (qa < 1e-9) return -1.0;
  float qb = dot(op, dp);
  float disc = qb * qb - qa * (dot(op, op) - r * r);
  if (disc < 0.0) return -1.0;
  float t = (-qb - sqrt(disc)) / qa;
  if (t <= 1e-4) return -1.0;
  float s = dot(o + rd * t, w);
  return (s >= 0.0 && s <= len) ? t : -1.0;
}

void scn_ring(vec3 ro, vec3 rd, inout float tb, inout vec3 nb) {
  float y0 = uScnFloorY;
  float y1 = uScnFloorY + uScnBase.z;
  if (abs(rd.y) > 1e-6) {
    for (int k = 0; k < 2; k++) {
      float y = k == 0 ? y1 : y0;
      float t = (y - ro.y) / rd.y;
      if (t > 1e-4 && t < tb) {
        float r = length(ro.xz + rd.xz * t);
        if (r >= uScnBase.x && r <= uScnBase.y) { tb = t; nb = vec3(0.0, k == 0 ? 1.0 : -1.0, 0.0); }
      }
    }
  }
  float qa = dot(rd.xz, rd.xz);
  if (qa < 1e-9) return;
  float qb = dot(ro.xz, rd.xz);
  float oo = dot(ro.xz, ro.xz);
  for (int k = 0; k < 2; k++) {
    float rr = k == 0 ? uScnBase.y : uScnBase.x;
    float disc = qb * qb - qa * (oo - rr * rr);
    if (disc < 0.0) continue;
    float s = sqrt(disc);
    for (int m = 0; m < 2; m++) {
      float t = (-qb + (m == 0 ? -s : s)) / qa;
      if (t > 1e-4 && t < tb) {
        vec3 p = ro + rd * t;
        if (p.y >= y0 && p.y <= y1) { tb = t; nb = vec3(p.x, 0.0, p.z) / rr * (k == 0 ? 1.0 : -1.0); }
      }
    }
  }
}

vec3 scn_lit(vec3 p, vec3 n) {
  vec3 l = -p;
  float d2 = max(dot(l, l), 1e-4);
  float ndl = dot(n, l * inversesqrt(d2));
  float wrap = clamp((ndl + 0.3) / 1.3, 0.0, 1.0);
  return uLamp * (wrap / (0.35 + d2));
}

bool scn_hit(vec3 ro, vec3 rd, out ScnHit h) {
  h.t = 1e9;
  h.n = vec3(0.0, 1.0, 0.0);
  h.color = vec3(0.0);
  h.gloss = 0.0;
  int what = 0;
  float tb = 1e9;
  vec3 nb = vec3(0.0, 1.0, 0.0);
  if (ro.y > uScnFloorY && rd.y < -1e-6) {
    tb = (uScnFloorY - ro.y) / rd.y;
    what = 1;
  }
  // the base ring is drawn only from above the table: from below it would sit over the
  // underside of the lamp (the glass of the table hides it there)
  float tr = tb;
  if (ro.y > uScnFloorY) scn_ring(ro, rd, tr, nb);
  // the point where the line of sight meets the table, and its mirror ray: the legs seen in
  // the table (the stand in the reflection, not only the lamp)
  bool onFloor = what == 1;
  vec3 pf = ro + rd * tb;
  vec3 rr = vec3(rd.x, -rd.y, rd.z);
  bool legSeen = false;
  if (tr < tb) { tb = tr; what = 2; }
  // the legs and the hub are drawn only from above the table, as the base ring is: from
  // below they would cross the underside of the lamp
  bool above = ro.y > uScnFloorY - 1e-4;
  for (int i = 0; i < 4; i++) {
    float r = uScnLegR[i];
    if (r <= 0.0 || !above) continue;
    vec3 a = uScnLegA[i];
    vec3 ab = uScnLegB[i] - a;
    float len = length(ab);
    vec3 w = len > 1e-6 ? ab / len : vec3(0.0, 1.0, 0.0);
    float t = len > 1e-6 ? scn_bar(ro, rd, a, w, len, r) : -1.0;
    if (onFloor && len > 1e-6 && scn_bar(pf, rr, a, w, len, r) > 0.0) legSeen = true;
    if (t > 0.0 && t < tb) {
      vec3 p = ro + rd * t - a;
      tb = t; what = 3; nb = (p - w * dot(p, w)) / r;
    }
    t = scn_ball(ro, rd, a, r);
    if (t > 0.0 && t < tb) { tb = t; what = 3; nb = (ro + rd * t - a) / r; }
    t = scn_ball(ro, rd, uScnLegB[i], r);
    if (t > 0.0 && t < tb) { tb = t; what = 3; nb = (ro + rd * t - uScnLegB[i]) / r; }
  }
  if (what == 0) return false;
  vec3 p = ro + rd * tb;
  h.t = tb;
  h.n = normalize(nb);
  vec3 light = scn_lit(p, h.n);
  if (what == 1) {
    float r = length(p.xz);
    float fade = exp(-r * r * 0.09);
    float gap = max(max(uScnBase.x - r, r - uScnBase.y), 0.0);
    float shade = 1.0 - 0.8 * exp(-gap / 0.07);
    h.color = light * (0.07 * shade * fade);
    h.gloss = 0.2 * fade * mix(0.6, 1.0, shade);
    if (legSeen) {
      // a leg in the reflection: dark metal, faintly lit, in place of the lamp behind it
      h.color += uLamp * (0.012 * fade);
      h.gloss *= 0.12;
    }
  } else if (what == 2) {
    h.color = light * 0.05 + vec3(0.002, 0.002, 0.003);
    h.gloss = 0.3;
  } else {
    h.color = light * vec3(0.5, 0.52, 0.56) + vec3(0.003, 0.003, 0.004);
    h.gloss = 0.12;
  }
  return true;
}
`;

export const studio = {
  id: 'studio',
  glsl,
  uniforms(settings, frame) {
    const st = studioStand(settings.solid);
    return {
      uScnFloorY: st.floorY,
      uScnBase: st.base,
      uScnLegA: st.legA,
      uScnLegB: st.legB,
      uScnLegR: st.legR,
      uScnLight: studioLights(frame && frame.time),
    };
  },
};
