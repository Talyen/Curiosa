// A clock scripts/perf.mjs turns by hand, so a motion check draws the same frames on any machine, busy or not.
// It stands in for the page's timers, frames and animations. Each step is one sixtieth of a second to the game,
// however long it really took. Images, fonts and sound still arrive in their own time.

/** Runs in the page before anything else does. */
export const STEPPER = `(() => {
  const FRAME = 1000 / 60;
  const realFrame = window.requestAnimationFrame.bind(window);
  const port = new MessageChannel();
  const turns = [];
  port.port1.onmessage = () => turns.shift()?.();
  /** Lets everything already queued, React's own work included, run first. */
  const turn = () => new Promise((r) => { turns.push(r); port.port2.postMessage(0); });

  let now = 0;
  let id = 0;
  const timers = new Map();
  let frames = new Map();
  performance.now = () => now;
  // The same deal every time.
  let luck = 20261227;
  Math.random = () => (luck = luck * 48271 % 2147483647) / 2147483647;
  const later = (act, delay, every, rest) => {
    const wait = Math.max(0, Number(delay) || 0);
    timers.set(++id, { act: typeof act === 'function' ? () => act(...rest) : () => {}, due: now + wait, every: every ? Math.max(4, wait) : 0 });
    return id;
  };
  window.setTimeout = (act, delay, ...rest) => later(act, delay, false, rest);
  window.setInterval = (act, delay, ...rest) => later(act, delay, true, rest);
  window.clearTimeout = window.clearInterval = (timer) => { timers.delete(timer); };
  window.requestAnimationFrame = (act) => { frames.set(++id, act); return id; };
  window.cancelAnimationFrame = (frame) => { frames.delete(frame); };
  window.requestIdleCallback = (act) => later(() => act({ didTimeout: false, timeRemaining: () => 10 }), 1, false, []);
  window.cancelIdleCallback = window.clearTimeout;

  /** Animations this clock moves, by where each has got to. The browser sees them as paused. */
  const held = new Map();
  /** Where one has been put, by the game or by this clock. The browser's own count runs on while a busy machine catches up. */
  const put = new WeakMap();
  // Where the game puts one is where it goes on from. A hurried count does this to keep its place.
  const time = Object.getOwnPropertyDescriptor(Animation.prototype, 'currentTime');
  const place = (a, at) => time.set.call(a, at);
  Object.defineProperty(Animation.prototype, 'currentTime', { ...time, set(at) { place(this, at); put.set(this, Number(at)); if (held.has(this)) held.set(this, Number(at)); } });
  const moveAnimations = () => {
    let ended = false;
    const seen = new Set();
    // Asking after an animation makes the browser work out every style again if another has just been moved. So ask
    // after all of them first, then move them. Taking turns made most of the work on a busy screen.
    const moves = [];
    for (const a of document.getAnimations()) {
      // Some follow a scroll position, not the time.
      if (a.timeline !== document.timeline) continue;
      seen.add(a);
      const state = a.playState;
      if (!held.has(a)) {
        // One the game itself paused stays put until it plays.
        if (state !== 'running') continue;
        // A new one starts from the beginning, however long this machine took to get here.
        moves.push(() => { a.pause(); held.set(a, put.get(a) ?? 0); place(a, held.get(a)); });
        continue;
      }
      if (state !== 'paused') { put.set(a, held.get(a)); held.delete(a); continue; }
      const at = held.get(a) + FRAME * a.playbackRate;
      const end = Number(a.effect?.getComputedTiming().endTime ?? Infinity);
      moves.push(at >= end || at < 0
        ? () => { held.delete(a); put.delete(a); a.finish(); ended = true; }
        : () => { held.set(a, at); place(a, at); });
    }
    for (const move of moves) move();
    for (const a of held.keys()) if (!seen.has(a)) held.delete(a);
    return ended;
  };

  const step = async () => {
    const until = now + FRAME;
    for (;;) {
      let next = null;
      for (const [key, t] of timers) if (t.due <= until && (!next || t.due < next[1].due)) next = [key, t];
      if (!next) break;
      const [key, t] = next;
      now = Math.max(now, t.due);
      if (t.every) t.due += t.every;
      else timers.delete(key);
      try { t.act(); } catch (error) { reportError(error); }
      await turn();
    }
    now = until;
    // Endings are announced on the browser's own next frame, so wait for it before going on.
    if (moveAnimations()) await new Promise((r) => realFrame(r));
    await turn();
    const due = frames;
    frames = new Map();
    for (const act of due.values()) try { act(now); } catch (error) { reportError(error); }
    await turn();
  };
  window.__steps = async (count) => { for (let i = 0; i < count; i++) await step(); };
  window.__moving = (a) => held.has(a);
})()`;
