// audio: the fixture microphone. Owner: T00 (plans/T00-foundation.md, M3). Not the product
// (T03 writes src/audio): an Audio as the contract types it that never touches a device.
// start() resolves 'on' at once (or the state given in options.result, to try the UI's
// states); frame(dt, sens) plays a slow synthetic signal: the level rises and falls about
// once every two seconds, the bass leads, the bands follow, and a beat pulse comes on each
// rise. Off, it returns a copy of SILENCE.
//
// USAGE:  import { createAudio } from '../fixtures/audio.js';
//         const audio = createAudio({ result: 'on' | 'denied' | 'unavailable' | 'error' });

import { SILENCE } from '../../src/contracts.js';

export function createAudio({ result = 'on' } = {}) {
  let state = 'off';
  let t = 0;
  return {
    state: () => state,
    start() {
      state = 'asking';
      return Promise.resolve().then(() => {
        state = result;
        return state;
      });
    },
    stop() {
      state = 'off';
    },
    frame(dt, sens = 0.5) {
      if (state !== 'on') return { ...SILENCE, bands: new Float32Array(16) };
      t += dt || 0;
      const g = 0.5 + sens;
      const wave = 0.5 + 0.5 * Math.sin(t * Math.PI);
      const bands = new Float32Array(16);
      for (let i = 0; i < 16; i++) bands[i] = Math.min(1, g * (0.5 + 0.5 * Math.sin(t * Math.PI - i * 0.35)) * (1 - i / 24));
      const bass = Math.min(1, g * (0.5 + 0.5 * Math.sin(t * Math.PI + 0.4)));
      const beat = Math.max(0, Math.sin(t * Math.PI + 0.4)) ** 8;
      return { on: true, level: Math.min(1, g * wave), bass, mid: bands[6], treble: bands[13], beat, bands };
    },
  };
}
