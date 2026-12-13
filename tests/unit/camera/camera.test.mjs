// Unit tests of src/camera: the spring, the way in and out (M1), auto-rotation and easing
// (M3). Owner: T04 (plans/T04-camera-input.md).
//
// "No jump" is tested as: every per-frame change of position, gaze and field of view is
// at most a fixed speed times dt, at 240, 60 and 20 frames a second. A jump would show as a
// change that does not shrink with dt.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SOLIDS, defaults } from '../../../src/contracts.js';
import { isInside, solidData, solidWalls } from '../../../src/core/solids.js';
import { dot, length, sub } from '../../../src/core/vec.js';
import { CROSS_MARGIN, EYE_IN, FOV_IN, FOV_OUT, LONG_MAX, SPIN_RATE, insideFov, createCamera, passageEye, doorToward } from '../../../src/camera/index.js';
import { springStep } from '../../../src/camera/spring.js';

// The eye's speed bound is given per test: the passage covers dist in about a second.
const VMAX_DIR = 8.5; // radians a second (the yaw spring's top speed, plus a margin)
const VMAX_FOV = 3; // radians a second
const RATES = [240, 60, 20];

const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));

/** Directions spread over the sphere, kept away from the poles the pitch range forbids. */
function directions(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const yaw = -Math.PI + ((i * 2.399963) % (2 * Math.PI));
    const pitch = -1.3 + (2.6 * ((i * 0.618034) % 1));
    out.push({ yaw, pitch });
  }
  return out;
}

/** Runs the camera for `seconds` at `fps`, calling change(t, settings) before each frame. */
function run(camera, settings, fps, seconds, change = () => {}) {
  const dt = 1 / fps;
  const frames = [];
  for (let i = 0; i < Math.round(seconds * fps); i++) {
    change(i * dt, settings);
    frames.push(camera.step(dt, settings, { width: 1280, height: 720 }));
  }
  return frames;
}

function largestSteps(frames, dt) {
  let pos = 0;
  let dir = 0;
  let fov = 0;
  for (let i = 1; i < frames.length; i++) {
    pos = Math.max(pos, length(sub(frames[i].pos, frames[i - 1].pos)) / dt);
    dir = Math.max(dir, angle(frames[i].back, frames[i - 1].back) / dt);
    fov = Math.max(fov, Math.abs(frames[i].fov - frames[i - 1].fov) / dt);
  }
  return { pos, dir, fov };
}

function assertSmooth(frames, dt, label, vmaxPos) {
  const s = largestSteps(frames, dt);
  assert.ok(s.pos <= vmaxPos, `${label}: eye speed ${s.pos.toFixed(3)} > ${vmaxPos}`);
  assert.ok(s.dir <= VMAX_DIR, `${label}: turn speed ${s.dir.toFixed(3)} > ${VMAX_DIR}`);
  assert.ok(s.fov <= VMAX_FOV, `${label}: fov speed ${s.fov.toFixed(3)} > ${VMAX_FOV}`);
  return s;
}

function distanceToSegment(p, a, b) {
  const ab = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / dot(ab, ab)));
  return length(sub(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]));
}

function nearestEdge(data, p) {
  return Math.min(...data.edges.map(([i, j]) => distanceToSegment(p, data.vertices[i], data.vertices[j])));
}

function flips(frames) {
  const at = [];
  for (let i = 1; i < frames.length; i++) if (frames[i].inside !== frames[i - 1].inside) at.push(i);
  return at;
}

test('spring: reaches the target, does not overshoot from rest, stable at a long step', () => {
  for (const dt of [1 / 240, 1 / 60, 1 / 20, 0.25]) {
    let x = 0;
    let v = 0;
    let most = 0;
    for (let t = 0; t < 3; t += dt) {
      [x, v] = springStep(x, v, 1, 6, dt);
      most = Math.max(most, x);
    }
    assert.ok(Math.abs(x - 1) < 1e-3, `dt ${dt}: ended at ${x}`);
    assert.ok(most <= 1 + 1e-9, `dt ${dt}: overshot to ${most}`);
  }
});

test('spring: speed and speeding-up are limited; slowing down is not', () => {
  let x = 0;
  let v = 0;
  const dt = 1 / 60;
  let prevV = 0;
  let most = 0;
  for (let t = 0; t < 3; t += dt) {
    [x, v] = springStep(x, v, 3, 18, dt, 8, 40);
    assert.ok(Math.abs(v) <= 8 + 1e-9, `speed ${v}`);
    if (Math.abs(v) > Math.abs(prevV)) assert.ok(Math.abs(v) - Math.abs(prevV) <= 40 * dt + 1e-9, `speed grew by ${v - prevV}`);
    prevV = v;
    most = Math.max(most, x);
  }
  assert.ok(Math.abs(x - 3) < 1e-4, `ended at ${x}`);
  assert.ok(most <= 3 + 1e-9, `overshot to ${most}`);
});

test('passageEye: enters every solid once, through its door well inside a wall piece; outside before, inside after', () => {
  for (const { id } of SOLIDS) {
    const data = solidData(id);
    for (const { yaw, pitch } of directions(40)) {
      const cp = Math.cos(pitch);
      const b = [cp * Math.sin(yaw), Math.sin(pitch), cp * Math.cos(yaw)];
      const door = doorToward(solidWalls(id).doors, b);
      const d = 1.6;
      const rIn = EYE_IN * data.inradius;
      let prevInside = null;
      let crossings = 0;
      for (let i = 0; i <= 2000; i++) {
        const r = d + ((rIn - d) * i) / 2000;
        const p = passageEye(b, r, d, rIn, door, data);
        const inside = isInside(data, p);
        if (prevInside !== null && inside !== prevInside) {
          crossings++;
          const rho = door.r;
          assert.ok(nearestEdge(data, p) >= CROSS_MARGIN * rho - 0.01, `${id}: crossed ${nearestEdge(data, p).toFixed(4)} from an edge (face inradius ${rho.toFixed(3)})`);
        }
        prevInside = inside;
      }
      assert.equal(crossings, 1, `${id} yaw ${yaw.toFixed(2)} pitch ${pitch.toFixed(2)}: ${crossings} crossings`);
      assert.equal(prevInside, true);
    }
  }
});

for (const fps of RATES) {
  test(`M1 at ${fps} fps: in and out for every solid with no jump, well inside a face`, () => {
    const dt = 1 / fps;
    for (const { id } of SOLIDS) {
      const data = solidData(id);
      for (const { yaw, pitch } of directions(12)) {
        for (const dist of [1.6, 3.4]) {
          const settings = { ...defaults(), solid: id, yaw, pitch, dist, spin: 0 };
          const camera = createCamera();
          camera.snap(settings);
          const label = `${id} yaw ${yaw.toFixed(2)} pitch ${pitch.toFixed(2)} dist ${dist} ${fps} fps`;
          const start = camera.step(dt, settings);
          assert.equal(start.inside, false, label);
          assert.equal(start.moving, false, label);
          settings.inside = 1;
          const inFrames = [start, ...run(camera, settings, fps, 3)];
          assertSmooth(inFrames, dt, `${label} in`, 2.5 * dist + 1.5);
          const fin = flips(inFrames);
          assert.equal(fin.length, 1, `${label}: inside flipped ${fin.length} times going in`);
          const at = inFrames[fin[0]].pos;
          const rho = Math.min(...solidWalls(id).doors.map((x) => x.r));
          assert.ok(nearestEdge(data, at) > 0.35 * rho, `${label}: crossed ${nearestEdge(data, at).toFixed(3)} from an edge`);
          const end = inFrames[inFrames.length - 1];
          assert.equal(end.moving, false, `${label}: still moving inside`);
          assert.equal(end.inside, true, label);
          assert.ok(Math.abs(end.fov - FOV_IN) < 1e-9, label);
          for (const [i, n] of data.normals.entries()) assert.ok(data.offsets[i] - dot(n, end.pos) >= 0.75 * data.inradius, `${label}: eye too near a wall`);
          // Every frame after the crossing is inside: the eye never leaves the solid.
          for (const f of inFrames.slice(fin[0])) assert.equal(f.inside, true, label);
          settings.inside = 0;
          const outFrames = [end, ...run(camera, settings, fps, 3)];
          assertSmooth(outFrames, dt, `${label} out`, 2.5 * dist + 1.5);
          assert.equal(flips(outFrames).length, 1, `${label}: inside flipped more than once going out`);
          const back = outFrames[outFrames.length - 1];
          assert.equal(back.moving, false, label);
          assert.ok(Math.abs(length(back.pos) - dist) < 1e-3, `${label}: ended ${length(back.pos)} from the centre`);
          assert.ok(Math.abs(back.fov - FOV_OUT) < 1e-9, label);
        }
      }
    }
  });
}

test('M1: inside, a tall or wide view is narrowed so its longer side spans at most LONG_MAX', () => {
  assert.equal(insideFov({ width: 1280, height: 720 }), FOV_IN);
  assert.equal(insideFov(undefined), FOV_IN);
  for (const [width, height] of [[412, 915], [915, 412], [360, 800], [2560, 1080]]) {
    const fov = insideFov({ width, height });
    const aspect = Math.max(width, height) / Math.min(width, height);
    const longer = 2 * Math.atan(Math.tan(fov / 2) * aspect);
    assert.ok(longer <= LONG_MAX + 1e-9 && fov <= FOV_IN && fov >= FOV_OUT, `${width}x${height}: fov ${fov}, longer side ${longer}`);
  }
  const settings = { ...defaults(), inside: 1, spin: 0 };
  const camera = createCamera();
  camera.snap(settings);
  const f = camera.step(1 / 60, settings, { width: 412, height: 915 });
  assert.ok(Math.abs(f.fov - insideFov({ width: 412, height: 915 })) < 1e-12);
});

test('M1: the gaze does not change during the passage, and the eye looks at the centre outside', () => {
  const settings = { ...defaults(), solid: 'cube', spin: 0 };
  const camera = createCamera();
  camera.snap(settings);
  const first = camera.step(1 / 60, settings);
  const toCentre = first.pos.map((x) => -x / length(first.pos));
  assert.ok(angle(toCentre, first.back.map((x) => -x)) < 1e-6);
  settings.inside = 1;
  for (const f of run(camera, settings, 60, 2)) assert.ok(angle(f.back, first.back) < 1e-6);
});

for (const fps of RATES) {
  test(`M1 at ${fps} fps: reversed midway, turned and switched solid during the passage, no jump`, () => {
    const dt = 1 / fps;
    for (const { id } of SOLIDS) {
      for (const turnRate of [0, 2.5]) {
        const settings = { ...defaults(), solid: id, dist: 1.6, spin: 0 };
        const camera = createCamera();
        camera.snap(settings);
        settings.inside = 1;
        const frames = [camera.step(dt, settings), ...run(camera, settings, fps, 4, (t, s) => {
          if (turnRate) {
            s.yaw = ((s.yaw + turnRate * dt + Math.PI) % (2 * Math.PI)) - Math.PI;
            s.pitch = Math.max(-1.4, Math.min(1.4, s.pitch + 0.3 * turnRate * dt * Math.cos(t * 3)));
          }
          if (t >= 0.35 && t < 0.35 + dt) s.inside = 0; // reverse midway
          if (t >= 0.6 && t < 0.6 + dt) s.inside = 1; // and again
          if (t >= 2 && t < 2 + dt) s.solid = id === 'tetra' ? 'icosa' : 'tetra'; // switch while inside
        })];
        const label = `${id} turn ${turnRate} ${fps} fps`;
        const s = assertSmooth(frames, dt, label, 2.5 * 1.6 + 1.5 + 1.2 * turnRate * 1.6);
        assert.ok(frames[frames.length - 1].inside, `${label}: ended outside`);
        assert.ok(s.pos > 0, label);
      }
    }
  });
}

test('M3: auto-rotation turns the view at spin * SPIN_RATE when left alone, and is not "moving"', () => {
  const settings = { ...defaults(), turn: 1, spin: 0.5 };
  const camera = createCamera();
  camera.snap(settings);
  const frames = run(camera, settings, 60, 6);
  const a = frames[60 * 4];
  const b = frames[60 * 5];
  const yawOf = (f) => Math.atan2(f.back[0], f.back[2]);
  const turned = ((yawOf(b) - yawOf(a) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
  assert.ok(Math.abs(turned - 0.5 * SPIN_RATE) < 0.01, `turned ${turned}`);
  for (const f of frames) assert.equal(f.moving, false);
  assert.ok(Math.abs(length(b.pos) - settings.dist) < 1e-6);
});

test('M3: auto-rotation stops while the view is being changed, then comes back smoothly', () => {
  const settings = { ...defaults(), turn: 1, spin: 1 };
  const camera = createCamera();
  camera.snap(settings);
  run(camera, settings, 60, 3);
  // A drag: the yaw moves a little every frame for one second.
  const drag = run(camera, settings, 60, 1, (t, s) => { s.yaw += 0.001; });
  // With the drag holding the yaw, the view turns only by what the drag added.
  const yawOf = (f) => Math.atan2(f.back[0], f.back[2]);
  const late = ((yawOf(drag[59]) - yawOf(drag[40]) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
  assert.ok(Math.abs(late - 19 * 0.001) < 0.004, `turned ${late} during the drag`);
  const after = run(camera, settings, 60, 4);
  assertSmooth([drag[59], ...after], 1 / 60, 'resume', 1.2 * SPIN_RATE * settings.dist);
  const end = ((yawOf(after[239]) - yawOf(after[179]) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
  assert.ok(Math.abs(end - SPIN_RATE) < 0.02, `turned ${end} a second after resuming`);
});

test('M3: a far change from elsewhere is eased, the short way round for yaw', () => {
  const settings = { ...defaults(), yaw: 3.0, spin: 0 };
  const camera = createCamera();
  camera.snap(settings);
  camera.step(1 / 60, settings);
  settings.yaw = -3.0; // 0.28 rad the short way, across the seam
  let travelled = 0;
  let prev = camera.step(1 / 60, settings);
  assert.equal(prev.moving, true);
  for (const f of run(camera, settings, 60, 2)) {
    travelled += angle(f.back, prev.back);
    prev = f;
  }
  assert.ok(travelled < 0.3, `travelled ${travelled}`);
  assert.equal(prev.moving, false);
  // A half turn, a pitch change and a zoom together: smooth, and it starts gently.
  settings.yaw = 0.14;
  settings.pitch = -0.8;
  settings.dist = 7;
  const frames = [prev, ...run(camera, settings, 60, 3)];
  assertSmooth(frames, 1 / 60, 'far change', VMAX_DIR * 7 + 3 * 7);
  assert.ok(angle(frames[1].back, frames[0].back) < 0.02, `first frame turned ${angle(frames[1].back, frames[0].back)}`);
  assert.equal(frames[frames.length - 1].moving, false);
  assert.ok(Math.abs(length(frames[frames.length - 1].pos) - 7) < 1e-3);
});

test('M3: snap jumps; a step before any snap snaps', () => {
  const settings = { ...defaults(), yaw: 1, pitch: 0.5, dist: 5, spin: 0 };
  const camera = createCamera();
  const f = camera.step(1 / 60, settings);
  assert.equal(f.moving, false);
  assert.ok(Math.abs(length(f.pos) - 5) < 1e-6);
  const moved = { ...settings, yaw: -2, inside: 1 };
  camera.snap(moved);
  const g = camera.step(1 / 60, moved);
  assert.equal(g.moving, false);
  assert.equal(g.inside, true);
  assert.ok(Math.abs(Math.atan2(g.back[0], g.back[2]) + 2) < 1e-6);
});

test('R1 fold: the turned angle goes into the yaw; the picture does not move, a snap to it faces the same way, and a running turn does not pause', () => {
  const yawOf = (f) => Math.atan2(f.back[0], f.back[2]);
  const turn = (a, b) => ((yawOf(b) - yawOf(a) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
  // Stopped: the turn has run 2.5 s from yaw 3.0 (across the seam), then spin is set to 0.
  const settings = { ...defaults(), turn: 1, yaw: 3.0, spin: 1 };
  const camera = createCamera();
  camera.snap(settings);
  const shown = run(camera, settings, 60, 2.5).at(-1);
  settings.spin = 0;
  const y = camera.fold(settings);
  assert.equal(typeof y, 'number');
  assert.ok(y >= -Math.PI && y < Math.PI, `folded yaw ${y} is wrapped as the store wraps it`);
  settings.yaw = y;
  for (const f of run(camera, settings, 60, 2)) {
    assert.ok(angle(f.back, shown.back) < 1e-6, `the picture moved by ${angle(f.back, shown.back)} after the fold`);
    assert.equal(f.moving, false);
  }
  assert.equal(camera.fold(settings), null, 'nothing left to fold');
  const opened = createCamera();
  opened.snap({ ...settings });
  assert.ok(angle(opened.step(1 / 60, settings).back, shown.back) < 1e-6, 'a page opened on the folded yaw faces the same way');
  // Running: a fold mid-turn neither moves the picture nor pauses the turn.
  const s2 = { ...defaults(), turn: 1, spin: 0.5 };
  const c2 = createCamera();
  c2.snap(s2);
  const before = run(c2, s2, 60, 3).at(-1);
  s2.yaw = c2.fold(s2);
  const next = run(c2, s2, 60, 1);
  assert.ok(Math.abs(turn(before, next[0]) - 0.5 * SPIN_RATE / 60) < 1e-9, `first frame after the fold turned ${turn(before, next[0])}`);
  assert.ok(Math.abs(turn(next[0], next[59]) - 59 * 0.5 * SPIN_RATE / 60) < 1e-6, 'the turn ran on at full rate');
});

test('M3: dt that is zero, negative, huge or not a number does no harm', () => {
  const settings = { ...defaults(), turn: 1, spin: 1 };
  const camera = createCamera();
  camera.snap(settings);
  for (const dt of [0, -1, 1e9, NaN, undefined]) {
    const f = camera.step(dt, settings);
    for (const x of [...f.pos, ...f.back, f.fov]) assert.ok(Number.isFinite(x));
  }
});

test('auto-rotation is opt-in: with the turn switch off the view holds still at any speed', () => {
  const camera = createCamera();
  const settings = { ...defaults(), spin: 1 };
  assert.equal(settings.turn, 0, 'off by default');
  const v0 = camera.step(0.016, settings, { width: 1280, height: 720 });
  let v = v0;
  for (let i = 0; i < 300; i++) v = camera.step(0.016, settings, { width: 1280, height: 720 });
  assert.deepEqual(v.back, v0.back, 'the view did not turn');
  settings.turn = 1;
  for (let i = 0; i < 300; i++) v = camera.step(0.016, settings, { width: 1280, height: 720 });
  assert.ok(Math.abs(v.back[0] - v0.back[0]) + Math.abs(v.back[2] - v0.back[2]) > 0.05, 'switched on, it turns');
});
