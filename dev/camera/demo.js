// demo (T04): the fixture host with the real camera (src/camera) and picture input
// (src/input) in place of the fixture camera and the fixture's bare drag. Owner: T04
// (plans/T04-camera-input.md). Copied from dev/fixtures/demo.js; every other piece is
// still a fixture.
//
// Extra, for T04's scratch scripts (not the product):
//   ?slow=<n>   time for the camera and the picture runs n times slower (stills along the
//               passage); default 1
//   window.__t04 = { store, activity, doubles, paused, advance }   the store, so a script
//               can set a setting as the controls would (source 'ui'); counts of the
//               input's onActivity and onDouble calls; with paused true the clock stands
//               still and moves only by what is put in advance (seconds, up to 0.1 a
//               frame): stills at exact camera times
// Build: node scripts/build.mjs --entry dev/camera/demo.js --out .tmp/T04/
// Look:  node scripts/shot.mjs --file .tmp/T04/demo.html --out .tmp/T04/x.png --hash "s=cube&r=0"

import { HOOK, IDS, SILENCE } from '../../src/contracts.js';
import { decode, encode } from '../../src/core/link.js';
import { createStore } from '../../src/core/store.js';
import { createCamera } from '../../src/camera/index.js';
import { attachInput } from '../../src/input/index.js';
import { createAudio } from '../fixtures/audio.js';
import { createRenderer } from '../fixtures/host.js';
import { leds } from '../fixtures/leds.js';
import { scenes } from '../fixtures/scene.js';
import { createUI } from '../fixtures/strip.js';

const canvas = document.getElementById(IDS.canvas);
const root = document.getElementById(IDS.ui);
const fallback = document.getElementById(IDS.fallback);
const slow = Math.max(1, Number(new URLSearchParams(location.search).get('slow')) || 1);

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
  still() { ui.notice('No still in the T04 demo'); },
  copyLink() { ui.notice(location.href); },
  sound(on) {
    if (!on) { audio.stop(); store.set({ sound: 0 }, 'ui'); ui.setMic(audio.state()); return; }
    store.set({ sound: 1 }, 'ui');
    ui.setMic('asking');
    audio.start().then((state) => { ui.setMic(state); if (state !== 'on') store.set({ sound: 0 }, 'main'); });
  },
};

const ui = createUI(root, store, actions);
if (!renderer.ok) {
  fallback.hidden = false;
  root.hidden = true;
}

const t04 = { store, activity: 0, doubles: 0, paused: false, advance: 0 };
window.__t04 = t04;
attachInput(canvas, store, {
  onActivity: () => { t04.activity++; },
  onDouble: () => { t04.doubles++; store.set({ ui: 1 }, 'main'); },
});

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
  settings: () => store.get(),
  view: () => ({ ...lastView, pos: [...lastView.pos], right: [...lastView.right], up: [...lastView.up], back: [...lastView.back] }),
  audio: () => ({ state: audio.state(), level: lastAudio.level }),
  info: () => renderer.info(),
};
window[HOOK] = hook;

const start = performance.now();
let prev = start;
let time = 0;
function tick(now) {
  let dt = Math.min(0.1, Math.max(0, (now - prev) / 1000)) / slow;
  if (t04.paused) {
    dt = Math.min(0.1, t04.advance);
    t04.advance -= dt;
  }
  prev = now;
  time += dt;
  const settings = store.get();
  lastAudio = settings.sound ? audio.frame(dt, settings.sens) : SILENCE;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const frame = { time, dt, width, height, dpr: window.devicePixelRatio || 1, fade: 1, audio: lastAudio };
  lastView = camera.step(dt, settings, { width, height });
  renderer.draw(settings, lastView, frame);
  hook.frames++;
  hook.ready = true;
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
