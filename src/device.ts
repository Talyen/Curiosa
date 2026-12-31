/**
 * What the iPhone and iPad app can do that a page can't. In a browser all of this stands idle, and nothing more is
 * downloaded.
 */
type Haptics = typeof import('@capacitor/haptics');
type Preferences = typeof import('@capacitor/preferences')['Preferences'];

const bridge = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;

/** Playing as an app from the App Store, not in a browser or the desktop window. */
export const inApp = Boolean(bridge?.isNativePlatform?.());

export let touchEngine: Haptics | null = null;
let safe: Preferences | null = null;

const OURS = 'curiosa.';
/** A log is long, changes with every move and isn't worth keeping twice. */
const copied = (key: string) => key.startsWith(OURS) && key !== 'curiosa.log';

/** Every save goes through these two, so the app can keep its own copy. */
export function keep(key: string, value: string) {
  localStorage.setItem(key, value);
  if (safe && copied(key)) safe.set({ key, value }).catch(() => {});
}

export function forget(key: string) {
  localStorage.removeItem(key);
  if (safe && copied(key)) safe.remove({ key }).catch(() => {});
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

/** Must finish before anything reads a save. */
export async function readyDevice() {
  if (!inApp) return;
  // The ring switch silences the game, and it leaves the player's own music playing.
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = 'ambient';
  try {
    const [haptics, preferences] = await Promise.all([import('@capacitor/haptics'), import('@capacitor/preferences')]);
    touchEngine = haptics;
    await bringBackSaves(preferences.Preferences);
    safe = preferences.Preferences;
  } catch {
    // The game plays without any of it.
  }
}
