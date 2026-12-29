import type { AudioSettings } from './audio';

const KEY = 'curiosa.preferences';

export type AnimSpeed = 'normal' | 'fast' | 'fastest' | 'turbo';

export interface Preferences {
  speed: AnimSpeed;
  shake: boolean;
  vibration: boolean;
  reducedMotion: boolean;
  largeText: boolean;
  highContrast: boolean;
  keywordReminders: boolean;
  audio: AudioSettings;
  /** The player has put a Curio in a new place, so the Curios needn't sway to show they can. */
  movedCurio: boolean;
  /** The player has reordered a card in hand, so the cards needn't sway to show they can. */
  movedCard: boolean;
  /** The player has held something on a touch screen to read it, so goods needn't hurry to show they can. */
  heldToRead: boolean;
  /** Sandbox mode: play with every deck, Curio, reagent, and Omen open without changing saved progress. */
  unlockAll: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
  speed: 'normal',
  shake: true,
  vibration: true,
  reducedMotion: false,
  largeText: false,
  highContrast: false,
  keywordReminders: true,
  audio: { muted: false, master: 75, sfx: 100, ambience: 75, music: 70 },
  movedCurio: false,
  movedCard: false,
  heldToRead: false,
  unlockAll: false,
};

/** Volume was once a named level, with separate switches for sound and ambience. */
const OLD_VOLUME: Record<string, number> = { off: 0, low: 35, med: 75, high: 100 };

export function loadPreferences(): Preferences {
  const defaults = DEFAULT_PREFERENCES;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    let audio = defaults.audio;
    if (saved?.audio && typeof saved.audio === 'object') {
      const level = (key: 'master' | 'sfx' | 'ambience' | 'music') =>
        typeof saved.audio[key] === 'number' && Number.isFinite(saved.audio[key]) ? saved.audio[key] : defaults.audio[key];
      audio = { muted: Boolean(saved.audio.muted), master: level('master'), sfx: level('sfx'), ambience: level('ambience'), music: level('music') };
    } else if (saved?.volume || saved?.sound === false || saved?.ambience === false) {
      const muted = saved.volume === 'off' || saved.sound === false;
      audio = {
        ...defaults.audio,
        muted,
        master: muted ? defaults.audio.master : OLD_VOLUME[saved.volume] ?? defaults.audio.master,
        ambience: saved.ambience === false ? 0 : defaults.audio.ambience,
      };
    }
    return {
      speed: saved?.speed === 'fast' || saved?.speed === 'fastest' || saved?.speed === 'turbo' ? saved.speed : defaults.speed,
      shake: saved?.shake !== false,
      vibration: saved?.vibration !== false,
      reducedMotion: Boolean(saved?.reducedMotion),
      largeText: Boolean(saved?.largeText),
      highContrast: Boolean(saved?.highContrast),
      keywordReminders: saved?.keywordReminders !== false,
      audio,
      movedCurio: Boolean(saved?.movedCurio),
      movedCard: Boolean(saved?.movedCard),
      heldToRead: Boolean(saved?.heldToRead),
      unlockAll: Boolean(saved?.unlockAll),
    };
  } catch {
    return defaults;
  }
}

export function savePreferences(preferences: Preferences) {
  try {
    localStorage.setItem(KEY, JSON.stringify(preferences));
  } catch {
    // Private browsing may disable storage. Keep preferences for this session.
  }
}
