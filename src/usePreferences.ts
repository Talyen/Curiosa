import { useEffect, useLayoutEffect, useState } from 'react';
import { setAudioSettings, sfx } from './audio';
import { setMuteInBackground } from './away';
import { setBindings } from './bindings';
import { setVibration } from './haptics';
import { setReducedMotionOverride } from './motion';
import { DEFAULT_PREFERENCES, loadPreferences, type Preferences, savePreferences } from './preferences';

/** Holds the player's saved preferences and keeps audio, motion, haptics, and document flags in sync. */
export function usePreferences() {
  const [preferences, setPreferences] = useState<Preferences>(loadPreferences);

  useEffect(() => {
    setAudioSettings(preferences.audio);
    setMuteInBackground(preferences.muteInBackground);
    setBindings(preferences.keys, preferences.buttons);
    setReducedMotionOverride(preferences.reducedMotion);
    setVibration(preferences.vibration);
    savePreferences(preferences);
  }, [preferences]);

  useLayoutEffect(() => {
    document.documentElement.toggleAttribute('data-large-text', preferences.largeText);
    document.documentElement.toggleAttribute('data-high-contrast', preferences.highContrast);
    document.documentElement.toggleAttribute('data-hide-reminders', !preferences.keywordReminders);
  }, [preferences.largeText, preferences.highContrast, preferences.keywordReminders]);

  const updatePreferences = (patch: Partial<Preferences>) =>
    setPreferences((prev) => ({ ...prev, ...patch }));

  const restoreDefaults = () =>
    setPreferences((prev) => ({
      ...DEFAULT_PREFERENCES, unlockAll: prev.unlockAll,
      movedCurio: prev.movedCurio, movedCard: prev.movedCard,
    }));

  const toggleMute = () => {
    setPreferences((prev) => {
      const audio = { ...prev.audio, muted: !prev.audio.muted };
      if (!audio.muted) {
        setAudioSettings(audio);
        sfx.uiClick();
      }
      return { ...prev, audio };
    });
  };

  return { preferences, updatePreferences, restoreDefaults, toggleMute };
}
