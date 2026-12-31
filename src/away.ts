/** Whether the game should be silent because the player is somewhere else. */

let muteBehind = false;
let behind = typeof document !== 'undefined' && !document.hasFocus();
const hearers = new Set<() => void>();
const tell = () => hearers.forEach((hear) => hear());

/** Out of sight always counts. In sight behind another window counts only if the player asked for it. */
export const isAway = () => typeof document !== 'undefined' && (document.hidden || (muteBehind && behind));

export function setMuteInBackground(on: boolean) {
  if (on === muteBehind) return;
  muteBehind = on;
  tell();
}

export function onAwayChange(hear: () => void) {
  hearers.add(hear);
}

if (typeof window !== 'undefined') {
  const moved = (now: boolean) => () => { behind = now; tell(); };
  window.addEventListener('blur', moved(true));
  window.addEventListener('focus', moved(false));
  document.addEventListener('visibilitychange', tell);
}
