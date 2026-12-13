// gestures: the arithmetic of the picture gestures, with no DOM. Owner: T04
// (plans/T04-camera-input.md). src/input/index.js feeds it browser events.
//
// USAGE:  import { dragPatch, wheelNotches, createZoom, keyAction, createVelocity, createTaps, ... } from './gestures.js';
//   dragPatch(settings, dx, dy, size) -> { yaw, pitch }   a drag of dx, dy CSS pixels on a
//       picture whose shorter side is `size` pixels. The drag grabs what is seen: outside,
//       the lamp follows the finger (right: the eye goes left round it, yaw falls; down: the
//       eye rises, pitch grows); inside, the mirror room follows the finger, so the gaze
//       turns the other way (right: the gaze turns left, yaw grows; down: the gaze tilts
//       up, pitch falls). Outside a drag across the shorter side turns OUT_TURN radians;
//       inside LOOK_TURN, the inside field of view, so the room stays under the finger.
//       The store clamps the pitch to its range (no flip at the poles) and wraps the yaw.
//   wheelNotches(deltaY, deltaMode) -> notches (positive: toward the user, zoom out)
//       100 px, 3 lines or 1 page count as a notch; a pixel event of 50 px or more counts
//       as at least one (Firefox sends 66.7 px); smaller pixel events (a touchpad) count
//       as their share of a notch.
//   createZoom() -> { zoom(settings, amount, now) -> patch | null }
//       amount: the change of ln(dist) asked for (ZOOM_STEP a notch; negative is in).
//       Outside, dist changes by that ratio. Pushing on past the nearest dist by PUSH in
//       all (within PUSH_MS of the last zoom) goes inside: { dist: min, inside: 1 }.
//       Inside, zooming in does nothing more; zooming out by PUSH comes out:
//       { inside: 0, dist: at least EXIT_DIST }.
//   keyAction(key) -> { turn: [dyaw, dpitch] } | { zoom: amount } | null
//       ArrowLeft and ArrowRight, ArrowUp and ArrowDown turn by KEY_TURN; + (or =) zooms in
//       and - (or _) out by a notch. Left turns the lamp to the left outside and the gaze
//       to the left inside: both are yaw up. Up turns the lamp's front up outside and the
//       gaze up inside: both are pitch down. Any other key: null (not ours).
//   createVelocity() -> { reset(), add(t, x, y), release(t) -> [vx, vy] px/s }
//       From the moves of the last VELOCITY_MS; zero when the pointer rested for
//       REST_MS before the release.
//   createTaps() -> { down(t, x, y), move(x, y), cancel(), up(t, x, y) -> boolean }
//       up returns true when this tap and the one before make a double tap: each tap
//       shorter than TAP_MS and moving under TAP_SLOP px, the second ending within
//       DOUBLE_MS of the first and within DOUBLE_SLOP px of it.
//   momentumStep(v, dt) -> v after dt of decay (time constant MOMENTUM_TAU)
//   Momentum after a release: MOMENTUM_GAIN of the release's turning speed, at most
//   MOMENTUM_MAX rad/s, decaying with MOMENTUM_TAU until under MOMENTUM_MIN: at most
//   MOMENTUM_MAX * MOMENTUM_TAU (0.625 rad) of extra turn.

import { SCHEMA } from '../contracts.js';

export const OUT_TURN = 3.5;
/** The camera's inside field of view (src/camera FOV_IN), repeated: input may not import camera. */
export const LOOK_TURN = 1.4;
export const ZOOM_STEP = 0.12;
export const PUSH = 0.1;
export const PUSH_MS = 800;
export const EXIT_DIST = 2.2;
export const KEY_TURN = 0.08;
export const VELOCITY_MS = 100;
export const REST_MS = 60;
export const MOMENTUM_TAU = 0.25;
/** The share of the release speed that carries on. */
export const MOMENTUM_GAIN = 0.35;
export const MOMENTUM_MAX = 2.5;
export const MOMENTUM_MIN = 0.05;
export const TAP_MS = 300;
export const TAP_SLOP = 10;
export const DOUBLE_MS = 450;
export const DOUBLE_SLOP = 30;

/** The yaw and pitch rates (radians a pixel) for a picture whose shorter side is `size`. */
export function turnRates(inside, size) {
  const s = Math.max(1, size);
  return inside ? [LOOK_TURN / s, -LOOK_TURN / s] : [-OUT_TURN / s, OUT_TURN / s];
}

export function dragPatch(settings, dx, dy, size) {
  const [ky, kp] = turnRates(settings.inside, size);
  return { yaw: settings.yaw + ky * dx, pitch: settings.pitch + kp * dy };
}

export function wheelNotches(deltaY, deltaMode = 0) {
  if (!Number.isFinite(deltaY) || deltaY === 0) return 0;
  if (deltaMode === 1) return deltaY / 3;
  if (deltaMode === 2) return deltaY;
  const n = deltaY / 100;
  return Math.abs(deltaY) >= 50 ? Math.sign(n) * Math.max(1, Math.abs(n)) : n;
}

export function createZoom() {
  let inPush = 0;
  let outPush = 0;
  let last = -Infinity;
  return {
    zoom(settings, amount, now) {
      if (!Number.isFinite(amount) || amount === 0) return null;
      if (now - last > PUSH_MS) { inPush = 0; outPush = 0; }
      last = now;
      if (settings.inside) {
        inPush = 0;
        if (amount < 0) { outPush = 0; return null; }
        outPush += amount;
        if (outPush < PUSH) return null;
        outPush = 0;
        return { inside: 0, dist: Math.max(settings.dist, EXIT_DIST) };
      }
      outPush = 0;
      const lo = Math.log(SCHEMA.dist.min);
      const want = Math.log(settings.dist) + amount;
      if (want >= lo) {
        if (amount > 0) inPush = 0;
        return { dist: Math.exp(want) };
      }
      inPush += lo - want; // only the part asked for beyond the nearest dist
      if (inPush < PUSH) return { dist: SCHEMA.dist.min };
      inPush = 0;
      return { dist: SCHEMA.dist.min, inside: 1 };
    },
  };
}

const KEYS = {
  ArrowLeft: { turn: [KEY_TURN, 0] },
  ArrowRight: { turn: [-KEY_TURN, 0] },
  ArrowUp: { turn: [0, -KEY_TURN] },
  ArrowDown: { turn: [0, KEY_TURN] },
  '+': { zoom: -ZOOM_STEP },
  '=': { zoom: -ZOOM_STEP },
  '-': { zoom: ZOOM_STEP },
  _: { zoom: ZOOM_STEP },
};

export function keyAction(key) {
  return Object.prototype.hasOwnProperty.call(KEYS, key) ? KEYS[key] : null;
}

export function createVelocity() {
  let samples = [];
  return {
    reset() { samples = []; },
    add(t, x, y) {
      samples.push([t, x, y]);
      while (samples.length > 2 && t - samples[0][0] > VELOCITY_MS) samples.shift();
    },
    release(t) {
      if (samples.length < 2) return [0, 0];
      const lastS = samples[samples.length - 1];
      if (t - lastS[0] > REST_MS) return [0, 0];
      const firstS = samples[0];
      const span = (lastS[0] - firstS[0]) / 1000;
      if (span < 0.008) return [0, 0];
      return [(lastS[1] - firstS[1]) / span, (lastS[2] - firstS[2]) / span];
    },
  };
}

export function momentumStep(v, dt) {
  return v * Math.exp(-dt / MOMENTUM_TAU);
}

export function createTaps() {
  let start = null;
  let prev = null;
  return {
    down(t, x, y) { start = { t, x, y, moved: 0 }; },
    move(x, y) {
      if (start) start.moved = Math.max(start.moved, Math.hypot(x - start.x, y - start.y));
    },
    cancel() { start = null; prev = null; },
    up(t, x, y) {
      const s = start;
      start = null;
      if (!s) return false;
      const moved = Math.max(s.moved, Math.hypot(x - s.x, y - s.y));
      if (t - s.t > TAP_MS || moved > TAP_SLOP) { prev = null; return false; }
      if (prev && t - prev.t <= DOUBLE_MS && Math.hypot(x - prev.x, y - prev.y) <= DOUBLE_SLOP) {
        prev = null;
        return true;
      }
      prev = { t, x, y };
      return false;
    },
  };
}
