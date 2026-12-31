import assert from 'node:assert/strict';
import test from 'node:test';
import { actionOn, buttonName, DEFAULT_BUTTONS, DEFAULT_KEYS, isKey, readBindings, rebind, setBindings, usableButton, usableKey } from '../src/bindings.ts';

const sorted = (bound) => new Set(Object.values(bound));

test('a key given to one action is swapped with the one that had it', () => {
  const next = rebind(DEFAULT_KEYS, 'discard', 's');
  assert.equal(next.discard, 's');
  assert.equal(next.sort, 'd');
  assert.deepEqual(sorted(next), sorted(DEFAULT_KEYS));
  assert.deepEqual(rebind(DEFAULT_KEYS, 'sort', 's'), DEFAULT_KEYS);
});

test('keys the menus and the browser need can’t be given away', () => {
  for (const key of ['ArrowUp', 'Escape', 'Tab', 'Shift', 'F5', '1', '9', 'Dead', undefined]) assert.equal(usableKey(key), null, String(key));
  assert.equal(usableKey('Q'), 'q');
  assert.equal(usableKey(' '), ' ');
  assert.equal(usableButton(12), null);
  assert.equal(usableButton(1.5), null);
});

test('saved controls that make no sense still leave every action its own key', () => {
  assert.deepEqual(readBindings(DEFAULT_KEYS, undefined, usableKey), DEFAULT_KEYS);
  for (const saved of [{ play: 'd' }, { play: 'q', discard: 'q', sort: 7 }, { mute: 'Escape', deck: 'Enter' }, 'nonsense']) {
    const read = readBindings(DEFAULT_KEYS, saved, usableKey);
    assert.equal(new Set(Object.values(read)).size, Object.keys(DEFAULT_KEYS).length, JSON.stringify(saved));
    assert.ok(Object.values(read).every((key) => usableKey(key) === key));
  }
  assert.equal(readBindings(DEFAULT_KEYS, { play: 'd' }, usableKey).play, 'd');
  const all = rebind(DEFAULT_BUTTONS, 'select', 1);
  assert.deepEqual(readBindings(DEFAULT_BUTTONS, all, usableButton), all);
});

test('a new key takes over, and Enter in a dialog stays with what is focused', () => {
  const event = (key, dialog = false) => ({ key, target: { closest: (s) => (dialog && s === 'dialog' ? {} : null) }, preventDefault() {} });
  globalThis.document = { documentElement: { dataset: {} } };
  try {
    setBindings(rebind(DEFAULT_KEYS, 'discard', 'q'), rebind(DEFAULT_BUTTONS, 'play', 3));
    assert.ok(isKey(event('Q'), 'discard'));
    assert.ok(!isKey(event('d'), 'discard'));
    assert.ok(isKey(event('Enter'), 'play'));
    assert.ok(!isKey(event('Enter', true), 'play'));
    assert.equal(actionOn(3), 'play');
    assert.equal(actionOn(2), 'discard');
  } finally {
    setBindings(DEFAULT_KEYS, DEFAULT_BUTTONS);
    delete globalThis.document;
  }
});

test('buttons are called what is printed on the controller', () => {
  const pad = (id, mapping = 'standard') => ({ id, mapping });
  assert.equal(buttonName(0, pad('Xbox 360 Controller (XInput STANDARD GAMEPAD)')), 'A');
  assert.equal(buttonName(0, pad('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')), 'Cross');
  assert.equal(buttonName(0, pad('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)')), 'B');
  assert.equal(buttonName(0, pad('Unknown pad', '')), 'Button 1');
});
