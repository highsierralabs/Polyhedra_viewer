// store: the one settings object, changed one way. Owner: T00 (plans/T00-foundation.md,
// M1). architecture.md §3 idea 2.
//
// USAGE:  import { createStore } from './store.js';
//   const store = createStore(initial?)   initial: any patch; normalised over the defaults
//   store.get()                 a copy of the settings (every key of SCHEMA)
//   store.set(patch, source?)   normalises the patch through the schema, applies it, and
//                               returns the keys whose value changed (an empty array when
//                               none did). Subscribers are called once, after the change,
//                               only when something changed. source defaults to 'main'.
//   store.subscribe(fn)         fn(settings, changed, source); returns unsubscribe. A
//                               subscriber may call set; that change is delivered after the
//                               current round of calls, never nested.

import { defaults, normalize } from '../contracts.js';

export function createStore(initial = {}) {
  const state = { ...defaults(), ...normalize(initial) };
  const subscribers = new Set();
  const queue = [];
  let delivering = false;

  function deliver() {
    if (delivering) return;
    delivering = true;
    try {
      while (queue.length) {
        const { snapshot, changed, source } = queue.shift();
        for (const fn of [...subscribers]) fn({ ...snapshot }, changed, source);
      }
    } finally {
      delivering = false;
    }
  }

  return {
    get: () => ({ ...state }),
    set(patch, source = 'main') {
      const clean = normalize(patch);
      const changed = [];
      for (const key of Object.keys(clean)) {
        if (state[key] !== clean[key]) {
          state[key] = clean[key];
          changed.push(key);
        }
      }
      if (changed.length) {
        queue.push({ snapshot: { ...state }, changed, source });
        deliver();
      }
      return changed;
    },
    subscribe(fn) {
      subscribers.add(fn);
      return () => subscribers.delete(fn);
    },
  };
}
