// camera: the view from the settings. Owner: T04 (plans/T04-camera-input.md).
// architecture.md R5, §3 idea 2; the Camera and View typedefs in src/contracts.js.
//
// PURPOSE: Turns the viewpoint settings (yaw, pitch, dist, inside, spin, and solid for its
//          size) into a View each frame, and owns every bit of smoothing, so a change from
//          anywhere (a gesture, the controls, the auto show, the address) is eased to and
//          never jumps.
//   - Outside: the eye orbits the centre at `dist` on the direction back(yaw, pitch)
//     (src/core/vec.js lookBasis) and looks at the centre; field of view FOV_OUT, narrowed to
//     FOV_TALL on a tall view (outsideFov).
//   - Inside: the eye sits at EYE_IN times the solid's inradius from the centre, on the same
//     direction, and looks along -back: yaw and pitch turn the gaze (and move the eye round a
//     small sphere about the centre, far from every wall); field of view FOV_IN across the
//     shorter side, narrowed on a tall or wide view so that the longer side spans at most
//     LONG_MAX (a phone held upright would otherwise see 124 degrees top to bottom).
//   - The passage between them is one weight w (0 outside, 1 inside) eased by a critically
//     damped spring (about one and a half seconds; reversible midway with no jump in speed). The eye's
//     distance from the centre goes from dist to the inside distance with w, and the field
//     of view with it. The gaze never changes during the passage. On the way the eye is
//     bent toward the centre of the face it passes through, so it crosses the glass at the
//     face's centre, far from the frame and the LEDs (passageEye); the face is the door (a wall
//     piece, solidWalls) the view direction points at when the passage starts, kept with its
//     solid until the passage rests.
//   - Yaw, pitch and the distance (by ratio) are eased with springs whose speed and
//     speeding-up are limited, so a far change (the show, a control) is a smooth swing; yaw
//     the short way round.
//   - Auto-rotation: spin * SPIN_RATE rad/s is added to the yaw as a phase of the camera's
//     own (the camera never writes the store; fold hands the phase over). Any change of yaw, pitch, dist or inside stops it
//     at once (a drag takes over); after SPIN_IDLE seconds with no change it comes back
//     smoothly. View.moving does not count it (T00-D9).
//   - snap(settings) jumps to the settings, with no auto-rotation phase; the auto-rotation
//     runs on at once (it is not eased back in).
//   - fold(settings) -> yaw | null (beyond the contract, additive; D-16): folds the
//     auto-rotation's angle into the yaw, so that the store, and the page address, hold the
//     direction on the screen. It returns the yaw the store should now hold (settings.yaw
//     plus the phase, wrapped as the store wraps it), or null when there is no phase, and
//     clears the phase, moving the eased yaw by the same angle: the direction shown is the
//     same the frame before and after, and the auto-rotation runs on from there with no
//     pause (the folded yaw is not taken as a change of the view). The caller writes the
//     returned yaw to the store.
// USAGE:  import { createCamera } from './camera/index.js';
//         const camera = createCamera(); camera.snap(settings);
//         const view = camera.step(dt, settings, { width, height });
//         const y = camera.fold(store.get()); if (y !== null) store.set({ yaw: y });
//         A step before any snap snaps first. dt is clamped to 0..0.25 s.
// OUTPUT: View: fresh arrays each call. View.inside is read from the geometry (the eye is
//         inside every face plane), not from the setting.

import { normalizeValue } from '../contracts.js';
import { isInside, solidData, solidWalls } from '../core/solids.js';
import { clamp, dot, lookBasis } from '../core/vec.js';
import { springStep } from './spring.js';

export const FOV_OUT = 0.75;
export const FOV_IN = 1.4;
/** The most the longer side of the view spans inside, radians. */
export const LONG_MAX = 2.0;

/** The inside field of view (across the shorter side) for a viewport { width, height }. */
export function insideFov(viewport) {
  const w = viewport?.width;
  const h = viewport?.height;
  if (!(w > 0 && h > 0)) return FOV_IN;
  const aspect = Math.max(w, h) / Math.min(w, h);
  return Math.max(FOV_OUT, Math.min(FOV_IN, 2 * Math.atan(Math.tan(LONG_MAX / 2) / aspect)));
}
/** The outside field of view on a tall view (a phone held upright), across its width. */
export const FOV_TALL = 0.63;

/**
 * The outside field of view (across the shorter side) for a viewport { width, height }:
 * FOV_OUT on a wide or square view, narrowing to FOV_TALL on a tall one, so that on a phone
 * held upright the lamp fills the width instead of sitting small in a tall empty frame.
 */
export function outsideFov(viewport) {
  const w = viewport?.width;
  const h = viewport?.height;
  if (!(w > 0 && h > 0)) return FOV_OUT;
  return FOV_OUT + (FOV_TALL - FOV_OUT) * (1 - smoothstep(0.56, 1, w / h));
}
/** The eye's distance from the centre inside, as a fraction of the inradius. */
export const EYE_IN = 0.2;
/** Auto-rotation: radians a second at spin 1. */
export const SPIN_RATE = 0.5;
/** Seconds with no change to the view before auto-rotation comes back. */
export const SPIN_IDLE = 0.6;

const PI = Math.PI;
const TAU = 2 * PI;
const ANGLE = { omega: 18, maxSpeed: 8, maxAccel: 40, eps: 1e-4, epsV: 1e-3 };
const ZOOM = { omega: 12, maxSpeed: 3, maxAccel: 20, eps: 1e-4, epsV: 1e-3 };
const PASS = { omega: 4.5, eps: 1e-4, epsV: 1e-3 };
const SIZE = { omega: 6, eps: 1e-5, epsV: 1e-4 };

export const wrapPi = (a) => a - TAU * Math.floor((a + PI) / TAU);

export function smoothstep(a, b, x) {
  if (!(b > a)) return x < a ? 0 : 1;
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** The door (solidWalls(id).doors) whose centre the unit direction b points at most. */
export function doorToward(doors, b) {
  let best = doors[0];
  let most = -Infinity;
  for (const door of doors) {
    const l = Math.hypot(door.c[0], door.c[1], door.c[2]) || 1;
    const d = dot(door.c, b) / l;
    if (d > most) { most = d; best = door; }
  }
  return best;
}

/** How far from the face's edges the eye crosses the glass, as a share of the face's inradius. */
export const CROSS_MARGIN = 0.45;

/**
 * On a convex solid: how much of the way from x (where the line of sight meets the plane of
 * face f) to the face's centre the crossing point must move to be CROSS_MARGIN of the face's
 * inradius from every edge: 0 when x is already that far in, up to 1 (the centre). The
 * in-plane distance from a point p of the plane to the edge it shares with face j is
 * (h_j - n_j.p) / sin(angle between the normals); it is linear in p, so the smallest share
 * is found plane by plane. Continuous in x.
 */
export function crossShare(normals, offsets, f, x) {
  const n = normals[f];
  const c = [n[0] * offsets[f], n[1] * offsets[f], n[2] * offsets[f]];
  let rho = Infinity;
  const parts = [];
  normals.forEach((m, j) => {
    if (j === f) return;
    const cos = dot(m, n);
    if (cos > 0.999 || cos < -0.999) return;
    const s = Math.sqrt(1 - cos * cos);
    const g0 = (offsets[j] - dot(m, x)) / s;
    const g1 = (offsets[j] - dot(m, c)) / s;
    rho = Math.min(rho, g1);
    parts.push([g0, g1]);
  });
  const want = CROSS_MARGIN * rho;
  let share = 0;
  for (const [g0, g1] of parts) if (g0 < want && g1 > g0) share = Math.max(share, (want - g0) / (g1 - g0));
  return clamp(share, 0, 1);
}

/**
 * The eye for the passage: at distance r on the way from d (outside) to rIn (inside) along
 * the unit direction b, bent toward a point of the door so that it crosses the glass well
 * inside a wall piece, away from the frame and the LEDs. Returns r * (b + k q (t - b)),
 * where t is the door's point divided by the crossing distance, q how much of the bend is
 * needed and k is 0 at r = d and at r = rIn and 1 at the crossing; k is smooth, so the
 * eye's path is too. On a convex solid the crossing is where b meets the door's plane, the
 * point is on that face's axis and q is crossShare; on a star the crossing is at the
 * door's centre (q = 1). A star is star-shaped about its centre, so the path enters it once.
 */
export function passageEye(b, r, d, rIn, door, data) {
  const n = door.n;
  const nb = Math.max(dot(n, b), 1e-3);
  const span = d - rIn;
  let rTrue;
  let t;
  let q;
  if (data.layer === 0) {
    const h = data.offsets[door.f];
    rTrue = h / nb;
    t = [nb * n[0], nb * n[1], nb * n[2]];
    q = crossShare(data.normals, data.offsets, door.f, [b[0] * rTrue, b[1] * rTrue, b[2] * rTrue]);
  } else {
    rTrue = Math.hypot(door.c[0], door.c[1], door.c[2]);
    t = [door.c[0] / rTrue, door.c[1] / rTrue, door.c[2] / rTrue];
    q = 1;
  }
  // the crossing where the bend peaks: the true one, unless it lies past nine tenths of the
  // way out (a grazing line of sight on a convex solid); never pulled outward, so from far
  // away the eye still crosses at the door
  const rc = Math.min(rTrue, rIn + 0.9 * span);
  const k = r <= rc ? smoothstep(rIn, rc, r) : 1 - smoothstep(rc, d, r);
  if (k === 0) return [r * b[0], r * b[1], r * b[2]];
  const kq = k * q;
  return [0, 1, 2].map((i) => r * (b[i] + kq * (t[i] - b[i])));
}

function settled(x, v, target, p) {
  return Math.abs(x - target) < p.eps && Math.abs(v) < p.epsV;
}

export function createCamera() {
  let ready = false;
  let yaw = 0;
  let yawV = 0;
  let pitch = 0;
  let pitchV = 0;
  let logDist = 0;
  let logDistV = 0;
  let w = 0;
  let wV = 0;
  let inr = 1;
  let inrV = 0;
  let face = null;
  let phase = 0;
  let hold = 0;
  let idle = 0;
  let last = null;

  function snap(settings) {
    yaw = wrapPi(settings.yaw);
    pitch = settings.pitch;
    logDist = Math.log(settings.dist);
    w = settings.inside ? 1 : 0;
    inr = solidData(settings.solid).inradius;
    yawV = pitchV = logDistV = wV = inrV = 0;
    face = null;
    phase = 0;
    // a snap arrives already turning (the show cuts in the dark; a still new view that
    // starts to turn half a second after the light comes back reads as a stall)
    hold = 1;
    idle = SPIN_IDLE;
    last = { yaw: settings.yaw, pitch: settings.pitch, dist: settings.dist, inside: settings.inside };
    ready = true;
  }

  function step(dt, settings, viewport) {
    if (!ready) snap(settings);
    dt = Number.isFinite(dt) ? clamp(dt, 0, 0.25) : 0;
    const data = solidData(settings.solid);

    // Auto-rotation: held off while the view is being changed, back after an idle spell.
    const changed = settings.yaw !== last.yaw || settings.pitch !== last.pitch || settings.dist !== last.dist || settings.inside !== last.inside;
    last = { yaw: settings.yaw, pitch: settings.pitch, dist: settings.dist, inside: settings.inside };
    if (changed) idle = 0;
    else idle += dt;
    if (idle > SPIN_IDLE) hold = 1 - (1 - hold) * Math.exp(-dt / 0.6);
    else hold *= Math.exp(-dt / 0.08);
    // Auto-rotation is opt-in: it runs only while the turn switch is on (spin is its speed).
    const rate = settings.turn ? settings.spin : 0;
    phase = wrapPi(phase + rate * SPIN_RATE * hold * dt);

    // Yaw the short way round, pitch, distance by ratio.
    const yawTarget = yaw + wrapPi(settings.yaw - yaw);
    [yaw, yawV] = springStep(yaw, yawV, yawTarget, ANGLE.omega, dt, ANGLE.maxSpeed, ANGLE.maxAccel);
    if (settled(yaw, yawV, yawTarget, ANGLE)) { yaw = yawTarget; yawV = 0; }
    const yawAtRest = yaw === yawTarget && yawV === 0;
    if (Math.abs(yaw) > PI) yaw = wrapPi(yaw);
    [pitch, pitchV] = springStep(pitch, pitchV, settings.pitch, ANGLE.omega, dt, ANGLE.maxSpeed, ANGLE.maxAccel);
    if (settled(pitch, pitchV, settings.pitch, ANGLE)) { pitch = settings.pitch; pitchV = 0; }
    const logTarget = Math.log(settings.dist);
    [logDist, logDistV] = springStep(logDist, logDistV, logTarget, ZOOM.omega, dt, ZOOM.maxSpeed, ZOOM.maxAccel);
    if (settled(logDist, logDistV, logTarget, ZOOM)) { logDist = logTarget; logDistV = 0; }
    [inr, inrV] = springStep(inr, inrV, data.inradius, SIZE.omega, dt);
    if (settled(inr, inrV, data.inradius, SIZE)) { inr = data.inradius; inrV = 0; }

    const basis = lookBasis(yaw + phase, pitch);
    const b = basis.back;

    // The passage. The face is chosen while the passage is at rest and kept while it runs.
    const wTarget = settings.inside ? 1 : 0;
    if (face === null || (wV === 0 && (w === 0 || w === 1))) face = { data, door: doorToward(solidWalls(settings.solid).doors, b) };
    [w, wV] = springStep(w, wV, wTarget, PASS.omega, dt);
    if (settled(w, wV, wTarget, PASS)) { w = wTarget; wV = 0; }
    const wc = clamp(w, 0, 1);

    const d = Math.exp(logDist);
    const rIn = EYE_IN * inr;
    const r = d + (rIn - d) * wc;
    const pos = passageEye(b, r, d, rIn, face.door, face.data);
    const fovOut = outsideFov(viewport);
    const fov = fovOut + (Math.max(fovOut, insideFov(viewport)) - fovOut) * wc;

    const moving = !yawAtRest || pitchV !== 0 || logDistV !== 0 || wV !== 0 || inrV !== 0 ||
      pitch !== settings.pitch || logDist !== logTarget || w !== wTarget || inr !== data.inradius;

    return {
      pos,
      right: basis.right,
      up: basis.up,
      back: b,
      fov,
      inside: isInside(data, pos),
      moving,
    };
  }

  function fold(settings) {
    if (!ready || phase === 0) return null;
    const folded = normalizeValue('yaw', settings.yaw + phase);
    // the eased yaw moves by the phase (a whole turn either way changes no direction), so
    // its distance to the new target, its speed and the direction shown all stay the same
    yaw = wrapPi(yaw + phase);
    phase = 0;
    // the store's new yaw is the fold, not a change of the view (no pause of the turn);
    // a change the camera has not stepped yet is still seen as one
    if (last.yaw === settings.yaw) last = { ...last, yaw: folded };
    return folded;
  }

  return { step, snap, fold };
}
