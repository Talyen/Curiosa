import test from 'node:test';
import assert from 'node:assert/strict';
import { cardContacts } from '../src/cardAudio.ts';

test('one sweep can lift cards and reach the limit without stacking identical attacks', () => {
  const contact = cardContacts();
  assert.equal(contact('lift', undefined), false);
  const sweep = Array.from({ length: 8 }, (_, i) => contact(i < 5 ? 'lift' : 'refuse', 0));
  assert.deepEqual(sweep, [true, false, false, false, false, true, false, false]);
  assert.ok(contact('lower', 0.01));
  assert.ok(contact('lift', 0.03));
  assert.equal(contact('refuse', 0.08), false);
  assert.ok(contact('refuse', 0.095));
});

test('a continuous drag still ticks as it moves', () => {
  const contact = cardContacts();
  assert.deepEqual([0, 0.013, 0.026, 0.039, 0.052, 0.065, 0.078].map(t => contact('slip', t)),
    [true, false, false, true, false, false, true]);
});
