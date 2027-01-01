/**
 * What the iPhone and iPad app and the desktop window can do that a page can't. In a browser all of this stands idle,
 * and nothing more is downloaded.
 */
import type { Cloud, CloudStore } from './cloud.ts';

type Haptics = typeof import('@capacitor/haptics');
type Preferences = typeof import('@capacitor/preferences')['Preferences'];

interface DesktopWindow {
  quit: () => void;
  isFullscreen: () => Promise<boolean>;
  setFullscreen: (on: boolean) => void;
  /** Returns how to stop hearing. */
  onFullscreen: (hear: (on: boolean) => void) => () => void;
}

const { Capacitor: bridge, curiosaDesktop: desktop } = globalThis as {
  Capacitor?: { isNativePlatform?: () => boolean };
  /** Put there by desktop/preload.cjs. */
  curiosaDesktop?: CloudStore & DesktopWindow;
};

/** Playing as an app from the App Store, not in a browser or the desktop window. */
export const inApp = Boolean(bridge?.isNativePlatform?.());
/** Playing in an app of our own, on a phone or a computer. Only these may make a sound before they are touched. */
export const installed = inApp || Boolean(desktop);

export let touchEngine: Haptics | null = null;
let safe: Preferences | null = null;
let cloud: Cloud | null = null;

/** Saves are kept with the platform as well, so erasing them reaches the player's other devices. */
export const synced = installed;

/** The desktop window goes fullscreen itself. A page's own way out of it is Escape, which the game needs. */
export const desktopWindow: DesktopWindow | undefined = desktop;

/** Only a window of our own can be closed from inside. */
export const quitGame = desktop && (() => {
  cloud?.flush();
  desktop.quit();
});

let hearNews = () => {};
/** Hears when another device has changed the saves while the game is open. */
export function onSavesChanged(hear: () => void) {
  hearNews = hear;
  return () => { hearNews = () => {}; };
}

/** The player erased everything, or put another collection in its place. Say so before saving it. */
export const startedOver = () => cloud?.startedOver();

const OURS = 'curiosa.';
/** A log is long, changes with every move and isn't worth keeping twice. */
const copied = (key: string) => key.startsWith(OURS) && key !== 'curiosa.log';

function put(key: string, value: string) {
  localStorage.setItem(key, value);
  if (safe && copied(key)) safe.set({ key, value }).catch(() => {});
}

function drop(key: string) {
  localStorage.removeItem(key);
  if (safe && copied(key)) safe.remove({ key }).catch(() => {});
}

/** Every save goes through these two, so the app can keep its own copy and the platform another. */
export function keep(key: string, value: string) {
  put(key, value);
  cloud?.touched(key);
}

export function forget(key: string) {
  const had = localStorage.getItem(key) !== null;
  drop(key);
  if (had) cloud?.touched(key);
}

async function openSaves(store: CloudStore) {
  const { openCloud } = await import('./cloud.ts');
  cloud = await openCloud(store, { put, drop }, () => hearNews());
  const flush = () => cloud?.flush();
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  window.addEventListener('pagehide', flush);
}

/** iOS may clear what a page has stored when the phone runs short of room. It clears everything at once, so a profile
 * still in place means the rest are as the player left them. The profile is never forgotten, only cleared. */
async function bringBackSaves(store: Preferences) {
  const mine = Object.keys(localStorage).filter(copied);
  const lost = (await store.keys()).keys.filter((key) => copied(key) && !mine.includes(key));
  const cleared = !mine.length || lost.includes('curiosa.profile');
  // All are read before any is put back, or closing the app halfway would leave a page that looks whole.
  const saves = cleared ? await Promise.all(lost.map(async (key) => ({ key, value: (await store.get({ key })).value }))) : [];
  for (const { key, value } of saves) if (value !== null) localStorage.setItem(key, value);
  await Promise.all([
    ...mine.map((key) => store.set({ key, value: localStorage.getItem(key)! })),
    // The app can be closed before its copy hears of a change, so an ended run could be left in it.
    ...(cleared ? [] : lost.map((key) => store.remove({ key }))),
  ]);
}

/** Offers a file to whatever the player wants to do with it: Files, a message, another device. */
export async function shareFile(name: string, text: string) {
  try {
    await navigator.share({ files: [new File([text], name, { type: 'text/plain' })] });
  } catch {
    // Closing the sheet lands here too.
  }
}

/** ios/App/App/CloudSavePlugin.swift */
interface ICloud {
  read: () => Promise<{ text?: string }>;
  write: (save: { text: string }) => Promise<void>;
  addListener: (event: 'changed', hear: (save: { text?: string }) => void) => Promise<unknown>;
}

/** Must finish before anything reads a save. */
export async function readyDevice() {
  if (desktop) return openSaves(desktop).catch(() => {});
  if (!inApp) return;
  // The ring switch silences the game, and it leaves the player's own music playing.
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = 'ambient';
  try {
    const [haptics, preferences] = await Promise.all([import('@capacitor/haptics'), import('@capacitor/preferences')]);
    touchEngine = haptics;
    await bringBackSaves(preferences.Preferences);
    safe = preferences.Preferences;
    const { registerPlugin } = await import('@capacitor/core');
    const icloud = registerPlugin<ICloud>('CloudSave');
    await openSaves({
      read: async () => (await icloud.read()).text ?? null,
      write: (text) => { icloud.write({ text }).catch(() => {}); },
      onChange: (hear) => { icloud.addListener('changed', ({ text }) => hear(text ?? null)).catch(() => {}); },
    });
  } catch {
    // The game plays without any of it.
  }
}
