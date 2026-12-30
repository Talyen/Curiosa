import { inApp, touchEngine } from './device';

let enabled = true;

/** Vibration needs hardware that can do it, which leaves out desktops, iPads, and iPhones in a browser. */
export const canVibrate = () => (inApp ? /iPhone/.test(navigator.userAgent) : canBuzz());

const canBuzz = () =>
  typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' && navigator.maxTouchPoints > 0;

export function setVibration(on: boolean) {
  enabled = on;
}

function buzz(pattern: number | number[]) {
  if (enabled && canBuzz()) navigator.vibrate(pattern);
}

type Touch = 'Light' | 'Medium' | 'Heavy' | 'Success' | 'Warning' | 'Error';

/** An iPhone has touches of its own, and no say over their length. False where there are none. */
function touch(kind: Touch) {
  if (!inApp) return false;
  if (!enabled || !touchEngine || !canVibrate()) return true;
  const { Haptics, ImpactStyle, NotificationType } = touchEngine;
  const felt = kind === 'Light' || kind === 'Medium' || kind === 'Heavy'
    ? Haptics.impact({ style: ImpactStyle[kind] })
    : Haptics.notification({ type: NotificationType[kind] });
  felt.catch(() => {});
  return true;
}

/** What the hand feels. Each is as short as it can be and still be felt, since most repeat all run. */
export const haptic = {
  /** Something light was picked up, put down or switched. */
  tap: () => touch('Light') || buzz(8),
  /** A choice was committed: a play, a discard, a purchase. */
  press: () => touch('Medium') || buzz(16),
  /** That can't be done. */
  refuse: () => touch('Warning') || buzz([10, 45, 10]),
  /** A hit lands. Weight is the share of the opponent's full health. */
  hit: (weight: number, lethal: boolean) =>
    touch(lethal || weight >= 0.4 ? 'Heavy' : weight >= 0.12 ? 'Medium' : 'Light') ||
    buzz(lethal ? [60, 50, 30] : Math.round(12 + 30 * Math.sqrt(Math.min(1, weight)))),
  /** The run is over. */
  ending: (won: boolean) => touch(won ? 'Success' : 'Error') || buzz(won ? [18, 70, 18, 70, 45] : 55),
};
