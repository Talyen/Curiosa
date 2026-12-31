import assert from 'node:assert/strict';
import test from 'node:test';
import { stable } from '../scripts/layout-page.mjs';

/** A page that draws a frame every `ms`, with one button where `x` puts it on each, and what is animating then. */
function page(t, ms, x, animations = () => []) {
  let now = 0, frame = 0;
  const button = { getBoundingClientRect: () => ({ x: x(frame), y: 0, width: 10, height: 10 }) };
  const fakes = {
    window: {},
    document: { querySelector: () => null, querySelectorAll: () => [button], getAnimations: () => animations(frame), fonts: { status: 'loaded' } },
    performance: { now: () => now },
    requestAnimationFrame: (draw) => { now += ms; frame++; queueMicrotask(draw); },
  };
  for (const [name, value] of Object.entries(fakes)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => { if (before) Object.defineProperty(globalThis, name, before); else delete globalThis[name]; });
  }
  return () => now;
}

test('a screen that comes to rest passes however slowly it is drawn', async (t) => {
  page(t, 1100, (frame) => Math.min(frame, 3));
  assert.equal(await stable(), true);
});

test('a layout that keeps moving still fails, promptly where frames are quick', async (t) => {
  const now = page(t, 16, (frame) => frame);
  await assert.rejects(stable(), /never settled in \d+ frames/);
  assert.ok(now() < 3100);
});

test('a layout that keeps moving on a slow machine fails before Chrome gives up on the question', async (t) => {
  const now = page(t, 1100, (frame) => frame);
  await assert.rejects(stable(), /never settled/);
  assert.ok(now() < 30000);
});

test('a card still on its way into the hand is waited for, though it is drawn in one place', async (t) => {
  const glide = (endTime) => ({ playState: 'running', effect: {
    getComputedTiming: () => ({ endTime }), getKeyframes: () => [{ translate: '40px' }], target: { closest: () => ({}) } } });
  const now = page(t, 100, () => 0, (frame) => [glide(Infinity), ...(frame < 8 ? [glide(300)] : [])]);
  assert.equal(await stable(), true);
  assert.ok(now() >= 900, `passed after ${now()}ms, before the card had landed`);
});
