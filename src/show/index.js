// show: the auto show. Owner: T05 (plans/T05-ui-show.md, M3). architecture.md R7 and its
// reading, D-09.
//
// PURPOSE: While the setting `show` is 1, the lamp changes by itself every `period` seconds:
//          the picture dips to dark (the fade, which the entry point puts into Frame.fade),
//          the look and the viewpoint change at the darkest point, and the picture comes
//          back. Each change walks the solids, the presets and the palettes so that none
//          repeats until all have been seen (the sound preset only while sound mode is on),
//          sets a hue shift, sometimes switches the LED style, sometimes goes inside for one
//          period (and the next change comes out), and moves the viewpoint (yaw, pitch,
//          distance). It never writes scene, bright, sound, sens, ui, period, show, speed,
//          depth, leds or spin: the setting is the user's (R7's reading).
//          Use pauses it at once, with the fade back to full and the cut abandoned: a store
//          change from 'ui' or 'input' that touches any key but show, period and ui, or a
//          call to poke(). It resumes after SHOW_IDLE seconds with no use, with a whole
//          period before the next change (never in the middle of a cut).
//          Its order comes from a seeded generator (options.seed), so a test can follow it.
// USAGE:   import { createShow } from '../show/index.js';
//          const show = createShow(store, { seed?, idle?, fade? });
//          each frame: const fade = show.step(dt);   // 0..1, 1 when the show is off
//          on any use of the picture or the controls: show.poke();
//          show.dispose() unsubscribes it from the store (not in the contract; optional).
// The clock is step(dt): no timer, no DOM.

import { PALETTES, PATTERNS, SOLIDS, STYLES } from '../contracts.js';

/** Seconds with no use before a paused show resumes. */
export const SHOW_IDLE = 10;
/** Seconds the picture takes to dip to dark before a change, and again to come back. */
export const SHOW_FADE = 1.1;
/** A change from these sources is use... */
const USE_SOURCES = ['ui', 'input'];
/** ...unless it touches only these keys (switching the show, its period, hiding the controls). */
const NOT_USE = ['show', 'period', 'ui'];
/** The chance at each change of switching the LED style, and of going inside. */
const STYLE_CHANCE = 0.3;
const INSIDE_CHANCE = 0.2;

/** mulberry32: a small seeded generator, numbers in [0, 1). */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A bag of ids drawn without repeat until every id has been drawn. next(avoid, allow)
 * gives the first id left in the shuffled order that allow() accepts and is not avoid
 * (when another is left), and refills the bag when none is left.
 */
export function createBag(ids, random) {
  let left = [];
  const refill = () => {
    left = ids.slice();
    for (let i = left.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [left[i], left[j]] = [left[j], left[i]];
    }
  };
  return {
    next(avoid, allow = () => true) {
      let ok = left.filter(allow);
      if (!ok.length) {
        refill();
        ok = left.filter(allow);
      }
      if (!ok.length) return avoid;
      const pick = ok.find((id) => id !== avoid) ?? ok[0];
      left.splice(left.indexOf(pick), 1);
      return pick;
    },
  };
}

const smooth = (x) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

export function createShow(store, { seed = Date.now(), idle = SHOW_IDLE, fade: fadeTime = SHOW_FADE } = {}) {
  const random = seeded(seed);
  const bags = {
    solid: createBag(SOLIDS.map((x) => x.id), random),
    pattern: createBag(PATTERNS.map((x) => x.id), random),
    palette: createBag(PALETTES.map((x) => x.id), random),
  };
  const soundPreset = new Set(PATTERNS.filter((x) => x.sound).map((x) => x.id));

  let running = store.get().show === 1;
  let paused = false;
  let idleFor = 0;
  let since = 0; // seconds since the show started, resumed or last changed the look
  let rising = false; // the picture is coming back from a change
  let wentInside = false; // the last change went inside: the next comes out

  const restart = () => {
    since = 0;
    rising = false;
  };

  function use() {
    if (!running) return;
    paused = true;
    idleFor = 0;
    restart();
  }

  function change() {
    const s = store.get();
    const patch = {
      solid: bags.solid.next(s.solid),
      pattern: bags.pattern.next(s.pattern, (id) => s.sound === 1 || !soundPreset.has(id)),
      palette: bags.palette.next(s.palette),
      hue: random() < 0.6 ? 0 : Math.round(random() * 100) / 100,
    };
    if (random() < STYLE_CHANCE) patch.style = STYLES.find((x) => x.id !== s.style).id;
    if (wentInside) {
      patch.inside = 0;
      wentInside = false;
    } else if (random() < INSIDE_CHANCE) {
      patch.inside = 1;
      wentInside = true;
    } else patch.inside = 0;
    patch.yaw = (random() * 2 - 1) * Math.PI;
    patch.pitch = patch.inside ? -0.3 + random() * 0.8 : 0.05 + random() * 0.5;
    patch.dist = 2.8 + random() * 1.6;
    store.set(patch, 'show');
  }

  const off = store.subscribe((settings, changed, source) => {
    if (changed.includes('show')) {
      running = settings.show === 1;
      paused = false;
      wentInside = false;
      restart();
    }
    if (changed.includes('period') && running && !paused) {
      // A shorter period than the time already waited: start the dip from full, not from a jump.
      const dipAt = Math.max(0, settings.period - fadeTime);
      if (since > dipAt && !rising) since = dipAt;
    }
    if (USE_SOURCES.includes(source) && changed.some((k) => !NOT_USE.includes(k))) use();
  });

  return {
    step(dt) {
      const d = Number.isFinite(dt) && dt > 0 ? dt : 0;
      if (!running) return 1;
      if (paused) {
        idleFor += d;
        if (idleFor >= idle) {
          paused = false;
          restart();
        }
        return 1;
      }
      const period = store.get().period;
      since += d;
      if (since >= period) {
        change();
        since = Math.min(since - period, fadeTime); // keep the overshoot, so changes do not drift
        rising = true;
      }
      if (rising && since < fadeTime) return smooth(since / fadeTime);
      rising = false;
      if (since > period - fadeTime) return smooth((period - since) / fadeTime);
      return 1;
    },
    poke: use,
    dispose: off,
  };
}
