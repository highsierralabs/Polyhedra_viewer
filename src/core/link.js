// link: settings <-> the page address's fragment. Owner: T00 (plans/T00-foundation.md, M1).
// architecture.md R9 and its reading; §4.
//
// USAGE:  import { encode, decode, LINK_DECIMALS } from './link.js';
//   encode(settings) -> string   only the keys the address holds (SCHEMA link not null)
//                                whose value differs from the default, as `k=v` joined by
//                                '&', in SCHEMA order; numbers to three decimals with
//                                trailing zeros dropped; list values as their id; no
//                                leading '#'. The defaults encode as ''.
//   decode(text) -> patch        never throws. Accepts the text with or without a leading
//                                '#' (or '?'). Returns a value for EVERY key the address
//                                holds: the decoded value when it is valid, the default
//                                when it is absent or bad (so opening an address restores
//                                the whole look). An unknown key is ignored; a list value
//                                that is not an id, a number that does not parse, or a
//                                switch that is not 0 or 1 gives the default; numbers are
//                                clamped (yaw wraps). Keys the address does not hold
//                                (sound, sens) are never in the patch.
// A number survives encode then decode to within 0.0005 (yaw: within 0.0005 as an angle).

import { SCHEMA, normalizeValue } from '../contracts.js';

export const LINK_DECIMALS = 3;

const LINKED = Object.keys(SCHEMA).filter((k) => SCHEMA[k].link);
const BY_LETTER = Object.fromEntries(LINKED.map((k) => [SCHEMA[k].link, k]));

function formatNumber(n) {
  const s = n.toFixed(LINK_DECIMALS).replace(/\.?0+$/, '');
  return s === '-0' ? '0' : s;
}

export function encode(settings) {
  const parts = [];
  for (const key of LINKED) {
    const s = SCHEMA[key];
    const v = normalizeValue(key, settings?.[key]);
    const text = s.kind === 'list' ? v : formatNumber(v);
    const def = s.kind === 'list' ? s.default : formatNumber(s.default);
    if (text !== def) parts.push(`${s.link}=${text}`);
  }
  return parts.join('&');
}

export function decode(text) {
  const out = {};
  for (const key of LINKED) out[key] = SCHEMA[key].default;
  if (typeof text !== 'string') return out;
  const body = text.replace(/^[#?]/, '');
  for (const part of body.split('&')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    let name;
    let value;
    try {
      name = decodeURIComponent(part.slice(0, eq));
      value = decodeURIComponent(part.slice(eq + 1));
    } catch {
      continue;
    }
    const key = BY_LETTER[name];
    if (!key) continue;
    out[key] = normalizeValue(key, value);
  }
  return out;
}
