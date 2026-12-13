// demo: the renderer's dev entry. Owner: T01 (plans/T01-renderer.md). A copy of
// dev/fixtures/demo.js with src/render in the fixture host's place; the scene, LED chunk,
// camera, audio and control strip are still the fixtures.
//
// Extra, for T01's scratch checks (the query string, not the hash):
//   ?f8=1      force the 8-bit targets
//   ?scale=x   a fixed resolution scale (the stepper off)
//   ?dbg=n     the trace's debug bits (src/render/trace.js uRndDebug)
//   ?void=1    a black-void stand-in scene (dev/render/void.js) in place of the fixture's
//   ?fade=x    a fixed show fade
//   ?ui=0      the fixture strip hidden
//   window.__psvDev = { store, renderer, viewOverride }   so a script can set settings, lose
//     the context, or turn the view (viewOverride: null or a function view -> view, applied
//     after the camera each frame)
// Build: node scripts/build.mjs --entry dev/render/demo.js --out .tmp/T01/
// Look:  node scripts/shot.mjs --file .tmp/T01/demo.html --out <png> --hash "s=cube&r=0&v=0"

import { HOOK, IDS, SILENCE } from '../../src/contracts.js';
import { decode, encode } from '../../src/core/link.js';
import { createStore } from '../../src/core/store.js';
import { createRenderer } from '../../src/render/index.js';
import { createAudio } from '../fixtures/audio.js';
import { createCamera } from '../fixtures/camera.js';
import { leds } from '../fixtures/leds.js';
import { scenes } from '../fixtures/scene.js';
import { createUI } from '../fixtures/strip.js';
import { voidScene } from './void.js';

const canvas = document.getElementById(IDS.canvas);
const root = document.getElementById(IDS.ui);
const fallback = document.getElementById(IDS.fallback);
const query = new URLSearchParams(location.search);

const store = createStore(decode(location.hash));
const renderer = createRenderer(canvas, {
  scenes: query.get('void') === '1' ? [voidScene] : scenes,
  leds,
  floatTargets: query.get('f8') !== '1',
  scale: query.has('scale') ? Number(query.get('scale')) : null,
  debug: Number(query.get('dbg') || 0),
});
const camera = createCamera();
const audio = createAudio();
camera.snap(store.get());
window.__psvDev = { store, renderer, viewOverride: null };

const actions = {
  fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch(() => ui.notice('Full screen was refused'));
  },
  still() {
    renderer.still(store.get(), lastView, lastFrame).then((blob) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `psv-${store.get().solid}-${Date.now()}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      ui.notice('Saved a still');
    }, (e) => ui.notice(`No still: ${e.message}`));
  },
  copyLink() {
    const text = location.href;
    (navigator.clipboard?.writeText(text) ?? Promise.reject(new Error('no clipboard'))).then(() => ui.notice('Link copied'), () => ui.notice(text));
  },
  sound(on) {
    if (!on) {
      audio.stop();
      store.set({ sound: 0 }, 'ui');
      ui.setMic(audio.state());
      return;
    }
    store.set({ sound: 1 }, 'ui');
    ui.setMic('asking');
    audio.start().then((state) => {
      ui.setMic(state);
      if (state !== 'on') store.set({ sound: 0 }, 'main');
    });
  },
};

const ui = createUI(root, store, actions);
document.addEventListener('fullscreenchange', () => ui.setFullscreen(Boolean(document.fullscreenElement)));
if (!renderer.ok) {
  fallback.hidden = false;
  root.hidden = true;
}
if (query.get('ui') === '0') root.hidden = true;

let dragging = null;
canvas.addEventListener('pointerdown', (e) => { dragging = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture?.(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const s = store.get();
  store.set({ yaw: s.yaw - (e.clientX - dragging.x) * 0.008, pitch: s.pitch + (e.clientY - dragging.y) * 0.008 }, 'input');
  dragging = { x: e.clientX, y: e.clientY };
});
const endDrag = () => { dragging = null; };
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  store.set({ dist: store.get().dist * Math.exp(Math.sign(e.deltaY) * 0.1) }, 'input');
}, { passive: false });
canvas.addEventListener('dblclick', () => store.set({ ui: 1 }, 'main'));

let linkTimer = null;
store.subscribe((settings, changed, source) => {
  if (source === 'link') return;
  clearTimeout(linkTimer);
  linkTimer = setTimeout(() => {
    const text = encode(store.get());
    history.replaceState(null, '', text ? `#${text}` : location.pathname + location.search);
  }, 250);
});
window.addEventListener('hashchange', () => {
  store.set(decode(location.hash), 'link');
  camera.snap(store.get());
});

let lastView = camera.step(0, store.get(), { width: canvas.clientWidth, height: canvas.clientHeight });
let lastFrame = { time: 0, dt: 0, width: canvas.clientWidth, height: canvas.clientHeight, dpr: window.devicePixelRatio || 1, fade: 1, audio: SILENCE };
let lastAudio = SILENCE;
const hook = {
  ready: false,
  frames: 0,
  webgl2: renderer.ok,
  settings: () => store.get(),
  view: () => ({ ...lastView, pos: [...lastView.pos], right: [...lastView.right], up: [...lastView.up], back: [...lastView.back] }),
  audio: () => ({ state: audio.state(), level: lastAudio.level }),
  info: () => renderer.info(),
};
window[HOOK] = hook;

const start = performance.now();
let prev = start;
function tick(now) {
  const dt = Math.min(0.1, Math.max(0, (now - prev) / 1000));
  prev = now;
  const settings = store.get();
  lastAudio = settings.sound ? audio.frame(dt, settings.sens) : SILENCE;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const fade = query.has('fade') ? Number(query.get('fade')) : 1;
  lastFrame = { time: (now - start) / 1000, dt, width, height, dpr: window.devicePixelRatio || 1, fade, audio: lastAudio };
  lastView = camera.step(dt, settings, { width, height });
  if (window.__psvDev.viewOverride) lastView = window.__psvDev.viewOverride(lastView);
  renderer.draw(settings, lastView, lastFrame);
  hook.frames++;
  hook.ready = true;
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
