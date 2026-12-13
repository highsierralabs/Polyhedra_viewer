// spring: the one easing the camera uses. Owner: T04 (plans/T04-camera-input.md).
//
// USAGE:  import { springStep } from './spring.js';
//   springStep(x, v, target, omega, dt, maxSpeed?, maxAccel?) -> [x, v]
//     One step of a critically damped spring from position x and velocity v toward target,
//     solved exactly (stable at any dt, never overshoots from rest). omega is the stiffness
//     (1/s): about 4.6 / omega seconds to cover 95% of a step.
//     maxSpeed: the speed is held to it (a far target is approached at that speed).
//     maxAccel: the speed may grow by at most this much a second (a far target starts
//     smoothly instead of at full speed); slowing down is never limited, so the spring
//     still stops where it should.

export function springStep(x, v, target, omega, dt, maxSpeed = Infinity, maxAccel = Infinity) {
  if (!(dt > 0)) return [x, v];
  const d = x - target;
  const e = Math.exp(-omega * dt);
  const c = v + omega * d;
  const nd = (d + c * dt) * e;
  let nv = (v - omega * c * dt) * e;
  const speedUp = Math.abs(nv) > Math.abs(v) || Math.sign(nv) !== Math.sign(v);
  let limited = false;
  if (speedUp && Math.abs(nv) > maxSpeed) {
    nv = Math.sign(nv) * maxSpeed;
    limited = true;
  }
  if (speedUp && Number.isFinite(maxAccel)) {
    // Measured from the old speed in the direction of the new velocity.
    const along = Math.sign(nv) === Math.sign(v) ? Math.abs(v) : 0;
    const most = along + maxAccel * dt;
    if (Math.abs(nv) > most) {
      nv = Math.sign(nv) * most;
      limited = true;
    }
  }
  if (!limited) return [target + nd, nv];
  // Limited: move with the mean of the old and new velocity, never past the target.
  let step = ((v + nv) / 2) * dt;
  if (Math.sign(step) === Math.sign(-d) && Math.abs(step) > Math.abs(d)) step = -d;
  return [x + step, nv];
}
