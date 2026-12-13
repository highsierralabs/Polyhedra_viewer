// scene: the fixture setting. Owner: T00 (plans/T00-foundation.md, M3). Not the product
// (T02 writes src/scenes): a Scene as the contract types it, for the fixture host.
// A black background, a faint scn_env (a dim gradient and one soft violet light), and a
// scn_hit on a floor plane at uBottom, so the seam where a stand meets the solid is
// exercised: the floor touches the solid's lowest point, is lit by uLamp, fades with
// distance, and is glossy enough to show the lamp's reflection.
//
// USAGE:  import { fixtureScene, scenes } from '../fixtures/scene.js';
//   fixtureScene  { id: 'fixture', glsl, uniforms(settings, frame) }
//   scenes        [fixtureScene]: the host uses it for every settings.scene

export const fixtureScene = {
  id: 'fixture',
  glsl: `
uniform vec3 uScnFloor;
uniform float uScnGloss;
vec3 scn_env(vec3 rd) {
  float up = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 base = mix(vec3(0.004, 0.003, 0.006), vec3(0.02, 0.025, 0.04), up);
  float spot = pow(max(dot(rd, normalize(vec3(-0.6, 0.35, -0.7))), 0.0), 20.0);
  return base + vec3(0.25, 0.08, 0.3) * spot;
}
vec3 scn_background(vec3 ro, vec3 rd) {
  return vec3(0.0);
}
bool scn_hit(vec3 ro, vec3 rd, out ScnHit h) {
  h.t = 1e9;
  h.n = vec3(0.0, 1.0, 0.0);
  h.color = vec3(0.0);
  h.gloss = 0.0;
  if (abs(rd.y) < 1e-5) return false;
  float t = (uBottom - ro.y) / rd.y;
  if (t <= 0.0) return false;
  vec3 p = ro + rd * t;
  float fade = exp(-dot(p.xz, p.xz) * 0.15);
  float light = 1.0 / (1.0 + 2.0 * dot(p, p));
  h.t = t;
  h.n = vec3(0.0, ro.y >= uBottom ? 1.0 : -1.0, 0.0);
  h.color = (uScnFloor + uLamp * light * 0.25) * fade;
  h.gloss = uScnGloss * fade;
  return true;
}
`,
  uniforms() {
    return { uScnFloor: [0.006, 0.006, 0.008], uScnGloss: 0.35 };
  },
};

export const scenes = [fixtureScene];
