// void: the black void setting. Owner: T02 (plans/T02-scenes.md, M2). A Scene as
// src/contracts.js types it. Black everywhere, nothing to hit, nothing for the glass to
// reflect, and no uniform: it costs nothing beyond the lamp.
//
// USAGE:  import { voidScene } from './void.js';   { id: 'void', glsl, uniforms() -> {} }

const glsl = `
vec3 scn_env(vec3 rd) {
  return vec3(0.0);
}

vec3 scn_background(vec3 ro, vec3 rd) {
  return vec3(0.0);
}

bool scn_hit(vec3 ro, vec3 rd, out ScnHit h) {
  h.t = 1e9;
  h.n = vec3(0.0, 1.0, 0.0);
  h.color = vec3(0.0);
  h.gloss = 0.0;
  return false;
}
`;

export const voidScene = {
  id: 'void',
  glsl,
  uniforms() {
    return {};
  },
};
