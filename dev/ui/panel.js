// panel: T05's dev entry: the real controls (src/ui) and auto show (src/show) over T00's
// fixture host, camera and audio. Owner: T05 (plans/T05-ui-show.md). Copied from
// dev/fixtures/demo.js with the strip swapped for src/ui and the show added.
//
// Differences from demo.js:
//   - the actions are stubs that show a notice (full screen, the still and the clipboard
//     are the entry point's, T06); full screen only flips the UI's own display;
//   - sound uses the fixture audio; the query ?mic=denied|unavailable|error|on picks the
//     state start() resolves to;
//   - the show: frame.fade = show.step(dt); a pointer down on the picture or on the
//     controls calls show.poke() (store changes from 'ui' and 'input' pause it by themselves);
//   - window.__psvDev = { store, ui, show } for scratch scripts (dev only, not the product).
// Build: node scripts/build.mjs --entry dev/ui/panel.js --out .tmp/T05/
// Look:  node scripts/shot.mjs --file .tmp/T05/panel.html --out .tmp/T05/x.png --hash "r=0&v=0"

import { HOOK, IDS, SILENCE } from '../../src/contracts.js';
import { decode, encode } from '../../src/core/link.js';
import { createStore } from '../../src/core/store.js';
import { createAudio } from '../fixtures/audio.js';
import { createCamera } from '../fixtures/camera.js';
import { createRenderer } from '../fixtures/host.js';
import { leds } from '../fixtures/leds.js';
import { scenes } from '../fixtures/scene.js';
import { createUI } from '../../src/ui/index.js';
import { createShow } from '../../src/show/index.js';

const canvas = document.getElementById(IDS.canvas);
const root = document.getElementById(IDS.ui);
const fallback = document.getElementById(IDS.fallback);
const params = new URLSearchParams(location.search);

const store = createStore(decode(location.hash));
const renderer = createRenderer(canvas, { scenes, leds });
const camera = createCamera();
const audio = createAudio({ result: params.get('mic') || 'on' });
const show = createShow(store, { seed: Number(params.get('seed')) || 1 });
camera.snap(store.get());

let fakeFull = false;
const actions = {
  fullscreen() {
    fakeFull = !fakeFull;
    ui.setFullscreen(fakeFull);
    ui.notice(`Full screen ${fakeFull ? 'on' : 'off'} (a stub on this dev page)`);
  },
  still() {
    ui.notice('Saved a still (a stub on this dev page)');
  },
  copyLink() {
    ui.notice('Link copied (a stub on this dev page)');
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
window.__psvDev = { store, ui, show };
if (!renderer.ok) {
  fallback.hidden = false;
  root.hidden = true;
}

// A bare picture input (T04 writes the real one).
let dragging = null;
canvas.addEventListener('pointerdown', (e) => { show.poke(); dragging = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture?.(e.pointerId); });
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
root.addEventListener('pointerdown', () => show.poke());

// The address.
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

// The frame loop and the hook.
let lastView = camera.step(0, store.get(), { width: canvas.clientWidth, height: canvas.clientHeight });
let lastAudio = SILENCE;
const hook = {
  ready: false,
  frames: 0,
  webgl2: renderer.ok,
  fade: 1,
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
  const fade = show.step(dt);
  hook.fade = fade;
  const settings = store.get();
  lastAudio = settings.sound ? audio.frame(dt, settings.sens) : SILENCE;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const frame = { time: (now - start) / 1000, dt, width, height, dpr: window.devicePixelRatio || 1, fade, audio: lastAudio };
  lastView = camera.step(dt, settings, { width, height });
  renderer.draw(settings, lastView, frame);
  hook.frames++;
  hook.ready = true;
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
