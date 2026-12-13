// Unit tests of src/audio (plans/T03-leds-sound.md, M3) with a fake stream, context and
// analyser: the states (on, denied, unavailable, error, off), what is opened and released,
// that the stream goes to the analyser only, and the envelopes (silence at rest, a step
// followed within 100 ms, the adaptive gain, the beat). Owner: T03.
// T03_SRC may point at another copy of src/ (used once to see each test fail on a broken copy).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const SRC = process.env.T03_SRC ? pathToFileURL(join(process.env.T03_SRC, '/')).href : new URL('../../../src/', import.meta.url).href;
const { createAudio, createEnvelopes, bandBins } = await import(`${SRC}audio/index.js`);

function fakes({ bytes = () => 0 } = {}) {
  const log = { stopped: 0, closed: 0, connects: [], resumed: 0, created: 0 };
  const track = { stop: () => { log.stopped++; }, addEventListener: (type, fn) => { log.ended = fn; } };
  const stream = { getTracks: () => [track] };
  const analyser = {
    fftSize: 0,
    smoothingTimeConstant: 0,
    get frequencyBinCount() { return this.fftSize / 2; },
    getByteFrequencyData(buf) { for (let i = 0; i < buf.length; i++) buf[i] = bytes(i); },
  };
  class AC {
    constructor() { log.created++; this.state = 'suspended'; this.sampleRate = 48000; this.destination = { isDestination: true }; }
    resume() { log.resumed++; this.state = 'running'; return Promise.resolve(); }
    close() { log.closed++; return Promise.resolve(); }
    createMediaStreamSource(s) { log.source = s; return { connect: (n) => log.connects.push(n), disconnect: () => {} }; }
    createAnalyser() { return analyser; }
  }
  return { log, stream, analyser, AC };
}

const rejecting = (name) => () => Promise.reject(Object.assign(new Error(name), { name }));

test('no mediaDevices (or no AudioContext) is unavailable; the frames stay silent', async () => {
  const a = createAudio();
  assert.equal(a.state(), 'off');
  assert.equal(await a.start(), 'unavailable');
  assert.equal(a.state(), 'unavailable');
  const f = a.frame(1 / 60, 0.5);
  assert.equal(f.on, false);
  assert.equal(f.level, 0);
  assert.equal(f.bands.length, 16);
  const { stream } = fakes();
  assert.equal(await createAudio({ getStream: () => Promise.resolve(stream) }).start(), 'unavailable'); // Node has no AudioContext
});

test('an insecure page is unavailable without asking', async () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'isSecureContext');
  let asked = 0;
  Object.defineProperty(globalThis, 'isSecureContext', { value: false, configurable: true });
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { mediaDevices: { getUserMedia: () => { asked++; return Promise.reject(new Error('x')); } } }, configurable: true });
  try {
    const { AC } = fakes();
    assert.equal(await createAudio({ AudioContext: AC }).start(), 'unavailable');
    assert.equal(asked, 0);
  } finally {
    if (had) Object.defineProperty(globalThis, 'isSecureContext', had); else delete globalThis.isSecureContext;
    if (nav) Object.defineProperty(globalThis, 'navigator', nav); else delete globalThis.navigator;
  }
});

test('the browser path asks for the microphone with processing off, audio only', async () => {
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let constraints = null;
  const { AC, stream } = fakes();
  Object.defineProperty(globalThis, 'navigator', { value: { mediaDevices: { getUserMedia: (c) => { constraints = c; return Promise.resolve(stream); } } }, configurable: true });
  try {
    const a = createAudio({ AudioContext: AC });
    assert.equal(await a.start(), 'on');
    assert.deepEqual(constraints, { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false });
    a.stop();
  } finally {
    if (nav) Object.defineProperty(globalThis, 'navigator', nav); else delete globalThis.navigator;
  }
});

test('refused is denied; no microphone is unavailable; anything else is error', async () => {
  const { AC } = fakes();
  assert.equal(await createAudio({ getStream: rejecting('NotAllowedError'), AudioContext: AC }).start(), 'denied');
  assert.equal(await createAudio({ getStream: rejecting('SecurityError'), AudioContext: AC }).start(), 'denied');
  assert.equal(await createAudio({ getStream: rejecting('NotFoundError'), AudioContext: AC }).start(), 'unavailable');
  assert.equal(await createAudio({ getStream: rejecting('NotReadableError'), AudioContext: AC }).start(), 'error');
  const a = createAudio({ getStream: rejecting('NotAllowedError'), AudioContext: AC });
  await a.start();
  assert.equal(a.state(), 'denied');
  assert.equal(a.frame(0.016, 0.5).on, false);
});

test('on: the stream goes to the analyser and nowhere else; stop releases the stream and the context', async () => {
  const { log, stream, AC, analyser } = fakes({ bytes: () => 120 });
  const a = createAudio({ getStream: () => Promise.resolve(stream), AudioContext: AC });
  const p = a.start();
  assert.equal(a.state(), 'asking');
  assert.equal(await p, 'on');
  assert.equal(a.state(), 'on');
  assert.equal(log.resumed, 1);
  assert.equal(log.source, stream);
  assert.deepEqual(log.connects, [analyser]);
  assert.equal(analyser.fftSize, 2048);
  assert.equal(await a.start(), 'on');
  assert.equal(log.created, 1);
  const f = a.frame(1 / 60, 0.5);
  assert.equal(f.on, true);
  a.stop();
  assert.equal(a.state(), 'off');
  assert.equal(log.stopped, 1);
  assert.equal(log.closed, 1);
  assert.equal(a.frame(1 / 60, 0.5).on, false);
});

test('stop while asking: the stream that arrives later is released and the state stays off', async () => {
  const { log, stream, AC } = fakes();
  let give;
  const a = createAudio({ getStream: () => new Promise((r) => { give = r; }), AudioContext: AC });
  const p = a.start();
  a.stop();
  give(stream);
  await p;
  assert.equal(a.state(), 'off');
  assert.equal(log.stopped, 1);
  assert.equal(log.created, 0);
});

test('a microphone that ends (unplugged) is released and reported as error', async () => {
  const { log, stream, AC } = fakes();
  const a = createAudio({ getStream: () => Promise.resolve(stream), AudioContext: AC });
  await a.start();
  log.ended();
  assert.equal(a.state(), 'error');
  assert.equal(log.closed, 1);
});

// R1 (review findings 6 and 7): superseded requests, and a context that will not resume.

/** getStream that hands out a new stream per request, each resolved when the test says. */
function requests() {
  const list = [];
  const getStream = () => new Promise((resolve) => {
    const r = { stopped: 0 };
    r.stream = { getTracks: () => [{ stop: () => { r.stopped++; }, addEventListener() {} }] };
    r.give = () => resolve(r.stream);
    list.push(r);
  });
  return { list, getStream };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

for (const order of ['first request settles first', 'second request settles first']) {
  test(`R1: sound on, off, on with the prompt pending (${order}): the superseded request resolves off and is released; the second is on`, async () => {
    const { AC } = fakes();
    const req = requests();
    const a = createAudio({ getStream: req.getStream, AudioContext: AC });
    const p1 = a.start();
    a.stop();
    const p2 = a.start();
    assert.equal(a.state(), 'asking');
    await flush();
    assert.equal(req.list.length, 2, 'two requests made');
    const [r1, r2] = req.list;
    const got = {};
    p1.then((s) => { got.p1 = s; });
    p2.then((s) => { got.p2 = s; });
    if (order === 'first request settles first') { r1.give(); await flush(); r2.give(); } else { r2.give(); await flush(); r1.give(); }
    await flush();
    assert.equal(got.p1, 'off', `the superseded start resolved ${got.p1}`);
    assert.equal(got.p2, 'on');
    assert.equal(r1.stopped, 1, 'the superseded stream has its tracks stopped');
    assert.equal(r2.stopped, 0, 'the current stream is live');
    assert.equal(a.state(), 'on', 'the switch reads on: the audio is on');
    a.stop();
    assert.equal(r2.stopped, 1);
  });

  test(`R1: sound on, off, on, off with the prompts pending (${order}): every stream is released and the state is off`, async () => {
    const { AC } = fakes();
    const req = requests();
    const a = createAudio({ getStream: req.getStream, AudioContext: AC });
    const p1 = a.start();
    a.stop();
    const p2 = a.start();
    a.stop();
    await flush();
    const [r1, r2] = req.list;
    if (order === 'first request settles first') { r1.give(); await flush(); r2.give(); } else { r2.give(); await flush(); r1.give(); }
    assert.deepEqual([await p1, await p2], ['off', 'off']);
    assert.equal(r1.stopped + r2.stopped, 2);
    assert.equal(a.state(), 'off');
  });
}

test('R1: stop while the context is resuming (a resume that never settles) releases the stream and the context at once', async () => {
  const { log, stream, AC } = fakes();
  class Stuck extends AC { resume() { log.resumed++; return new Promise(() => {}); } }
  const a = createAudio({ getStream: () => Promise.resolve(stream), AudioContext: Stuck });
  const p = a.start();
  await flush();
  assert.equal(log.resumed, 1, 'the context is waiting on resume()');
  assert.equal(a.state(), 'asking');
  a.stop();
  assert.equal(log.stopped, 1, 'the microphone track is stopped');
  assert.equal(log.closed, 1, 'the context is closed');
  assert.equal(await p, 'off');
  assert.equal(a.state(), 'off');
  assert.equal(log.stopped, 1, 'released once');
});

test('R1: a resume that rejects, or leaves the context suspended, is error, released, never on', async () => {
  for (const kind of ['rejects', 'stays suspended']) {
    const { log, stream, AC } = fakes();
    class Bad extends AC {
      resume() { log.resumed++; return kind === 'rejects' ? Promise.reject(new Error('no')) : Promise.resolve(); }
    }
    const a = createAudio({ getStream: () => Promise.resolve(stream), AudioContext: Bad });
    assert.equal(await a.start(), 'error', kind);
    assert.equal(a.state(), 'error', kind);
    assert.equal(log.stopped, 1, `${kind}: the track is stopped`);
    assert.equal(log.closed, 1, `${kind}: the context is closed`);
    assert.equal(a.frame(1 / 60, 0.5).on, false);
  }
});

// The envelopes, driven at 60 frames a second.
const run = (env, seconds, raw, sens = 0.5, dt = 1 / 60) => {
  const out = [];
  for (let i = 0, n = Math.round(seconds / dt); i < n; i++) out.push(env(raw(i * dt), dt, sens));
  return out;
};
const flat = (v) => () => new Array(16).fill(v);

test('silence gives a frame at rest', () => {
  const env = createEnvelopes();
  const f = run(env, 3, flat(0)).at(-1);
  assert.equal(f.on, true);
  assert.equal(f.level, 0);
  assert.equal(f.bass + f.mid + f.treble + f.beat, 0);
  assert.ok(f.bands.every((x) => x === 0));
});

test('a step in level is followed within 100 ms', () => {
  const env = createEnvelopes();
  run(env, 2, flat(0));
  const after = run(env, 0.1, flat(0.7));
  assert.ok(after.at(-1).level > 0.8, `level ${after.at(-1).level} 100 ms after the step`);
  assert.ok(after.at(-1).bands.every((x) => x > 0.8));
});

test('the gain adapts: a quiet room and a loud one both swing the level; a steady hum settles to rest', () => {
  const swing = (lo, hi) => {
    const env = createEnvelopes();
    const fr = run(env, 12, (t) => new Array(16).fill(Math.floor(t * 2) % 2 ? hi : lo));
    const last = fr.slice(-120).map((f) => f.level);
    return Math.max(...last) - Math.min(...last);
  };
  const quiet = swing(0.1, 0.2);
  const loud = swing(0.6, 0.7);
  assert.ok(quiet > 0.5 && loud > 0.5, `quiet ${quiet}, loud ${loud}`);
  const env = createEnvelopes();
  const hum = run(env, 40, flat(0.3)).at(-1);
  assert.ok(hum.level < 0.1, `a steady hum after 40 s: ${hum.level}`);
  // more sensitivity, more level from the same small swing
  const s = (sens) => { const e = createEnvelopes(); return Math.max(...run(e, 6, (t) => new Array(16).fill(Math.floor(t * 2) % 2 ? 0.05 : 0.02), sens).slice(-120).map((f) => f.level)); };
  assert.ok(s(1) > s(0.2) * 1.5, `sens 1: ${s(1)}, sens 0.2: ${s(0.2)}`);
});

test('a beat on a sudden rise in the bass, never more than about three a second', () => {
  const kick = (period) => (t) => { const b = (t % period) < 0.05 ? 0.8 : 0.1; return [b, b, b, b, ...new Array(12).fill(0.1)]; };
  const count = (fr) => { let n = 0; for (let i = 1; i < fr.length; i++) if (fr[i].beat === 1 && fr[i - 1].beat < 1) n++; return n; };
  const slow = run(createEnvelopes(), 8, kick(0.5));
  assert.ok(count(slow) >= 12, `kicks every 0.5 s for 8 s gave ${count(slow)} beats`);
  const fast = run(createEnvelopes(), 8, kick(0.1));
  assert.ok(count(fast) <= 8 * 3, `kicks every 0.1 s for 8 s gave ${count(fast)} beats`);
  const none = run(createEnvelopes(), 8, flat(0.4));
  assert.equal(count(none), 0);
});

test('16 bands, log-spaced, each at least one bin, in order', () => {
  const bins = bandBins(48000, 2048);
  assert.equal(bins.length, 16);
  for (let i = 0; i < 16; i++) {
    assert.ok(bins[i][1] > bins[i][0]);
    if (i) assert.ok(bins[i][0] >= bins[i - 1][1]);
  }
  assert.ok(bins[15][1] <= 1024);
  assert.ok(bins[0][0] >= 1 && bins[0][0] <= 3);
});
