// ui: the control panel, hiding and showing it, notices, the help card and the
// microphone's status. Owner: T05 (plans/T05-ui-show.md). architecture.md R2 to R9, R6 and
// its reading; src/contracts.js UI and UIActions.
//
// PURPOSE: createUI(root, store, actions) builds every control inside root (#psv-ui) at run
//          time, its stylesheet included, from SCHEMA and the lists. Every change goes to
//          the store with source 'ui'; every change from anywhere (a gesture, the show, the
//          address) comes back through subscribe, so a control always shows the current
//          value. With the setting `ui` at 0 nothing of the controls is on the screen or in
//          the tab order (the hidden attribute on each part), a notice says how to bring
//          them back and fades, and the cursor hides after CURSOR_IDLE_MS without movement.
//          The keyboard shortcuts for actions and switches are in ./keys.js.
// USAGE:   import { createUI } from '../ui/index.js';
//          const ui = createUI(document.getElementById(IDS.ui), store,
//                              { fullscreen, still, copyLink, sound });
//          ui.notice(text)        a short line that fades, announced to assistive technology
//          ui.setMic(state)       the AudioState the sound control shows
//          ui.setFullscreen(on)   what the full-screen control shows
//          ui.dispose()           removes every element, listener and timer it made
// Elements a check can find (all inside root):
//          #psv-bar (the quick buttons: #psv-b-panel, #psv-b-full, #psv-b-hide, #psv-b-help),
//          #psv-panel (the panel; hidden when folded), #psv-c-<key> for each control (a
//          list's chips are #psv-c-<key>-<id> inside the group #psv-c-<key>), #psv-a-still,
//          #psv-a-link, #psv-mic-status, #psv-help (the help card), #psv-help-close,
//          #psv-i-<family> (the (?) beside a family's name in the Solid list), #psv-info
//          (that family's card, #psv-info-title, #psv-info-close), #psv-notice. root
//          carries data-psv-ui="shown" or "hidden". The help card and a family card share
//          the middle of the screen: opening one closes the other.

import { FAMILIES, IDS, SCHEMA } from '../contracts.js';
import { ABOUT } from './about.js';
import { formatValue, hiddenNotice, MIC_NOTICE, micText, sliderStep } from './format.js';
import { keepsNavKey, keyAction, ownsKeys, SHORTCUTS } from './keys.js';
import { CSS } from './style.js';

/** The panel's groups, first things first. A key of SCHEMA in none of them and not in
 * NOT_IN_PANEL lands in a last group, so a key added to the contract shows up. */
const LAYOUT = [
  { id: 'lamp', title: 'Lamp', keys: ['solid', 'pattern', 'scene'] },
  { id: 'leds', title: 'LEDs', keys: ['style', 'palette', 'hue', 'speed', 'bright', 'depth', 'leds'] },
  { id: 'view', title: 'View', keys: ['inside', 'turn', 'spin'] },
  { id: 'sound', title: 'Sound', keys: ['sound', 'sens'] },
  { id: 'show', title: 'Auto show', keys: ['show', 'period'] },
];
/** The viewpoint is the picture's to set (gestures); `ui` is the Hide button. */
const NOT_IN_PANEL = ['yaw', 'pitch', 'dist', 'ui'];
/** Lists shown as a row of buttons; the longer lists are a compact select. */
const CHIPS = ['solid', 'style', 'scene'];
/** Milliseconds without pointer movement before the cursor hides, while the controls are hidden. */
export const CURSOR_IDLE_MS = 2000;
/** CSS pixels of width at and above which the panel starts open. */
export const WIDE = 700;
/** CSS pixels of height under which the panel starts folded even on a wide view. */
export const TALL = 560;

const GESTURES = [
  ['Drag', 'Turn the lamp; inside, look around'],
  ['Scroll or pinch', 'Zoom; zoom right in to go inside'],
  ['Double-click or double-tap', 'Bring hidden controls back'],
  ['Arrow keys, + and −', 'Turn and zoom', 'psv-keysec'],
];

export function createUI(root, store, actions) {
  const doc = root.ownerDocument;
  const win = doc.defaultView || globalThis;
  const listeners = [];
  const on = (target, type, fn, opts) => {
    target.addEventListener(type, fn, opts);
    listeners.push(() => target.removeEventListener(type, fn, opts));
  };
  const el = (tag, attrs = {}, ...children) => {
    const e = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else e.setAttribute(k, v === true ? '' : String(v));
    }
    for (const c of children) if (c) e.append(c);
    return e;
  };
  const set = (patch) => store.set(patch, 'ui');

  let folded = !((win.innerWidth || 0) >= WIDE && (win.innerHeight || 0) >= TALL);
  let helpOpen = false;
  let helpReturn = null;
  let infoFam = null;
  let infoReturn = null;
  const infoButtons = [];
  let mic = 'off';
  let full = false;
  let shown = store.get().ui === 1;
  const updaters = [];

  // ---- the stylesheet and the quick buttons ----
  const style = el('style', { id: 'psv-ui-style', text: CSS });
  const qb = (id, label, attrs = {}) => el('button', { type: 'button', id, class: 'psv-btn', ...attrs }, label);
  const chev = el('span', { class: 'psv-chev', 'aria-hidden': 'true' });
  const bPanel = qb('psv-b-panel', 'Controls', { 'aria-controls': 'psv-panel', title: 'Show or fold the controls' });
  bPanel.append(chev);
  const bFull = qb('psv-b-full', 'Full screen', { 'aria-pressed': 'false', title: 'Full screen (F)' });
  const bHide = qb('psv-b-hide', 'Hide', { 'aria-label': 'Hide the controls', title: 'Hide the controls (H)' });
  const bHelp = qb('psv-b-help', '?', { 'aria-label': 'Keys and gestures', 'aria-controls': 'psv-help', title: 'Keys and gestures (?)' });
  const bar = el('div', { id: 'psv-bar', class: 'psv-bar', role: 'toolbar', 'aria-label': 'Viewer' }, bPanel, bFull, bHide, bHelp);
  const title = el('h1', { id: 'psv-title', class: 'psv-title' }, 'Polyhedra Viewer');

  // ---- the panel, from SCHEMA and the lists ----
  const panel = el('section', { id: 'psv-panel', class: 'psv-panel', 'aria-label': 'Lamp controls' });

  function chipRow(key, s) {
    const labelId = `psv-l-${key}`;
    const group = el('div', { id: `psv-c-${key}`, class: 'psv-chips', role: 'group', 'aria-labelledby': labelId });
    let family = null;
    const buttons = s.list.map((item) => {
      if (item.family && item.family !== family) {
        family = item.family;
        const f = FAMILIES.find((x) => x.id === family);
        const label = el('span', { class: 'psv-fam' }, el('span', { class: 'psv-fam-name' }, f ? f.name : family));
        const about = ABOUT[family];
        if (about) {
          const fam = family;
          const q = el('button', { type: 'button', id: `psv-i-${fam}`, class: 'psv-btn psv-qm', 'aria-label': `About ${about.title}`, 'aria-controls': 'psv-info', 'aria-expanded': 'false', title: `About ${about.title}` }, '?');
          on(q, 'click', () => openInfo(infoFam === fam ? null : fam));
          infoButtons.push([fam, q]);
          label.append(q);
        }
        group.append(label);
      }
      const b = el('button', { type: 'button', id: `psv-c-${key}-${item.id}`, class: 'psv-btn psv-chip', 'aria-pressed': 'false' }, item.name);
      on(b, 'click', () => set({ [key]: item.id }));
      group.append(b);
      return [item.id, b];
    });
    updaters.push((st) => { for (const [id, b] of buttons) b.setAttribute('aria-pressed', String(st[key] === id)); });
    return el('div', { class: 'psv-row' }, el('div', { class: 'psv-line' }, el('span', { id: labelId, class: 'psv-label' }, s.name)), group);
  }

  function selectRow(key, s) {
    const id = `psv-c-${key}`;
    const select = el('select', { id });
    for (const item of s.list) select.append(el('option', { value: item.id }, item.name));
    on(select, 'change', () => set({ [key]: select.value }));
    updaters.push((st) => { if (select.value !== st[key]) select.value = st[key]; });
    return el('div', { class: 'psv-row' }, el('div', { class: 'psv-line' }, el('label', { for: id, class: 'psv-label' }, s.name)), el('span', { class: 'psv-select' }, select));
  }

  function sliderRow(key, s) {
    const id = `psv-c-${key}`;
    const step = sliderStep(key);
    const input = el('input', { id, type: 'range', class: 'psv-range', min: s.min, max: s.max, step });
    const out = el('output', { id: `psv-v-${key}`, class: 'psv-val', for: id, 'aria-hidden': 'true' });
    on(input, 'input', () => set({ [key]: Number(input.value) }));
    updaters.push((st) => {
      const v = st[key];
      if (doc.activeElement !== input || Math.abs(Number(input.value) - v) > step / 2) input.value = String(v);
      const text = formatValue(key, v);
      out.textContent = text;
      input.setAttribute('aria-valuetext', text);
      input.style.setProperty('--p', `${(((v - s.min) / (s.max - s.min)) * 100).toFixed(1)}%`);
    });
    // The value carries its unit, so a unit in the name ("Show period (s)") is dropped.
    const name = s.name.replace(/\s*\([^)]*\)\s*$/, '');
    return el('div', { class: 'psv-row' }, el('div', { class: 'psv-line' }, el('label', { for: id, class: 'psv-label' }, name), out), input);
  }

  function switchButton(key, label, onClick) {
    const b = el('button', { type: 'button', id: `psv-c-${key}`, class: 'psv-btn psv-switch', role: 'switch', 'aria-checked': 'false' },
      el('span', {}, label), el('span', { class: 'psv-track', 'aria-hidden': 'true' }));
    on(b, 'click', onClick);
    return b;
  }

  function insideRow() {
    const b = el('button', { type: 'button', id: 'psv-c-inside', class: 'psv-btn psv-wide' });
    on(b, 'click', () => set({ inside: store.get().inside ? 0 : 1 }));
    updaters.push((st) => { b.textContent = st.inside ? 'Come out of the lamp' : 'Go inside the lamp'; });
    return el('div', { class: 'psv-row' }, b);
  }

  function soundRow() {
    const b = switchButton('sound', SCHEMA.sound.name, () => actions.sound(store.get().sound !== 1));
    const status = el('p', { id: 'psv-mic-status', class: 'psv-status', 'aria-live': 'polite' });
    b.setAttribute('aria-describedby', status.id);
    updaters.push((st) => {
      b.setAttribute('aria-checked', String(st.sound === 1));
      // The state the entry point reports wins; with sound off and no report, say "off".
      const state = st.sound === 1 || mic !== 'on' ? mic : 'off';
      status.dataset.state = state;
      status.textContent = micText(state);
    });
    return el('div', { class: 'psv-row' }, b, status);
  }

  function showRow() {
    const b = switchButton('show', SCHEMA.show.name, () => set({ show: store.get().show ? 0 : 1 }));
    const note = el('p', { id: 'psv-show-note', class: 'psv-note' });
    b.setAttribute('aria-describedby', note.id);
    updaters.push((st) => {
      b.setAttribute('aria-checked', String(st.show === 1));
      note.textContent = `A new solid, preset, colours and view every ${formatValue('period', st.period)}. Using the lamp pauses it; it carries on when left alone.`;
    });
    return el('div', { class: 'psv-row' }, b, note);
  }

  function control(key) {
    const s = SCHEMA[key];
    if (!s) return null;
    if (key === 'inside') return insideRow();
    if (key === 'sound') return soundRow();
    if (key === 'show') return showRow();
    if (s.kind === 'list') return CHIPS.includes(key) ? chipRow(key, s) : selectRow(key, s);
    if (s.kind === 'switch') {
      const b = switchButton(key, s.name, () => set({ [key]: store.get()[key] ? 0 : 1 }));
      updaters.push((st) => b.setAttribute('aria-checked', String(st[key] === 1)));
      return el('div', { class: 'psv-row' }, b);
    }
    return sliderRow(key, s);
  }

  const placed = new Set([...NOT_IN_PANEL, ...LAYOUT.flatMap((g) => g.keys)]);
  const extra = Object.keys(SCHEMA).filter((k) => !placed.has(k));
  const groups = extra.length ? [...LAYOUT, { id: 'more', title: 'More', keys: extra }] : LAYOUT;
  for (const g of groups) {
    const h = el('h2', { id: `psv-h-${g.id}`, class: 'psv-h' }, g.title);
    const group = el('div', { class: 'psv-group', role: 'group', 'aria-labelledby': h.id }, h);
    let sliders = null; // consecutive sliders share a box, two columns on a phone
    for (const key of g.keys) {
      const row = control(key);
      if (!row) continue;
      const isSlider = (SCHEMA[key].kind === 'number' || SCHEMA[key].kind === 'int');
      if (isSlider) {
        if (!sliders) group.append((sliders = el('div', { class: 'psv-sliders' })));
        sliders.append(row);
      } else {
        sliders = null;
        group.append(row);
      }
    }
    panel.append(group);
  }
  const aStill = el('button', { type: 'button', id: 'psv-a-still', class: 'psv-btn', title: 'Save the picture as a PNG (S)' }, 'Save PNG');
  const aLink = el('button', { type: 'button', id: 'psv-a-link', class: 'psv-btn', title: 'Copy the link to this look (C)' }, 'Copy link');
  on(aStill, 'click', () => actions.still());
  on(aLink, 'click', () => actions.copyLink());
  const hKeep = el('h2', { id: 'psv-h-keep', class: 'psv-h' }, 'Keep it');
  panel.append(el('div', { class: 'psv-group', role: 'group', 'aria-labelledby': hKeep.id }, hKeep, el('div', { class: 'psv-row psv-pair' }, aStill, aLink)));

  // ---- the help card ----
  const helpClose = el('button', { type: 'button', id: 'psv-help-close', class: 'psv-btn', 'aria-label': 'Close' }, 'Close');
  const keyList = el('dl', { class: 'psv-keys' });
  for (const s of SHORTCUTS) {
    const dt = el('dt');
    s.keys.forEach((k, i) => {
      if (i) dt.append(' ');
      dt.append(el('kbd', {}, k));
    });
    keyList.append(dt, el('dd', {}, s.what));
  }
  const gestureList = el('dl', { class: 'psv-keys' });
  for (const [what, does, cls] of GESTURES) gestureList.append(el('dt', { class: cls }, what), el('dd', { class: cls }, does));
  const help = el('div', { id: 'psv-help', class: 'psv-help', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'psv-help-title' },
    el('div', { class: 'psv-help-top' }, el('h2', { id: 'psv-help-title' }, 'Keys and gestures'), helpClose),
    el('h3', { class: 'psv-h' }, 'On the picture'), gestureList,
    el('div', { class: 'psv-keysec' }, el('h3', { class: 'psv-h' }, 'Keys'), keyList),
    el('p', { class: 'psv-note' }, 'Sound mode uses the microphone only to drive the LEDs: nothing is recorded, stored or sent.'));

  // ---- a family's card, filled when it opens ----
  const infoClose = el('button', { type: 'button', id: 'psv-info-close', class: 'psv-btn', 'aria-label': 'Close' }, 'Close');
  const infoTitle = el('h2', { id: 'psv-info-title' });
  const infoBody = el('div', { class: 'psv-info-body' });
  const info = el('div', { id: 'psv-info', class: 'psv-help psv-info', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'psv-info-title' },
    el('div', { class: 'psv-help-top' }, infoTitle, infoClose), infoBody);
  function fillInfo(fam) {
    const a = ABOUT[fam];
    infoTitle.textContent = a.title;
    infoBody.replaceChildren();
    for (const p of a.text) infoBody.append(el('p', { class: 'psv-note' }, p));
    infoBody.append(el('h3', { class: 'psv-h' }, 'In this viewer'));
    const list = el('ul', { class: 'psv-members' });
    for (const item of SCHEMA.solid.list) {
      const m = a.members[item.id];
      if (m) list.append(el('li', {}, el('b', {}, item.name), ` — ${m.faces}${m.note ? `, ${m.note}` : ''}.`));
    }
    infoBody.append(list);
  }

  // ---- the notice ----
  const note = el('div', { id: 'psv-notice', class: 'psv-notice', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });

  root.append(style, title, bar, panel, help, info, note);

  // ---- state into the DOM ----
  function canvas() {
    return doc.getElementById(IDS.canvas);
  }
  function layout() {
    bar.hidden = !shown;
    title.hidden = !shown;
    panel.hidden = !shown || folded;
    help.hidden = !shown || !helpOpen;
    info.hidden = !shown || !infoFam;
    for (const [fam, q] of infoButtons) q.setAttribute('aria-expanded', String(shown && infoFam === fam));
    bPanel.setAttribute('aria-expanded', String(!folded));
    bHelp.setAttribute('aria-expanded', String(helpOpen));
    root.setAttribute('data-psv-ui', shown ? 'shown' : 'hidden');
    moreBelow();
  }
  function render(st) {
    for (const u of updaters) u(st);
    bFull.textContent = full ? 'Exit full screen' : 'Full screen';
    bFull.setAttribute('aria-pressed', String(full));
    layout();
  }

  // ---- the notice ----
  let noteTimer = 0;
  let clearTimer = 0;
  function notice(text) {
    const t = String(text ?? '').trim();
    win.clearTimeout(noteTimer);
    win.clearTimeout(clearTimer);
    if (!t) {
      note.classList.remove('psv-on');
      note.textContent = '';
      return;
    }
    note.textContent = t;
    note.classList.add('psv-on');
    noteTimer = win.setTimeout(() => {
      note.classList.remove('psv-on');
      clearTimer = win.setTimeout(() => { note.textContent = ''; }, 700);
    }, Math.min(7000, 2600 + 40 * t.length));
  }

  // ---- the cursor, while hidden ----
  let cursorTimer = 0;
  const html = doc.documentElement;
  function armCursor() {
    win.clearTimeout(cursorTimer);
    html.classList.remove('psv-nocursor');
    if (!shown) cursorTimer = win.setTimeout(() => html.classList.add('psv-nocursor'), CURSOR_IDLE_MS);
  }
  on(doc, 'pointermove', () => { if (!shown || html.classList.contains('psv-nocursor')) armCursor(); }, { passive: true });

  // ---- a single click or tap on the picture while hidden: say again how to come back ----
  const coarse = () => Boolean(win.matchMedia && win.matchMedia('(pointer: coarse)').matches);
  const cv = canvas();
  if (cv) {
    let down = null;
    on(cv, 'pointerdown', (e) => { down = [e.clientX, e.clientY]; }, { passive: true });
    on(cv, 'click', (e) => {
      if (shown || !down || note.classList.contains('psv-on')) return;
      if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return; // the end of a drag
      notice(hiddenNotice(coarse()));
    });
  }

  // ---- the panel shows that it scrolls: a fade at the bottom while there is more ----
  function moreBelow() {
    const more = !panel.hidden && panel.scrollHeight - panel.scrollTop - panel.clientHeight > 4;
    panel.classList.toggle('psv-more', more);
  }
  on(panel, 'scroll', moreBelow, { passive: true });
  on(win, 'resize', moreBelow);

  // ---- hiding and showing ----
  function setShown(next) {
    if (next === shown) return;
    shown = next;
    if (!shown) {
      helpOpen = false;
      infoFam = null;
      // Focus leaves with the controls: give it to the picture, which takes the view's keys.
      // (WebKit does not focus a clicked button, so the body counts as "nowhere" too.)
      const a = doc.activeElement;
      if (!a || a === doc.body || root.contains(a)) canvas()?.focus({ preventScroll: true });
      const coarse = Boolean(win.matchMedia && win.matchMedia('(pointer: coarse)').matches);
      notice(hiddenNotice(coarse));
    } else if (/^Controls hidden/.test(note.textContent)) {
      notice('');
    }
    armCursor();
  }

  function openHelp(open) {
    if (open === helpOpen) return;
    helpOpen = open;
    if (open) infoFam = null;
    layout();
    if (open) {
      helpReturn = doc.activeElement;
      helpClose.focus({ preventScroll: true });
    } else if (help.contains(doc.activeElement) || doc.activeElement === doc.body) {
      const back = helpReturn && helpReturn.isConnected && helpReturn !== doc.body ? helpReturn : bHelp;
      back.focus({ preventScroll: true });
    }
  }

  /** Opens the card of family fam, or closes the card with null. Focus goes to its Close
   * button, and back to the (?) that opened it when it closes. */
  function openInfo(fam) {
    if (fam === infoFam) return;
    const was = infoFam;
    if (fam) {
      if (!was) infoReturn = doc.activeElement;
      fillInfo(fam);
      helpOpen = false;
    }
    infoFam = fam;
    layout();
    if (fam) {
      infoClose.focus({ preventScroll: true });
    } else if (info.contains(doc.activeElement) || doc.activeElement === doc.body) {
      const own = infoButtons.find(([f]) => f === was);
      const back = infoReturn && infoReturn.isConnected && infoReturn !== doc.body ? infoReturn : own && own[1];
      if (back) back.focus({ preventScroll: true });
    }
  }

  // ---- events ----
  on(bPanel, 'click', () => {
    folded = !folded;
    layout();
  });
  on(bFull, 'click', () => actions.fullscreen());
  on(bHide, 'click', () => set({ ui: 0 }));
  on(bHelp, 'click', () => openHelp(!helpOpen));
  on(helpClose, 'click', () => openHelp(false));
  on(infoClose, 'click', () => openInfo(null));
  // A focused slider or list box keeps its arrow keys: they must not also turn the view.
  on(root, 'keydown', (e) => { if (keepsNavKey(e.target, e.key)) e.stopPropagation(); });
  on(doc, 'keydown', (e) => {
    if (e.defaultPrevented || ownsKeys(e.target)) return;
    const st = store.get();
    const a = keyAction(e, st);
    if (!a) return;
    if (a.ui === 'escape') {
      if (helpOpen && shown) openHelp(false);
      else if (infoFam && shown) openInfo(null);
      else if (!shown) set({ ui: 1 });
      else return;
    } else if (a.ui === 'help') {
      if (!shown) set({ ui: 1 });
      openHelp(!helpOpen || !shown);
    } else if (a.set) {
      set(a.set);
      if (a.say && (folded || !shown || 'show' in a.set)) notice(a.say);
    } else if (a.action === 'sound') {
      actions.sound(st.sound !== 1);
    } else if (a.action) {
      actions[a.action]();
    }
    e.preventDefault();
  });

  const unsubscribe = store.subscribe((st, changed) => {
    if (changed.includes('ui')) setShown(st.ui === 1);
    render(st);
  });

  render(store.get());
  if (!shown) {
    notice(hiddenNotice(Boolean(win.matchMedia && win.matchMedia('(pointer: coarse)').matches)));
    armCursor();
  }

  return {
    notice,
    setMic(state) {
      mic = String(state || 'off');
      render(store.get());
      if (MIC_NOTICE[mic]) notice(MIC_NOTICE[mic]);
    },
    setFullscreen(next) {
      full = Boolean(next);
      render(store.get());
    },
    dispose() {
      unsubscribe();
      for (const off of listeners.splice(0)) off();
      win.clearTimeout(noteTimer);
      win.clearTimeout(clearTimer);
      win.clearTimeout(cursorTimer);
      html.classList.remove('psv-nocursor');
      for (const e of [style, title, bar, panel, help, info, note]) e.remove();
      root.removeAttribute('data-psv-ui');
    },
  };
}
