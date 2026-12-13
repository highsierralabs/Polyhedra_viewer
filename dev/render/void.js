// void: a black-void stand-in scene for T01's checks (dev only; T02 writes the real one).
// Owner: T01 (plans/T01-renderer.md). Nothing but black: no background, a scn_env of
// almost nothing, no surface. Used to check that the void beside the lamp reads black
// after the bloom and the tone mapping (dev/render/demo.js ?void=1).

export const voidScene = {
  id: 'void',
  glsl: `
vec3 scn_env(vec3 rd) { return vec3(0.0005); }
vec3 scn_background(vec3 ro, vec3 rd) { return vec3(0.0); }
bool scn_hit(vec3 ro, vec3 rd, out ScnHit h) {
  h.t = 1e9;
  h.n = vec3(0.0, 1.0, 0.0);
  h.color = vec3(0.0);
  h.gloss = 0.0;
  return false;
}
`,
  uniforms() {
    return {};
  },
};
