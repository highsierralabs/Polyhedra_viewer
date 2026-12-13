// format: the words and numbers the controls show, as pure functions. Owner: T05
// (plans/T05-ui-show.md, M1 and M2).
//
// USAGE:  import { formatValue, sliderStep, micText, MIC_NOTICE, hiddenNotice } from './format.js';
//   formatValue(key, value) -> text     the value a slider shows beside its name
//   sliderStep(key) -> number           the step of a key's slider
//   micText(state) -> text              what the sound control says in each AudioState
//   MIC_NOTICE[state]                   the short notice for a state that needs one
//   hiddenNotice(coarse) -> text        how to bring hidden controls back (coarse: a touch
//                                       screen is the main pointer)

import { SCHEMA } from '../contracts.js';

const STEPS = { hue: 0.01, speed: 0.05, bright: 0.05, depth: 0.01, leds: 1, spin: 0.05, period: 5, sens: 0.05 };

export function sliderStep(key) {
  if (STEPS[key]) return STEPS[key];
  const s = SCHEMA[key];
  if (!s) return 1;
  return s.kind === 'int' ? 1 : (s.max - s.min) / 100;
}

const pct = (v) => `${Math.round(v * 100)}%`;

export function formatValue(key, value) {
  const v = Number(value);
  if (!Number.isFinite(v)) return '';
  switch (key) {
    case 'hue':
      return `${Math.round(v * 360) % 360}°`;
    case 'speed':
      return v < 0.005 ? 'Still' : `${v.toFixed(2)}×`;
    case 'bright':
    case 'depth':
    case 'sens':
      return pct(v);
    case 'leds':
      return String(Math.round(v));
    case 'spin':
      return Math.abs(v) < 0.005 ? 'Still' : `${v > 0 ? '' : '−'}${Math.abs(v).toFixed(2)}`;
    case 'period': {
      const s = Math.round(v);
      return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`;
    }
    default: {
      const s = SCHEMA[key];
      if (s && s.kind === 'int') return String(Math.round(v));
      return Number.isInteger(v) ? String(v) : v.toFixed(2);
    }
  }
}

const MIC_TEXT = {
  off: 'Off. Turn it on to make the LEDs follow sound from the microphone. Nothing is recorded or sent.',
  asking: 'Waiting for permission. Answer the browser’s question to go on.',
  on: 'Listening. The LEDs follow the sound. Nothing is recorded or sent.',
  denied: 'The microphone was refused. Allow it in the browser’s site settings and try again.',
  unavailable: 'No microphone is available here. Browsers offer one only to a page served over https or opened from this device.',
  error: 'The microphone could not be started. Check that no other app is using it, then try again.',
};

export function micText(state) {
  return MIC_TEXT[state] || MIC_TEXT.off;
}

/** Short notices for the states a person must hear about even with the panel folded. */
export const MIC_NOTICE = {
  denied: 'The microphone was refused, so the presets carry on. Allow it in the site settings to try again.',
  unavailable: 'No microphone is available here, so the presets carry on.',
  error: 'The microphone could not be started, so the presets carry on.',
};

export function hiddenNotice(coarse) {
  return coarse
    ? 'Controls hidden. Double-tap the picture to bring them back.'
    : 'Controls hidden. Press H or Esc, or double-click the picture, to bring them back.';
}
