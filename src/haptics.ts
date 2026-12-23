let enabled = true;

/** Vibration needs hardware that can do it, which leaves out iPhones and desktops. */
export const canVibrate = () =>
  typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' && navigator.maxTouchPoints > 0;

export function setVibration(on: boolean) {
  enabled = on;
}

function buzz(pattern: number | number[]) {
  if (enabled && canVibrate()) navigator.vibrate(pattern);
}

/** What the hand feels. Each is as short as it can be and still be felt, since most repeat all run. */
export const haptic = {
  /** Something light was picked up, put down or switched. */
  tap: () => buzz(8),
  /** A choice was committed: a play, a discard, a purchase. */
  press: () => buzz(16),
  /** That can't be done. */
  refuse: () => buzz([10, 45, 10]),
  /** A hit lands. Weight is the share of the opponent's full health. */
  hit: (weight: number, lethal: boolean) =>
    buzz(lethal ? [60, 50, 30] : Math.round(12 + 30 * Math.sqrt(Math.min(1, weight)))),
  /** The run is over. */
  ending: (won: boolean) => buzz(won ? [18, 70, 18, 70, 45] : 55),
};
