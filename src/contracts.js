// contracts: the interfaces every module of Polyhedra Viewer builds against.
// Owner: T00 (plans/T00-foundation.md). Frozen when T00 is done; after that a change is a
// contract change request (AGENTS.md, "Plan files"). architecture.md §4 says what is here.
//
// Plain literals only: no Object.freeze, no imports, no DOM. Never change an exported value
// at run time.
//
// Conventions, used everywhere:
//   - World: the solid is centred at the origin with circumradius 1, y up, right-handed.
//     The solid does not turn; the camera moves (auto-rotation is the camera's).
//   - A camera basis is { right, up, back }, unit vectors with right x up = back; the camera
//     looks along -back. As a GLSL mat3 (uCamBasis) the columns are right, up, back, and as
//     a flat array it is column-major: [...right, ...up, ...back].
//   - The field of view spans the shorter side of the view (a phone held upright sees the
//     whole lamp). A pixel's angle is fov / min(width, height) (src/core/vec.js, viewRay).
//   - Colours in GLSL are linear and unbounded; the renderer tone-maps.
//   - Sizes in Frame are CSS pixels; uRes is in target (device) pixels.
//   - Store sources: 'init', 'link', 'ui', 'input', 'show', 'main'.

/** The id of the test hook on window. */
export const HOOK = '__psv';

/** Element ids in src/shell.html. */
export const IDS = { canvas: 'psv-canvas', ui: 'psv-ui', fallback: 'psv-fallback' };

/**
 * The attributes the canvas's WebGL2 context is created with. preserveDrawingBuffer keeps
 * the picture readable after the frame (the browser cases read it back; a settled canvas
 * whose buffer is not preserved reads black).
 */
export const CONTEXT_ATTRIBUTES = { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, premultipliedAlpha: false, powerPreference: 'high-performance' };

/** At most this many face planes (the icosidodecahedron and truncated icosahedron have 32). */
export const MAX_PLANES = 32;

/** Edge ids are lo * EDGE_ID_STRIDE + hi for face indices lo < hi (plus 1024 for a plane pair's second crease), so every id is below 2048. */
export const EDGE_ID_STRIDE = 32;

// ---------------------------------------------------------------------------------------
// The lists. Each is an array of { id, name }. The order is the order shown to a user and
// the order the auto show walks; an id is what the store and the address hold.

/** The families of SOLIDS, in the order the controls show them. */
export const FAMILIES = [
  { id: 'platonic', name: 'Platonic' },
  { id: 'archimedean', name: 'Archimedean' },
  { id: 'star', name: 'Kepler-Poinsot' },
];

export const SOLIDS = [
  { id: 'tetra', name: 'Tetrahedron', family: 'platonic' },
  { id: 'cube', name: 'Cube', family: 'platonic' },
  { id: 'octa', name: 'Octahedron', family: 'platonic' },
  { id: 'dodeca', name: 'Dodecahedron', family: 'platonic' },
  { id: 'icosa', name: 'Icosahedron', family: 'platonic' },
  { id: 'cubocta', name: 'Cuboctahedron', family: 'archimedean' },
  { id: 'icosid', name: 'Icosidodecahedron', family: 'archimedean' },
  { id: 'trunci', name: 'Truncated icosahedron', family: 'archimedean' },
  { id: 'rhombc', name: 'Rhombicuboctahedron', family: 'archimedean' },
  { id: 'ssd', name: 'Small stellated dodecahedron', family: 'star' },
  { id: 'gd', name: 'Great dodecahedron', family: 'star' },
  { id: 'gsd', name: 'Great stellated dodecahedron', family: 'star' },
  { id: 'gi', name: 'Great icosahedron', family: 'star' },
];

export const STYLES = [
  { id: 'strip', name: 'Diffused strips' },
  { id: 'dots', name: 'Discrete dots' },
];

/** `sound: true` marks the preset made for sound mode (it still runs without sound). */
export const PATTERNS = [
  { id: 'rainbow', name: 'Rainbow flow' },
  { id: 'cycle', name: 'Colour cycle' },
  { id: 'chase', name: 'Chase' },
  { id: 'pulse', name: 'Pulse' },
  { id: 'sparkle', name: 'Sparkle' },
  { id: 'duo', name: 'Duo' },
  { id: 'solid', name: 'Solid glow' },
  { id: 'aurora', name: 'Aurora' },
  { id: 'spectrum', name: 'Spectrum', sound: true },
];

export const PALETTES = [
  { id: 'neon', name: 'Neon' },
  { id: 'rainbow', name: 'Rainbow' },
  { id: 'ice', name: 'Ice' },
  { id: 'ember', name: 'Ember' },
  { id: 'synth', name: 'Synthwave' },
  { id: 'forest', name: 'Forest' },
  { id: 'gold', name: 'Gold' },
  { id: 'white', name: 'White' },
];

export const SCENES = [
  { id: 'studio', name: 'Dark studio' },
  { id: 'void', name: 'Black void' },
  { id: 'space', name: 'Outer space' },
];

// ---------------------------------------------------------------------------------------
// The settings schema. One entry per key:
//   kind     'list' (an id of `list`), 'number', 'int' (a whole number) or 'switch' (0 or 1)
//   default  the value of a fresh page
//   link     the one-letter key in the page address, or null when the address does not
//            hold it (R9's reading: sound mode is not restored by a link)
//   min,max  the range of a number or int; a value outside is clamped
//   wrap     true: the number wraps into [min, max) instead of being clamped (yaw)
//   list     the list a 'list' key names
//   name     the label a control shows

const PI = 3.141592653589793;

export const SCHEMA = {
  solid: { kind: 'list', list: SOLIDS, default: 'dodeca', link: 's', name: 'Solid' },
  style: { kind: 'list', list: STYLES, default: 'strip', link: 'l', name: 'LED style' },
  pattern: { kind: 'list', list: PATTERNS, default: 'rainbow', link: 'p', name: 'Preset' },
  palette: { kind: 'list', list: PALETTES, default: 'neon', link: 'c', name: 'Palette' },
  hue: { kind: 'number', default: 0, min: 0, max: 1, link: 'h', name: 'Hue shift' },
  speed: { kind: 'number', default: 1, min: 0, max: 2, link: 'v', name: 'Speed' },
  bright: { kind: 'number', default: 1, min: 0.2, max: 2, link: 'b', name: 'Brightness' },
  depth: { kind: 'number', default: 0.7, min: 0, max: 1, link: 'd', name: 'Reflection depth' },
  leds: { kind: 'int', default: 14, min: 4, max: 40, link: 'n', name: 'LEDs per edge' },
  scene: { kind: 'list', list: SCENES, default: 'studio', link: 'e', name: 'Setting' },
  yaw: { kind: 'number', default: 0.6, min: -PI, max: PI, wrap: true, link: 'y', name: 'Yaw' },
  pitch: { kind: 'number', default: 0.25, min: -1.4, max: 1.4, link: 'x', name: 'Pitch' },
  dist: { kind: 'number', default: 3.4, min: 1.6, max: 8, link: 'z', name: 'Distance' },
  inside: { kind: 'switch', default: 0, link: 'i', name: 'Inside' },
  turn: { kind: 'switch', default: 0, link: 'o', name: 'Auto-rotate' },
  spin: { kind: 'number', default: 0.25, min: -1, max: 1, link: 'r', name: 'Rotation speed' },
  show: { kind: 'switch', default: 0, link: 'a', name: 'Auto show' },
  period: { kind: 'number', default: 20, min: 5, max: 120, link: 't', name: 'Show period (s)' },
  ui: { kind: 'switch', default: 1, link: 'u', name: 'Controls shown' },
  sound: { kind: 'switch', default: 0, link: null, name: 'Sound mode' },
  sens: { kind: 'number', default: 0.5, min: 0, max: 1, link: null, name: 'Sound sensitivity' },
};

/** Every key of SCHEMA with its default. A fresh object each call. */
export function defaults() {
  const out = {};
  for (const key of Object.keys(SCHEMA)) out[key] = SCHEMA[key].default;
  return out;
}

/** The defaults, as a plain object. Do not mutate it; call defaults() for a copy. */
export const DEFAULTS = defaults();

/**
 * One value for one key, made valid: a list id that is not in the list, a number that is
 * not finite, or a switch that is not 0/1/true/false gives the default; numbers are clamped
 * (or wrapped, for `wrap`); an int is rounded. Returns undefined for a key not in SCHEMA.
 */
export function normalizeValue(key, value) {
  const s = SCHEMA[key];
  if (!s) return undefined;
  if (s.kind === 'list') {
    return typeof value === 'string' && s.list.some((item) => item.id === value) ? value : s.default;
  }
  if (s.kind === 'switch') {
    if (value === 1 || value === true || value === '1') return 1;
    if (value === 0 || value === false || value === '0') return 0;
    return s.default;
  }
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return s.default;
  if (s.wrap) {
    const span = s.max - s.min;
    let w = n - span * Math.floor((n - s.min) / span);
    if (!(w >= s.min && w < s.max)) w = s.min; // rounding at the seam
    return w;
  }
  const c = Math.min(s.max, Math.max(s.min, n));
  return s.kind === 'int' ? Math.round(c) : c;
}

/**
 * A patch made valid: only the keys of SCHEMA, each through normalizeValue. Never throws;
 * a non-object gives {}.
 */
export function normalize(patch) {
  const out = {};
  if (!patch || typeof patch !== 'object') return out;
  for (const key of Object.keys(patch)) {
    if (Object.prototype.hasOwnProperty.call(SCHEMA, key)) out[key] = normalizeValue(key, patch[key]);
  }
  return out;
}

// ---------------------------------------------------------------------------------------
// The GLSL chunk contract.
//
// A program is GLSL_HEADER + GLSL_COMMON (src/core/glsl.js) + the LED chunk's glsl + one
// scene's glsl + the renderer's own source, in that order. Every chunk declares the
// uniforms it needs itself and supplies their values by name; the host sets every active
// uniform through setUniforms (src/core/gl.js), so a chunk's author never edits the host.

/** The uniforms the host always sets, with their GLSL types. GLSL_HEADER declares them. */
export const STANDARD_UNIFORMS = [
  { name: 'uRes', type: 'vec2', about: 'the target size in pixels' },
  { name: 'uTime', type: 'float', about: 'seconds since the page opened' },
  { name: 'uCamPos', type: 'vec3', about: 'the eye, in world units' },
  { name: 'uCamBasis', type: 'mat3', about: 'columns right, up, back; the camera looks along -back' },
  { name: 'uFov', type: 'float', about: 'the field of view across the shorter side, radians' },
  { name: 'uPixel', type: 'float', about: 'radians a pixel: uFov / min(uRes.x, uRes.y)' },
  { name: 'uPlaneN', type: 'vec3[32]', about: 'the outward unit normals of the face planes; plane i is dot(p, uPlaneN[i]) = uPlaneH[i]' },
  { name: 'uPlaneH', type: 'float[32]', about: 'each face plane\'s distance from the centre' },
  { name: 'uLayer', type: 'int', about: 'a point is inside when it is outside at most this many planes (0: a convex solid; 1 to 6: a star)' },
  { name: 'uPlaneCount', type: 'int', about: 'how many of uPlaneN are used' },
  { name: 'uInradius', type: 'float', about: 'the smallest of uPlaneH: the nearest face plane' },
  { name: 'uEdgeLen', type: 'float', about: 'the mean length of the edges (the LED spacing is uEdgeLen over the LEDs an edge)' },
  { name: 'uBottom', type: 'float', about: 'the y of the solid\'s lowest point (where a stand meets it)' },
  { name: 'uLamp', type: 'vec3', about: 'the lamp\'s average colour times its brightness (linear)' },
  { name: 'uFade', type: 'float', about: '0 to 1; the whole picture is multiplied by it (the show\'s cuts)' },
];

export const GLSL_CONTRACT = `
World: the solid is centred at the origin, circumradius 1, y up, right-handed. Colours are
linear and unbounded; the renderer tone-maps and applies uFade.

Standard uniforms (declared in GLSL_HEADER, always set by the host):
  vec2 uRes; float uTime; vec3 uCamPos; mat3 uCamBasis (columns right, up, back);
  float uFov (across the shorter side); float uPixel (radians a pixel);
  vec3 uPlaneN[32]; float uPlaneH[32]; int uLayer; int uPlaneCount; float uInradius;
  float uEdgeLen; float uBottom;
  vec3 uLamp; float uFade.
GLSL_HEADER also declares: struct ScnHit { float t; vec3 n; vec3 color; float gloss; };
  t: distance along the ray; n: the unit surface normal; color: the lit colour of the
  surface (the scene lights it, uLamp included); gloss: 0 to 1, how much of a mirror
  reflection of the world (the lamp included) the host adds on top.

A scene chunk defines:
  vec3 scn_background(vec3 ro, vec3 rd)  what a primary ray sees when it hits nothing
  vec3 scn_env(vec3 rd)                  cheap light from a direction: called at every
                                         bounce inside the lamp and for the glass's outer
                                         reflection
  bool scn_hit(vec3 ro, vec3 rd, out ScnHit h)  the nearest surface of the setting (floor,
                                         stand) along the ray, if any; false for none.
                                         Must never report a hit inside the solid
Its own names start scn_ and its uniforms uScn.

The LED chunk defines:
  vec3 led_color(vec3 pos, float edge, float u)  the light of the LED at world point pos,
      on the edge with id edge (lo * 20 + hi for its two face indices lo < hi on a solid of
      20 planes or fewer, as in Platonic Solids Viewer, lo * 32 + hi above, plus 1024 for
      the second crease on one plane pair: a whole number below 2048, stable for a solid), at u from 0 to 1 along it (u runs along
      normalize(cross(uPlaneN[lo], uPlaneN[hi]))). In dots style the host passes the dot
      centre's pos and u. Linear colour of about 0 to 1, more for a flash; the host
      multiplies by the brightness setting.
Its own names start led_ and its uniforms uLed.

The host's own names start rnd_ and its uniforms uRnd. Shared helpers (GLSL_COMMON) start
psv_. No chunk declares an output, #version, precision or a standard uniform.
`;

// ---------------------------------------------------------------------------------------
// Interfaces, as JSDoc. The shapes are the contract.

/**
 * @typedef {{ solid: string, style: string, pattern: string, palette: string, hue: number,
 *   speed: number, bright: number, depth: number, leds: number, scene: string, yaw: number,
 *   pitch: number, dist: number, inside: 0|1, turn: 0|1, spin: number, show: 0|1, period: number,
 *   ui: 0|1, sound: 0|1, sens: number }} Settings
 *   The keys of SCHEMA. Held by the store (src/core/store.js), changed only by store.set.
 */

/**
 * @typedef {{ pos: number[], right: number[], up: number[], back: number[], fov: number,
 *   inside: boolean, moving: boolean }} View
 *   pos: the eye. right, up, back: the camera basis (looks along -back). fov: radians
 *   across the shorter side. inside: the eye is inside the solid (for the controls and the
 *   checks; the renderer decides from the planes). moving: anything is in motion (easing,
 *   momentum). Auto-rotation does not count (T00-D9): with spin on by default nothing
 *   would ever settle.
 */

/**
 * @typedef {{ on: boolean, level: number, bass: number, mid: number, treble: number,
 *   beat: number, bands: Float32Array }} AudioFrame
 *   Each number 0..1; bands has 16 entries, low to high. on is false when sound is off.
 */

/** The audio frame for no sound. Do not mutate it. */
export const SILENCE = { on: false, level: 0, bass: 0, mid: 0, treble: 0, beat: 0, bands: new Float32Array(16) };

/**
 * @typedef {{ time: number, dt: number, width: number, height: number, dpr: number,
 *   fade: number, audio: AudioFrame }} Frame
 *   time: seconds since the page opened; dt: seconds since the last frame (the entry point
 *   caps it); width, height: the canvas's size in CSS pixels; dpr: devicePixelRatio;
 *   fade: 0..1 from the show; audio: this frame's sound.
 */

/**
 * @typedef {{ id: string, glsl: string,
 *   uniforms: (settings: Settings, frame: Frame) => Record<string, number|number[]> }} Scene
 *   id: an id of SCENES. glsl: the chunk (see GLSL_CONTRACT). uniforms: a value for every
 *   uScn uniform the chunk declares. src/scenes/index.js exports `scenes`, one for each id
 *   of SCENES.
 */

/**
 * @typedef {{ glsl: string,
 *   uniforms: (settings: Settings, frame: Frame) => Record<string, number|number[]>,
 *   lamp: (settings: Settings, frame: Frame) => number[] }} LedChunk
 *   glsl defines led_color; uniforms gives a value for every uLed uniform; lamp gives the
 *   lamp's average colour now (linear RGB, before brightness). src/leds/index.js exports
 *   `leds`.
 */

/**
 * @typedef {{ renderer: string, width: number, height: number, scale: number,
 *   bounces: number, floatTargets: boolean, ms: number }} RendererInfo
 *   renderer: the WebGL renderer string; width, height: the target in pixels; scale: the
 *   resolution scale in use (1 = device pixels up to a ratio of 2); bounces: the bounce
 *   limit in use; floatTargets: half-float targets in use; ms: a recent frame time.
 */

/**
 * @typedef {{ ok: boolean, draw: (settings: Settings, view: View, frame: Frame) => void,
 *   still: (settings: Settings, view: View, frame: Frame) => Promise<Blob>,
 *   info: () => RendererInfo, dispose: () => void }} Renderer
 *   createRenderer(canvas, { scenes, leds }) from src/render/index.js. ok is false when
 *   there is no WebGL2; then draw does nothing and still rejects.
 */

/**
 * @typedef {'off'|'asking'|'on'|'denied'|'unavailable'|'error'} AudioState
 * @typedef {{ state: () => AudioState, start: () => Promise<AudioState>, stop: () => void,
 *   frame: (dt: number, sens: number) => AudioFrame }} Audio
 *   createAudio(options?) from src/audio/index.js. frame returns SILENCE-like (on false)
 *   unless the state is 'on'.
 */

/**
 * @typedef {{ step: (dt: number, settings: Settings, viewport: { width: number, height: number }) => View,
 *   snap: (settings: Settings) => void, fold?: (settings: Settings) => (number|null) }} Camera
 *   createCamera() from src/camera/index.js. step eases toward the settings and returns the
 *   view for this frame; snap jumps to them (first frame, an address opened). fold
 *   (optional, review round 1, D-16): the yaw that holds the auto-rotation's angle, for the
 *   caller to write to the store, or null when there is none; the picture does not move.
 */

/**
 * attachInput(element, store, options?) -> detach, from src/input/index.js. Gestures write
 * yaw, pitch, dist and inside with store.set(patch, 'input'); options.onDouble() on a
 * double tap or double click; options.onActivity() on any pointer or key use of the
 * picture.
 * @typedef {{ onDouble?: () => void, onActivity?: () => void }} InputOptions
 */

/**
 * @typedef {{ fullscreen: () => void, still: () => void, copyLink: () => void,
 *   sound: (on: boolean) => void }} UIActions
 * @typedef {{ notice: (text: string) => void, setMic: (state: AudioState) => void,
 *   setFullscreen: (on: boolean) => void, dispose: () => void }} UI
 *   createUI(root, store, actions) from src/ui/index.js. The UI owns the keyboard shortcuts
 *   for actions and switches; the input module owns the keys that move the view.
 */

/**
 * @typedef {{ step: (dt: number) => number, poke: () => void }} Show
 *   createShow(store) from src/show/index.js. step returns the fade (0..1); the show
 *   writes with source 'show'; a change from 'ui' or 'input', or poke(), pauses it.
 */

/**
 * @typedef {{ get: () => Settings, set: (patch: object, source?: string) => string[],
 *   subscribe: (fn: (settings: Settings, changed: string[], source: string) => void) => () => void }} Store
 *   createStore(initial?) from src/core/store.js.
 */

/**
 * The test hook, set by the entry point (and by dev/fixtures/demo.js) as window.__psv.
 * Reads only.
 * @typedef {{ ready: boolean, frames: number, webgl2: boolean, settings: () => Settings,
 *   view: () => View, audio: () => { state: AudioState, level: number },
 *   info: () => RendererInfo }} TestHook
 *   ready: true once setup is done and the first frame has run (with or without WebGL2).
 *   frames: frames the loop has run; it keeps counting without WebGL2. webgl2: the
 *   renderer's ok. settings, view, audio, info: copies of the current values.
 */
