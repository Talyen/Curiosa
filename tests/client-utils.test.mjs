import assert from 'node:assert/strict';
import test from 'node:test';
import { installFoucGuard } from '../src/foucGuard.ts';
import { fitSmallScreens } from '../src/viewport.ts';

function stubGlobals(t, entries) {
  for (const [name, value] of Object.entries(entries)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => {
      if (before) Object.defineProperty(globalThis, name, before);
      else delete globalThis[name];
    });
  }
}

test('away tracks hidden tabs unconditionally and blurred windows only when muted in background', async (t) => {
  const listeners = new Map();
  const add = (target) => (type, fn) => listeners.set(`${target}:${type}`, fn);
  const doc = { hidden: false, hasFocus: () => true, addEventListener: add('doc') };
  const win = { addEventListener: add('win') };
  stubGlobals(t, { document: doc, window: win });

  const { isAway, onAwayChange, setMuteInBackground } = await import('../src/away.ts');
  let changes = 0;
  onAwayChange(() => changes++);

  assert.equal(isAway(), false);
  listeners.get('win:blur')();
  assert.equal(isAway(), false, 'background window stays audible until requested');
  setMuteInBackground(true);
  assert.equal(isAway(), true);
  listeners.get('win:focus')();
  assert.equal(isAway(), false);
  doc.hidden = true;
  listeners.get('doc:visibilitychange')();
  assert.equal(isAway(), true);
  assert.ok(changes >= 4);
});

test('foucGuard reports unloaded mounted images and ignores loaded, disconnected, or rehearsal images', (t) => {
  class FakeElement {
    constructor(attrs = {}) {
      Object.assign(this, attrs);
    }
    getAttribute(name) { return this[name] ?? null; }
    closest(sel) { return sel === '.rehearsal' && this.inRehearsal ? this : null; }
    querySelectorAll() { return []; }
  }
  class FakeImage extends FakeElement {}
  let observeCallback;
  const frames = [];
  const errors = [];
  stubGlobals(t, {
    Node: FakeElement,
    Element: FakeElement,
    HTMLImageElement: FakeImage,
    MutationObserver: class {
      constructor(cb) { observeCallback = cb; }
      observe() {}
    },
    requestAnimationFrame: (cb) => frames.push(cb),
  });
  const origError = console.error;
  console.error = (msg) => errors.push(msg);
  t.after(() => { console.error = origError; });

  installFoucGuard(new FakeElement());
  const unloaded = new FakeImage({ src: '/art/foe.webp', className: 'monster', isConnected: true, complete: false, naturalWidth: 0 });
  const loaded = new FakeImage({ src: '/art/ok.webp', isConnected: true, complete: true, naturalWidth: 64 });
  const rehearsal = new FakeImage({ src: '/art/pre.webp', isConnected: true, complete: false, naturalWidth: 0, inRehearsal: true });
  const gone = new FakeImage({ src: '/art/gone.webp', isConnected: false, complete: false, naturalWidth: 0 });
  observeCallback([{ addedNodes: [unloaded, loaded, rehearsal, gone] }]);
  for (const fn of frames) fn();

  assert.equal(errors.length, 1);
  assert.match(errors[0], /\/art\/foe\.webp/);
});

test('fitSmallScreens scales cramped viewports and skips resizing while typing in an input', (t) => {
  class FakeInput {}
  class FakeTextarea {}
  const tag = { content: 'width=device-width, initial-scale=1.0, viewport-fit=cover' };
  const view = { width: 320, scale: 1 };
  const docEl = { clientWidth: 320, clientHeight: 540 };
  const doc = { activeElement: null, documentElement: docEl, querySelector: () => tag, addEventListener() {} };
  let onResize;
  const win = { visualViewport: view, addEventListener: (type, fn) => { if (type === 'resize') onResize = fn; }, setTimeout: (fn) => fn() };
  stubGlobals(t, { HTMLInputElement: FakeInput, HTMLTextAreaElement: FakeTextarea, document: doc, window: win });

  fitSmallScreens();
  assert.match(tag.content, /^width=360, initial-scale=0\.8889,/);

  docEl.clientWidth = 390;
  docEl.clientHeight = 844;
  view.width = 390;
  onResize();
  assert.equal(tag.content, 'width=device-width, initial-scale=1.0, viewport-fit=cover');

  doc.activeElement = new FakeInput();
  docEl.clientWidth = 320;
  docEl.clientHeight = 400;
  view.width = 320;
  onResize();
  assert.equal(tag.content, 'width=device-width, initial-scale=1.0, viewport-fit=cover', 'keyboard open does not rescale');
});
