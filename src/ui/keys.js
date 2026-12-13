// keys: the keyboard shortcuts for actions and switches, as a pure function. Owner: T05
// (plans/T05-ui-show.md, M1). The input module (T04) owns the keys that move the view
// (arrows, plus, minus); none of those is bound here.
//
// USAGE:  import { keyAction, SHORTCUTS, cycle } from './keys.js';
//   keyAction(event, settings) -> null | { set: patch, say: text }   a settings change
//                                     | { action: 'fullscreen'|'still'|'copyLink'|'sound' }
//                                     | { ui: 'help'|'escape' }
//     event: anything with key, shiftKey, ctrlKey, metaKey, altKey, repeat.
//     Null for a key with Ctrl, Meta or Alt held (the browser's own shortcuts), for a held
//     key's repeats, and for any key not listed in SHORTCUTS.
//   SHORTCUTS: [{ keys, what }] for the help card, in the order shown.
//   cycle(list, id, dir) -> the id dir steps along list from id, wrapping.

import { PATTERNS, SCENES, SOLIDS, STYLES } from '../contracts.js';

export function cycle(list, id, dir = 1) {
  const i = Math.max(0, list.findIndex((x) => x.id === id));
  return list[(i + dir + list.length * 2) % list.length].id;
}

const nameOf = (list, id) => (list.find((x) => x.id === id) || {}).name || id;

export const SHORTCUTS = [
  { keys: ['1', '2', '3', '4', '5'], what: SOLIDS.filter((s) => s.family === 'platonic').map((s) => s.name).join(', ') },
  { keys: ['6', '7', '8', '9'], what: SOLIDS.filter((s) => s.family === 'archimedean').map((s) => s.name).join(', ') },
  { keys: ['N'], what: 'Next solid, the stars included (Shift+N: the one before)' },
  { keys: ['P'], what: 'Next preset (Shift+P: the one before)' },
  { keys: ['L'], what: 'Dots or strips' },
  { keys: ['B'], what: 'Next setting' },
  { keys: ['I'], what: 'Go inside, or come out' },
  { keys: ['R'], what: 'Auto-rotate on or off' },
  { keys: ['A'], what: 'Auto show on or off' },
  { keys: ['M'], what: 'Sound mode (the microphone) on or off' },
  { keys: ['F'], what: 'Full screen' },
  { keys: ['H'], what: 'Hide the controls, or bring them back' },
  { keys: ['S'], what: 'Save the picture as a PNG' },
  { keys: ['C'], what: 'Copy the link to this look' },
  { keys: ['?'], what: 'This card' },
  { keys: ['Esc'], what: 'Close this card, or bring hidden controls back' },
];

export function keyAction(e, settings) {
  if (!e || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return null;
  const key = String(e.key || '');
  if (key === 'Escape') return { ui: 'escape' };
  if (key === '?') return { ui: 'help' };
  if (/^[1-9]$/.test(key)) {
    const solid = SOLIDS[Number(key) - 1];
    return solid ? { set: { solid: solid.id }, say: solid.name } : null;
  }
  switch (key.toLowerCase()) {
    case 'n': {
      const id = cycle(SOLIDS, settings.solid, e.shiftKey ? -1 : 1);
      return { set: { solid: id }, say: nameOf(SOLIDS, id) };
    }
    case 'p': {
      const id = cycle(PATTERNS, settings.pattern, e.shiftKey ? -1 : 1);
      return { set: { pattern: id }, say: `Preset: ${nameOf(PATTERNS, id)}` };
    }
    case 'l': {
      const id = cycle(STYLES, settings.style, 1);
      return { set: { style: id }, say: nameOf(STYLES, id) };
    }
    case 'b': {
      const id = cycle(SCENES, settings.scene, e.shiftKey ? -1 : 1);
      return { set: { scene: id }, say: nameOf(SCENES, id) };
    }
    case 'i':
      return { set: { inside: settings.inside ? 0 : 1 }, say: settings.inside ? 'Coming out' : 'Going inside' };
    case 'a':
      return {
        set: { show: settings.show ? 0 : 1 },
        say: settings.show ? 'Auto show off' : `Auto show on: a new look every ${Math.round(settings.period)} s. Using the lamp pauses it`,
      };
    case 'r':
      return { set: { turn: settings.turn ? 0 : 1 }, say: settings.turn ? 'Auto-rotate off' : 'Auto-rotate on' };
    case 'h':
      return { set: { ui: settings.ui ? 0 : 1 }, say: '' };
    case 'm':
      return { action: 'sound' };
    case 'f':
      return { action: 'fullscreen' };
    case 's':
      return { action: 'still' };
    case 'c':
      return { action: 'copyLink' };
    default:
      return null;
  }
}

/**
 * Whether a key pressed with this element focused belongs to the element, not to the
 * shortcuts: a text field, a text area, a list box, anything editable. A slider needs only
 * keys no shortcut uses (arrows, Home, End, Page Up, Page Down), so it does not block them.
 * el: { tagName, type, isContentEditable } or null.
 */
export function ownsKeys(el) {
  if (!el) return false;
  const tag = String(el.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable) return true;
  if (tag === 'INPUT') {
    const type = String(el.type || 'text').toLowerCase();
    return !['range', 'button', 'checkbox', 'radio', 'submit', 'reset', 'color'].includes(type);
  }
  return false;
}

/**
 * Keys a focused slider or list box uses itself. The panel stops them there, so the arrow
 * keys never turn the view and move a slider at once.
 */
export const NAV_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'];

/** Whether a key pressed on this element must stay with it (see NAV_KEYS). */
export function keepsNavKey(el, key) {
  if (!el || !NAV_KEYS.includes(key)) return false;
  const tag = String(el.tagName || '').toUpperCase();
  return tag === 'SELECT' || (tag === 'INPUT' && String(el.type || '').toLowerCase() === 'range');
}
