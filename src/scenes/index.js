// scenes: the three settings round the lamp. Owner: T02 (plans/T02-scenes.md).
// architecture.md R4, §3 "GLSL assembly"; the chunk contract is GLSL_CONTRACT in
// src/contracts.js.
//
// USAGE:  import { scenes } from './scenes/index.js';
//   scenes  [studio, void, space]: one Scene ({ id, glsl, uniforms(settings, frame) }) for
//           each id of SCENES, in that order. Each glsl defines scn_background, scn_env and
//           scn_hit; its own names start scn_ and its uniforms uScn. One scene is compiled
//           into a program at a time, so the three reuse names among themselves.
//   Also exported for the checks and the dev pages: studio, voidScene, space, studioStand,
//   studioLights.

import { space } from './space.js';
import { studio, studioLights, studioStand } from './studio.js';
import { voidScene } from './void.js';

export const scenes = [studio, voidScene, space];

export { space, studio, studioLights, studioStand, voidScene };
