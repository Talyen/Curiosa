/**
 * Whether this build's effects have been drawn once on this device. The browser keeps the graphics programs it
 * builds, so the rehearsal in components/Rehearsal.tsx only has to run on the first visit to each build.
 */
const KEY = 'curiosa.rehearsed';
const build = () => `${import.meta.url} ${navigator.userAgent}`;

function rehearsedBefore() {
  try {
    return localStorage.getItem(KEY) === build();
  } catch {
    return false;
  }
}

let running = !rehearsedBefore();
/** Something had to be built, so more of it probably does. */
let stalled = false;
/** The player is waiting at the table. */
let wanted = false;
let waiting: (() => void)[] = [];
const listeners = new Set<() => void>();

export const isRehearsing = () => running;
export const isWanted = () => wanted;
export const onRehearsalChange = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/** `whole` when every effect was drawn, so the next visit can go without. */
export function endRehearsal(whole: boolean) {
  if (!running) return;
  running = false;
  if (whole) {
    try {
      localStorage.setItem(KEY, build());
    } catch {
      // Private browsing may disable storage. The next visit rehearses again.
    }
  }
  listeners.forEach((listener) => listener());
  waiting.forEach((go) => go());
  waiting = [];
}

/** Reports each scene. A player who is waiting goes straight in once a scene shows the effects are already there. */
export function sceneOver(smooth: boolean) {
  if (!smooth) stalled = true;
  if (wanted && !stalled) endRehearsal(false);
}

/** Waits for a rehearsal that has something to build, but no longer than `limit`. The next visit does the rest. */
export function rehearsalOver(limit: number): Promise<void> {
  if (!running) return Promise.resolve();
  wanted = true;
  listeners.forEach((listener) => listener());
  window.setTimeout(() => endRehearsal(false), limit);
  return new Promise((r) => { waiting.push(r); });
}
