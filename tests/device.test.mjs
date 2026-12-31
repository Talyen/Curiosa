import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

/** Loads the device module as the app would, over a page's storage and the app's own copy of it. */
async function openApp(page, copy) {
  const plugin = `export const Preferences = {
    keys: async () => ({ keys: [...copy.keys()] }),
    get: async ({ key }) => ({ value: copy.get(key) ?? null }),
    set: async ({ key, value }) => void copy.set(key, value),
    remove: async ({ key }) => void copy.delete(key),
  }; export const Haptics = {}; const copy = globalThis.appCopy;`;
  globalThis.appCopy = copy;
  globalThis.Capacitor = { isNativePlatform: () => true };
  const storage = Object.create({
    getItem: (key) => storage[key] ?? null,
    setItem: (key, value) => { storage[key] = value; },
    removeItem: (key) => { delete storage[key]; },
  });
  Object.assign(storage, page);
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  const tag = Math.random();
  const hooks = registerHooks({
    resolve: (name, context, next) => name.startsWith('@capacitor/')
      ? { url: `data:text/javascript,${encodeURIComponent(plugin)}//${tag}`, shortCircuit: true } : next(name, context),
  });
  const device = await import(`../src/device.ts?${tag}`);
  await device.readyDevice();
  return {
    device,
    storage,
    close: () => {
      hooks.deregister();
      delete globalThis.Capacitor;
      delete globalThis.appCopy;
      if (before) Object.defineProperty(globalThis, 'localStorage', before);
      else delete globalThis.localStorage;
    },
  };
}

test('the app brings saves back after iOS clears the page', async (t) => {
  const copy = new Map([['curiosa.profile', 'P'], ['curiosa.run', 'R'], ['other', 'X']]);
  const { storage, close } = await openApp({}, copy);
  t.after(close);
  assert.deepEqual({ ...storage }, { 'curiosa.profile': 'P', 'curiosa.run': 'R' });
});

test('saves left behind by a restore that was cut short still come back', async (t) => {
  const copy = new Map([['curiosa.preferences', 'old'], ['curiosa.profile', 'P'], ['curiosa.run', 'R']]);
  const { storage, close } = await openApp({ 'curiosa.preferences': 'new' }, copy);
  t.after(close);
  const whole = { 'curiosa.preferences': 'new', 'curiosa.profile': 'P', 'curiosa.run': 'R' };
  assert.deepEqual({ ...storage }, whole);
  assert.deepEqual(Object.fromEntries(copy), whole);
});

test('an ended run never comes back from an old copy', async (t) => {
  const copy = new Map([['curiosa.profile', 'old'], ['curiosa.run', 'ended']]);
  const { storage, close } = await openApp({ 'curiosa.profile': 'new' }, copy);
  t.after(close);
  assert.deepEqual({ ...storage }, { 'curiosa.profile': 'new' });
  assert.deepEqual([...copy], [['curiosa.profile', 'new']]);
});

test('the app copies each save as it is made, but not the log', async (t) => {
  const copy = new Map();
  const { device, storage, close } = await openApp({}, copy);
  t.after(close);
  device.keep('curiosa.run', 'R');
  device.keep('curiosa.sandbox.run', 'D');
  device.keep('curiosa.log', 'L');
  device.forget('curiosa.sandbox.run');
  assert.deepEqual([...copy], [['curiosa.run', 'R']]);
  assert.deepEqual({ ...storage }, { 'curiosa.run': 'R', 'curiosa.log': 'L' });
});
