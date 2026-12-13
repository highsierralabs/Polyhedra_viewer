// input: the picture gestures, turned into settings changes. Owner: T04
// (plans/T04-camera-input.md). architecture.md R5; attachInput and InputOptions in
// src/contracts.js. The arithmetic is in ./gestures.js (its header says which way a drag
// turns, inside and out, and why).
//
// PURPOSE: attachInput(element, store, options?) -> detach
//   - One pointer (a mouse with any button, a finger, a pen) on the element drags: yaw and
//     pitch change with the move (gestures.js dragPatch). The pointer is captured, so a
//     drag that leaves the element or the window goes on until the button or finger is
//     lifted. A release while moving keeps a little momentum, written to the store frame
//     by frame until it dies away (MOMENTUM_TAU); a new touch stops it at once, and so
//     does a change of yaw, pitch, dist or inside from any source but 'input'.
//   - Two pointers pinch: the gap's change of ratio zooms (dist by the same ratio). The
//     gap is read from both fingers' positions together (readPinch), so two fingers moved
//     together with no change of gap zoom nothing, inside or outside. A second finger landing mid-drag stops the drag; when one of two lifts, the other
//     drags on from where it is, with no jump. A third finger is ignored.
//   - The wheel zooms by notches (gestures.js wheelNotches). Zooming in past the nearest
//     distance goes inside; zooming out inside comes out (gestures.js createZoom).
//   - Keys, on the element's window: the arrows turn and + and - zoom (gestures.js
//     keyAction). A key is left alone (not handled, not prevented) when it is not one of
//     those, when Ctrl, Alt or Meta is held, when another handler already prevented it,
//     or when it is typed into a field or a control that uses it (input, select,
//     textarea, contenteditable, a slider, list box, menu, radio group or tab list).
//   - A double tap or double click (two quick taps close together, gestures.js
//     createTaps) calls options.onDouble(). Any pointer down, drag move, wheel or
//     handled key calls options.onActivity(). Hovering is not use.
//   - pointercancel, a lost capture or the window losing focus end a gesture with no
//     momentum. No gesture selects text, scrolls the page, drags an image or opens the
//     context menu (each is prevented on the element; the shell also sets
//     touch-action: none and user-select: none on the canvas).
//   - Every write is store.set(patch, 'input'), of yaw and pitch, dist, and inside.
// USAGE:  import { attachInput } from './input/index.js';
//         const detach = attachInput(canvas, store, { onDouble, onActivity });
//         detach()   removes every listener and stops the momentum.
//   The element's ownerDocument.defaultView supplies requestAnimationFrame and
//   performance.now (a test passes a stand-in).

import { createTaps, createVelocity, createZoom, dragPatch, keyAction, momentumStep, turnRates, wheelNotches, MOMENTUM_GAIN, MOMENTUM_MAX, MOMENTUM_MIN, ZOOM_STEP } from './gestures.js';

/** The settings that place the view: a change of one from another source stops the momentum. */
const VIEW_KEYS = ['yaw', 'pitch', 'dist', 'inside'];

const CONTROLS = 'input,select,textarea,[contenteditable=""],[contenteditable="true"],[role="slider"],[role="listbox"],[role="menu"],[role="radiogroup"],[role="tablist"],[role="spinbutton"],[role="textbox"]';

export function attachInput(element, store, options = {}) {
  const view = element.ownerDocument?.defaultView ?? globalThis;
  const now = () => view.performance.now();
  const activity = () => { try { options.onActivity?.(); } catch (e) { console.error(e); } };
  const double = () => { try { options.onDouble?.(); } catch (e) { console.error(e); } };
  const set = (patch) => { if (patch) store.set(patch, 'input'); };

  const pointers = new Map(); // id -> { x, y }
  let drag = null; // { id, x, y }
  let pinchGap = 0;
  const pinchSeen = new Set(); // the fingers that have moved since the last pinch reading
  let pinchRaf = 0;
  let multi = false; // a second pointer took part in this gesture
  const velocity = createVelocity();
  const taps = createTaps();
  const zoom = createZoom();
  let momentum = null; // { yaw, pitch } rad/s
  let raf = 0;
  let lastT = 0;

  const size = () => {
    const r = element.getBoundingClientRect?.();
    const w = r?.width || element.clientWidth || 0;
    const h = r?.height || element.clientHeight || 0;
    return Math.min(w, h) || 600;
  };

  function stopMomentum() {
    momentum = null;
    if (raf) view.cancelAnimationFrame?.(raf);
    raf = 0;
  }

  function frame() {
    raf = 0;
    if (!momentum) return;
    const t = now();
    const dt = Math.min(0.1, Math.max(0, (t - lastT) / 1000));
    lastT = t;
    const s = store.get();
    set({ yaw: s.yaw + momentum.yaw * dt, pitch: s.pitch + momentum.pitch * dt });
    momentum = { yaw: momentumStep(momentum.yaw, dt), pitch: momentumStep(momentum.pitch, dt) };
    if (Math.hypot(momentum.yaw, momentum.pitch) < MOMENTUM_MIN) { momentum = null; return; }
    raf = view.requestAnimationFrame(frame);
  }

  function startMomentum(vx, vy) {
    const [ky, kp] = turnRates(store.get().inside, size());
    let yaw = MOMENTUM_GAIN * ky * vx;
    let pitch = MOMENTUM_GAIN * kp * vy;
    const speed = Math.hypot(yaw, pitch);
    if (speed < MOMENTUM_MIN * 4) return;
    if (speed > MOMENTUM_MAX) { yaw *= MOMENTUM_MAX / speed; pitch *= MOMENTUM_MAX / speed; }
    momentum = { yaw, pitch };
    lastT = now();
    raf = view.requestAnimationFrame(frame);
  }

  function beginDrag(id) {
    const p = pointers.get(id);
    drag = { id, x: p.x, y: p.y };
    velocity.reset();
    velocity.add(now(), p.x, p.y);
  }

  function gap() {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  // The pinch is read from both fingers' positions together, never from one finger's move
  // while the other's move of the same instant is still to come (two fingers moved together
  // would read as a gap that closed and opened again, and inside, PUSH would take the view
  // out). A reading is taken when both fingers have moved since the last one, when a finger
  // moves a second time before the other has (then the reading is of the positions before
  // that move: the other finger stood still), or at the next animation frame (one finger
  // moving on its own, the other held still).
  function cancelPinchRead() {
    pinchSeen.clear();
    if (pinchRaf) view.cancelAnimationFrame?.(pinchRaf);
    pinchRaf = 0;
  }

  function readPinch() {
    cancelPinchRead();
    if (pointers.size !== 2) return;
    const g = gap();
    if (g > 8 && pinchGap > 8) set(zoom.zoom(store.get(), Math.log(pinchGap / g), now()));
    pinchGap = g;
  }

  function pinchFrame() {
    pinchRaf = 0;
    if (pinchSeen.size) readPinch();
  }

  function onDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1 && e.button !== 2) return;
    e.preventDefault();
    try { element.focus?.({ preventScroll: true }); } catch { /* not focusable */ }
    try { element.setPointerCapture?.(e.pointerId); } catch { /* the pointer is gone */ }
    stopMomentum();
    activity();
    if (pointers.size >= 2) return; // a third finger is ignored
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      multi = false;
      beginDrag(e.pointerId);
      if (e.pointerType !== 'mouse' || e.button === 0) taps.down(now(), e.clientX, e.clientY);
      else taps.cancel();
    } else {
      multi = true;
      drag = null;
      taps.cancel();
      cancelPinchRead();
      pinchGap = gap();
    }
  }

  function onMove(e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) { end(e, true); return; }
    const pinching = !(drag && drag.id === e.pointerId) && pointers.size === 2;
    // this finger again before the other: read the positions as they stood before this move
    if (pinching && pinchSeen.has(e.pointerId)) readPinch();
    p.x = e.clientX;
    p.y = e.clientY;
    taps.move(p.x, p.y);
    activity();
    if (drag && drag.id === e.pointerId) {
      const dx = p.x - drag.x;
      const dy = p.y - drag.y;
      drag.x = p.x;
      drag.y = p.y;
      velocity.add(now(), p.x, p.y);
      if (dx || dy) set(dragPatch(store.get(), dx, dy, size()));
    } else if (pinching) {
      pinchSeen.add(e.pointerId);
      if (pinchSeen.size === 2) readPinch();
      else if (!pinchRaf) pinchRaf = view.requestAnimationFrame(pinchFrame);
    }
  }

  function end(e, released) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    if (Number.isFinite(e.clientX)) { p.x = e.clientX; p.y = e.clientY; }
    cancelPinchRead(); // a move half read when a finger lifts zooms nothing
    pointers.delete(e.pointerId);
    try { element.releasePointerCapture?.(e.pointerId); } catch { /* already released */ }
    if (pointers.size === 1) {
      // One of two lifted: the other drags on from where it is.
      beginDrag([...pointers.keys()][0]);
      return;
    }
    if (pointers.size > 0) return;
    const wasDrag = drag && drag.id === e.pointerId;
    drag = null;
    if (!released) { taps.cancel(); return; }
    if (wasDrag) {
      const [vx, vy] = velocity.release(now());
      if (vx || vy) startMomentum(vx, vy);
    }
    if (!multi && taps.up(now(), p.x, p.y)) double();
    multi = false;
  }

  const onUp = (e) => end(e, true);
  const onCancel = (e) => end(e, false);

  function onWheel(e) {
    e.preventDefault();
    activity();
    const n = wheelNotches(e.deltaY, e.deltaMode);
    if (n) set(zoom.zoom(store.get(), n * ZOOM_STEP, now()));
  }

  function onKey(e) {
    if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
    const action = keyAction(e.key);
    if (!action) return;
    const target = e.target;
    if (target && target !== element && typeof target.closest === 'function' && target.closest(CONTROLS)) return;
    e.preventDefault();
    activity();
    stopMomentum();
    const s = store.get();
    if (action.turn) set({ yaw: s.yaw + action.turn[0], pitch: s.pitch + action.turn[1] });
    else set(zoom.zoom(s, action.zoom, now()));
  }

  function onBlur() {
    for (const id of [...pointers.keys()]) end({ pointerId: id }, false);
  }

  // A view set from anywhere else (an address opened, the show, the controls) wins over the
  // momentum, which would otherwise push it off its angle.
  const unsubscribe = store.subscribe?.((s, changed, source) => {
    if (momentum && source !== 'input' && changed.some((k) => VIEW_KEYS.includes(k))) stopMomentum();
  });

  const prevent = (e) => e.preventDefault();
  const listeners = [
    [element, 'pointerdown', onDown],
    [element, 'pointermove', onMove],
    [element, 'pointerup', onUp],
    [element, 'pointercancel', onCancel],
    [element, 'lostpointercapture', onCancel],
    [element, 'wheel', onWheel, { passive: false }],
    [element, 'contextmenu', prevent],
    [element, 'selectstart', prevent],
    [element, 'dragstart', prevent],
    [view, 'keydown', onKey],
    [view, 'blur', onBlur],
  ];
  for (const [target, type, fn, opts] of listeners) target.addEventListener?.(type, fn, opts);

  return function detach() {
    for (const [target, type, fn, opts] of listeners) target.removeEventListener?.(type, fn, opts);
    unsubscribe?.();
    stopMomentum();
    cancelPinchRead();
    pointers.clear();
    drag = null;
  };
}
