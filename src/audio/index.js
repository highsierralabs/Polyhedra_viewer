// audio: the microphone, as the contract's Audio. Owner: T03 (plans/T03-leds-sound.md, M3).
// architecture.md R3: the stream goes to an AnalyserNode and nowhere else. Nothing is
// played (the analyser is not connected to the output), recorded, stored or sent.
//
// USAGE:  import { createAudio } from './audio/index.js';
//   const audio = createAudio(options?)
//     options.getStream     () => Promise<MediaStream>, in place of navigator.mediaDevices
//                           .getUserMedia (unit tests, dev pages). Given, the secure-context
//                           and mediaDevices checks are skipped
//     options.AudioContext  a constructor in place of the browser's AudioContext
//     options.fftSize       the analyser's size; default 2048
//   audio.state()   'off' | 'asking' | 'on' | 'denied' | 'unavailable' | 'error'
//   audio.start()   -> Promise<state>. Asks for the microphone with echo cancellation, noise
//                   suppression and automatic gain off, builds the analyser, resolves:
//                     'on'           the analyser is reading the microphone
//                     'denied'       the user or the browser refused (NotAllowedError,
//                                    SecurityError)
//                     'unavailable'  no navigator.mediaDevices, not a secure context, no
//                                    AudioContext, or no microphone (NotFoundError,
//                                    OverconstrainedError)
//                     'error'        anything else (the device is busy, the context failed,
//                                    or its resume() failed or left it not running)
//                     'off'          this request was superseded (a stop(), then another
//                                    start) before it settled: whatever it obtained is
//                                    released, and its caller acts on nothing. Only a
//                                    superseded request resolves 'off'.
//                   Called while 'asking' it returns the same promise; while 'on', 'on'.
//                   Call it from a user gesture: the browser may hold an AudioContext made
//                   without one suspended.
//   audio.stop()    stops every track, closes the context, state 'off'. A start still
//                   asking is abandoned: a stream already obtained (the context resuming)
//                   is released at once, one still to come as soon as it arrives.
//   audio.frame(dt, sens) -> AudioFrame. Unless 'on', a copy of SILENCE. Otherwise:
//     bands   16 bands, log-spaced from 40 Hz to 12 kHz, each the mean of the analyser's
//             byte spectrum over its bins (0..1, already in decibels)
//     level   the mean of the 16 raw bands; bass, mid, treble the means of bands 0-3, 4-9
//             and 10-15
//     Each then passes an adaptive gain: a floor that falls in about 0.3 s and rises in
//     about 6 s, and a peak that jumps up and falls in about 5 s; the value is its place
//     between them, over a span of at least 0.2 - 0.17 sens (so a quiet room's noise is not
//     blown up to full scale), times 0.4 + 1.2 sens, clamped to 0..1. Then an envelope:
//     attack 15 ms, decay 250 ms (bands 180 ms).
//     beat    1 on a sudden rise of the bass (a fast average over a slow one by 0.2, at
//             least 0.35 s after the last), falling with a 120 ms time constant. At most
//             about three a second.
// The adaptive gain and the envelopes are createEnvelopes(), exported for the unit tests.

import { SILENCE } from '../contracts.js';

const clamp01 = (x) => (x > 1 ? 1 : x > 0 ? x : 0);
const ease = (dt, tau) => 1 - Math.exp(-dt / tau);

/** One adaptive gain followed by an attack/decay envelope. */
function channel(decay) {
  let floor = null;
  let peak = 0;
  let env = 0;
  return (x, dt, sens) => {
    if (floor === null) { floor = x; peak = x; }
    floor += (x - floor) * ease(dt, x < floor ? 0.3 : 6);
    peak = x > peak ? x : peak + (x - peak) * ease(dt, 5);
    const span = Math.max(peak - floor, 0.2 - 0.17 * sens);
    const y = clamp01(((x - floor) / span) * (0.4 + 1.2 * sens));
    env += (y - env) * ease(dt, y > env ? 0.015 : decay);
    return { y, env };
  };
}

/**
 * The analysis after the analyser: raw 16 bands (0..1) in, an AudioFrame out.
 * Kept apart from the browser so the unit tests can drive it.
 */
export function createEnvelopes() {
  const level = channel(0.25);
  const bass = channel(0.25);
  const mid = channel(0.25);
  const treble = channel(0.25);
  const bands = Array.from({ length: 16 }, () => channel(0.18));
  let fast = 0;
  let slow = 0;
  let beat = 0;
  let since = 1;
  const mean = (a, i, j) => { let s = 0; for (let k = i; k < j; k++) s += a[k]; return s / (j - i); };
  return (raw, dt, sens) => {
    const s = clamp01(typeof sens === 'number' && Number.isFinite(sens) ? sens : 0.5);
    const t = Math.max(0, Number(dt) || 0);
    const out = new Float32Array(16);
    for (let i = 0; i < 16; i++) out[i] = bands[i](raw[i], t, s).env;
    const b = bass(mean(raw, 0, 4), t, s);
    fast += (b.y - fast) * ease(t, 0.03);
    slow += (b.y - slow) * ease(t, 0.5);
    since += t;
    beat *= Math.exp(-t / 0.12);
    if (fast - slow > 0.2 && fast > 0.35 && since >= 0.35) { beat = 1; since = 0; }
    return {
      on: true,
      level: level(mean(raw, 0, 16), t, s).env,
      bass: b.env,
      mid: mid(mean(raw, 4, 10), t, s).env,
      treble: treble(mean(raw, 10, 16), t, s).env,
      beat,
      bands: out,
    };
  };
}

/** The analyser bins [from, to) of each of the 16 bands. */
export function bandBins(sampleRate, fftSize) {
  const hz = sampleRate / fftSize;
  const bins = fftSize / 2;
  const out = [];
  let prev = 1;
  for (let i = 0; i < 16; i++) {
    const hi = 40 * (12000 / 40) ** ((i + 1) / 16);
    const from = Math.min(bins - 1, Math.max(prev, Math.round((40 * (12000 / 40) ** (i / 16)) / hz)));
    const to = Math.min(bins, Math.max(from + 1, Math.round(hi / hz)));
    out.push([from, to]);
    prev = to;
  }
  return out;
}

const DENIED = new Set(['NotAllowedError', 'SecurityError', 'PermissionDeniedError']);
const MISSING = new Set(['NotFoundError', 'DevicesNotFoundError', 'OverconstrainedError']);

const silence = () => ({ ...SILENCE, bands: new Float32Array(16) });

export function createAudio(options = {}) {
  const fftSize = options.fftSize ?? 2048;
  let state = 'off';
  let pending = null;
  let token = 0;
  let live = null; // { stream, ctx, source, analyser, buf, bins, analyse }
  let opening = null; // the request being opened: { stream, ctx, cancel }, released by stop()

  function release(l) {
    if (!l || l.released) return;
    l.released = true;
    try { l.stream?.getTracks?.().forEach((t) => t.stop()); } catch { /* already stopped */ }
    try { l.source?.disconnect?.(); } catch { /* already disconnected */ }
    try { const p = l.ctx?.close?.(); if (p && p.catch) p.catch(() => {}); } catch { /* already closed */ }
  }

  /** Releases the request being opened, if any, and lets its wait on resume() end. */
  function abandon() {
    const l = opening;
    opening = null;
    if (!l) return;
    release(l);
    l.cancel();
  }

  function mediaGetter() {
    if (options.getStream) return options.getStream;
    const g = globalThis;
    if (g.isSecureContext === false) return null;
    const md = g.navigator && g.navigator.mediaDevices;
    if (!md || typeof md.getUserMedia !== 'function') return null;
    return () => md.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false });
  }

  async function open(my) {
    const get = mediaGetter();
    const AC = options.AudioContext ?? globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!get || typeof AC !== 'function') return 'unavailable';
    let stream;
    try {
      stream = await get();
    } catch (e) {
      const name = e && e.name;
      return DENIED.has(name) ? 'denied' : MISSING.has(name) ? 'unavailable' : 'error';
    }
    if (my !== token) { release({ stream }); return 'off'; }
    let cancel;
    const cancelled = new Promise((r) => { cancel = r; });
    const l = { stream, cancel, my };
    opening = l; // from here stop() can release it, even while the context is resuming
    try {
      l.ctx = new AC();
      if (l.ctx.state === 'suspended' && l.ctx.resume) {
        await Promise.race([Promise.resolve().then(() => l.ctx.resume()).catch(() => {}), cancelled]);
      }
      if (my !== token) { release(l); return 'off'; }
      // a resume that failed, or left the context not running, is no microphone: say so
      if (l.ctx.state !== undefined && l.ctx.state !== 'running') { release(l); return 'error'; }
      l.source = l.ctx.createMediaStreamSource(stream);
      l.analyser = l.ctx.createAnalyser();
      l.analyser.fftSize = fftSize;
      l.analyser.smoothingTimeConstant = 0.2;
      l.analyser.minDecibels = -100;
      l.analyser.maxDecibels = -20;
      l.source.connect(l.analyser); // to the analyser only: never to ctx.destination
      l.buf = new Uint8Array(l.analyser.frequencyBinCount);
      l.bins = bandBins(l.ctx.sampleRate || 48000, l.analyser.fftSize || fftSize);
      l.analyse = createEnvelopes();
    } catch {
      release(l);
      return 'error';
    }
    for (const t of stream.getTracks?.() ?? []) {
      t.addEventListener?.('ended', () => {
        if (live === l) { release(l); live = null; state = 'error'; }
      });
    }
    live = l;
    return 'on';
  }

  return {
    state: () => state,
    start() {
      if (state === 'on') return Promise.resolve('on');
      if (state === 'asking' && pending) return pending;
      abandon(); // a request still being opened is superseded: released now
      const my = ++token;
      state = 'asking';
      pending = open(my).then((s) => {
        if (opening && opening.my === my) opening = null;
        if (my !== token) return 'off'; // superseded: its caller acts on nothing
        state = s;
        pending = null;
        return s;
      });
      return pending;
    },
    stop() {
      token++;
      pending = null;
      abandon();
      release(live);
      live = null;
      state = 'off';
    },
    frame(dt, sens) {
      if (state !== 'on' || !live) return silence();
      const { analyser, buf, bins } = live;
      analyser.getByteFrequencyData(buf);
      const raw = new Array(16);
      for (let i = 0; i < 16; i++) {
        const [a, b] = bins[i];
        let s = 0;
        for (let k = a; k < b; k++) s += buf[k];
        raw[i] = s / ((b - a) * 255);
      }
      return live.analyse(raw, dt, sens);
    },
  };
}
