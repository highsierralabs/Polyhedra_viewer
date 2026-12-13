// scenes dev entry: T00's fixture demo (dev/fixtures/demo.js) with the real settings of
// src/scenes in place of the fixture scene. Owner: T02 (plans/T02-scenes.md). Everything
// else is T00's fixtures. Build: node scripts/build.mjs --entry dev/scenes/scenes.js --out .tmp/T02/
// The rest of this header is the demo's own.
// Every later task copies its own dev entry from this file, replacing the one fixture that
// stands for its module with the real thing; T06's src/main.js has the same shape with
// every fixture replaced.
//
// What it wires (architecture.md §3 "One frame"):
//   - the store, started from the address fragment (src/core/link.js decode);
//   - the fixture host (createRenderer), scene, LED chunk, camera, audio and control strip;
//   - a bare picture input: drag turns (yaw, pitch), the wheel changes dist, a double
//     click shows hidden controls (T04 writes the real one);
//   - the address: rewritten (history.replaceState, never pushed) 250 ms after the last
//     change; a hash typed in (hashchange) goes to the store with source 'link' and the
//     camera snaps;
//   - sound: actions.sound(on) starts or stops the fixture audio; a state other than 'on'
//     sets sound back to 0;
//   - the frame loop: dt capped at 0.1 s; frame = { time, dt, width, height (CSS px), dpr,
//     fade: 1, audio }; camera.step, renderer.draw;
//   - without WebGL2: #psv-fallback is shown, the controls are not, and the loop still
//     runs (the hook's frames keep counting, ready becomes true);
//   - the test hook window.__psv (src/contracts.js TestHook).
// Build (the demo's): node scripts/build.mjs --entry dev/scenes/scenes.js --out .tmp/T02/
// Look:  node scripts/shot.mjs --file .tmp/T02/scenes.html --out <png> --hash "s=cube&r=0"

import { HOOK, IDS, SILENCE } from '../../src/contracts.js';
import { decode, encode } from '../../src/core/link.js';
import { createStore } from '../../src/core/store.js';
import { createAudio } from '../fixtures/audio.js';
import { createCamera } from '../fixtures/camera.js';
import { createRenderer } from '../fixtures/host.js';
import { leds } from '../fixtures/leds.js';
import { scenes } from '../../src/scenes/index.js';
import { createUI } from '../fixtures/strip.js';

const canvas = document.getElementById(IDS.canvas);
const root = document.getElementById(IDS.ui);
const fallback = document.getElementById(IDS.fallback);

const store = createStore(decode(location.hash));
const renderer = createRenderer(canvas, { scenes, leds });
const camera = createCamera();
const audio = createAudio();
camera.snap(store.get());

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

// A bare picture input (T04 writes the real one).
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
  lastFrame = { time: (now - start) / 1000, dt, width, height, dpr: window.devicePixelRatio || 1, fade: 1, audio: lastAudio };
  lastView = camera.step(dt, settings, { width, height });
  renderer.draw(settings, lastView, lastFrame);
  hook.frames++;
  hook.ready = true;
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
