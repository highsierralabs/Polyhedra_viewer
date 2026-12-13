// strip: the fixture controls. Owner: T00 (plans/T00-foundation.md, M3). Not the product
// (T05 writes src/ui): a bare row of buttons with every member of the contract's UI.
// One button a list key (it steps to the next id), one a switch (it toggles), one a
// number (it steps up by a tenth of its range, wrapping), and the four actions. Every
// change goes through store.set(patch, 'ui'); the labels follow the store. With ui = 0
// the row is hidden (root.hidden); the H key toggles it.
//
// USAGE:  import { createUI } from '../fixtures/strip.js';
//         const ui = createUI(root, store, { fullscreen, still, copyLink, sound });
//         ui.notice(text), ui.setMic(state), ui.setFullscreen(on), ui.dispose()

import { SCHEMA } from '../../src/contracts.js';

export function createUI(root, store, actions) {
  const doc = root.ownerDocument;
  const bar = doc.createElement('div');
  bar.setAttribute('style', 'position:absolute;left:4px;right:4px;bottom:4px;display:flex;flex-wrap:wrap;gap:3px;font:11px monospace');
  const note = doc.createElement('div');
  note.setAttribute('role', 'status');
  note.setAttribute('style', 'position:absolute;left:4px;top:4px;color:#ccc;font:12px monospace');
  const buttons = new Map();
  const button = (label, onClick) => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.setAttribute('style', 'background:#111a;color:#ddd;border:1px solid #444;padding:2px 5px;font:inherit');
    b.addEventListener('click', onClick);
    bar.appendChild(b);
    return b;
  };
  for (const [key, s] of Object.entries(SCHEMA)) {
    if (key === 'sound') continue;
    const b = button(key, () => {
      const v = store.get()[key];
      if (s.kind === 'list') {
        const i = s.list.findIndex((x) => x.id === v);
        store.set({ [key]: s.list[(i + 1) % s.list.length].id }, 'ui');
      } else if (s.kind === 'switch') store.set({ [key]: v ? 0 : 1 }, 'ui');
      else {
        const step = (s.max - s.min) / 10;
        const next = v + step > s.max + 1e-9 ? s.min : v + step;
        store.set({ [key]: next }, 'ui');
      }
    });
    buttons.set(key, b);
  }
  let mic = 'off';
  let full = false;
  const micButton = button('sound', () => actions.sound(!store.get().sound));
  const fullButton = button('fullscreen', () => actions.fullscreen());
  button('still', () => actions.still());
  button('link', () => actions.copyLink());
  root.appendChild(note);
  root.appendChild(bar);

  const fmt = (v) => (typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(2) : String(v));
  function render(settings) {
    for (const [key, b] of buttons) b.textContent = `${key}:${fmt(settings[key])}`;
    micButton.textContent = `sound:${settings.sound}(${mic})`;
    fullButton.textContent = `fullscreen:${full ? 'on' : 'off'}`;
    root.hidden = settings.ui === 0;
  }
  render(store.get());
  const off = store.subscribe((settings) => render(settings));
  const onKey = (e) => {
    if (e.key === 'h' || e.key === 'H') store.set({ ui: store.get().ui ? 0 : 1 }, 'ui');
  };
  doc.addEventListener('keydown', onKey);
  let timer = null;
  return {
    notice(text) {
      note.textContent = text;
      clearTimeout(timer);
      timer = setTimeout(() => { note.textContent = ''; }, 2500);
    },
    setMic(state) {
      mic = state;
      render(store.get());
    },
    setFullscreen(on) {
      full = Boolean(on);
      render(store.get());
    },
    dispose() {
      off();
      doc.removeEventListener('keydown', onKey);
      clearTimeout(timer);
      bar.remove();
      note.remove();
    },
  };
}
