// camera: the fixture camera. Owner: T00 (plans/T00-foundation.md, M3). Not the product
// (T04 writes src/camera): a Camera as the contract types it, with no easing.
// Outside: the eye orbits the centre at `dist`, at yaw and pitch, looking at the centre,
// field of view 0.75 rad. Inside (inside = 1): the eye near the centre, the gaze along
// -back of the same yaw and pitch, field of view 1.4 rad. Auto-rotation (spin) adds
// spin * 0.5 rad a second to the yaw, as a phase of its own (not written to the store).
// View.moving is always false: nothing is eased, and auto-rotation alone is not "moving"
// (src/contracts.js, View).
//
// USAGE:  import { createCamera } from '../fixtures/camera.js';
//         const camera = createCamera(); camera.snap(settings); const view = camera.step(dt, settings, viewport);

import { lookBasis, scale } from '../../src/core/vec.js';

export function createCamera() {
  let spinPhase = 0;
  return {
    snap() {},
    step(dt, settings) {
      spinPhase += (dt || 0) * settings.spin * 0.5;
      const b = lookBasis(settings.yaw + spinPhase, settings.pitch);
      const inside = settings.inside === 1;
      return {
        pos: inside ? [0.03, 0.02, 0.01] : scale(b.back, settings.dist),
        right: b.right,
        up: b.up,
        back: b.back,
        fov: inside ? 1.4 : 0.75,
        inside,
        moving: false,
      };
    },
  };
}
