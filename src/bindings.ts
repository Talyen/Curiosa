/**
 * Which key and which controller button does what. Arrows, 1 to 9, Escape and the D-pad stay as they are, since menus
 * and the browser depend on them, and Enter always presses what is focused.
 */

export const DEFAULT_KEYS = {
  play: 'Enter', discard: 'd', sort: 's', undo: 'z', deck: 'v', guide: 'h', mute: 'm', restart: 'r',
};
/** Places on a standard controller, counted as browsers count them. */
export const DEFAULT_BUTTONS = {
  select: 0, back: 1, play: 2, discard: 3, sort: 4, move: 5, undo: 6, guide: 7, deck: 8, pause: 9,
};
export type KeyAction = keyof typeof DEFAULT_KEYS;
export type ButtonAction = keyof typeof DEFAULT_BUTTONS;
export type Keys = Record<KeyAction, string>;
export type Buttons = Record<ButtonAction, number>;

let keys: Keys = DEFAULT_KEYS;
let buttons: Buttons = DEFAULT_BUTTONS;
export function setBindings(nextKeys: Keys, nextButtons: Buttons) {
  keys = nextKeys;
  buttons = nextButtons;
}
export const keyFor = (action: KeyAction) => keys[action];
export const buttonFor = (action: ButtonAction) => buttons[action];
export const actionOn = (button: number) => (Object.keys(buttons) as ButtonAction[]).find((action) => buttons[action] === button);

const NAMED = ['Enter', ' ', 'Backspace', 'Delete', 'Insert'];
/** A key as it is kept, or null for one that can't be given away. */
export function usableKey(key: unknown): string | null {
  if (typeof key !== 'string') return null;
  if (NAMED.includes(key)) return key;
  return key.length === 1 && !/[1-9\s]/.test(key) ? key.toLowerCase() : null;
}
/** Up to the stick presses. After those come the D-pad and the controller's own menu button. */
export const usableButton = (button: unknown): number | null =>
  (Number.isInteger(button) && Number(button) >= 0 && Number(button) < 12 ? Number(button) : null);

/** Gives an action this key or button. Whatever had it takes the old one, so nothing is ever left without. */
export function rebind<T extends string, V>(bound: Record<T, V>, action: T, to: V): Record<T, V> {
  const other = (Object.keys(bound) as T[]).find((a) => bound[a] === to);
  return { ...bound, ...(other && { [other]: bound[action] }), [action]: to };
}

/** What was saved, as far as it makes sense. An action it doesn't know gets a default nobody else has taken. */
export function readBindings<T extends string, V>(defaults: Record<T, V>, saved: unknown, usable: (value: unknown) => V | null): Record<T, V> {
  const actions = Object.keys(defaults) as T[];
  const from = (saved && typeof saved === 'object' ? saved : {}) as Partial<Record<T, unknown>>;
  const kept = new Map<T, V>();
  for (const action of actions) {
    const value = usable(from[action]);
    if (value !== null && ![...kept.values()].includes(value)) kept.set(action, value);
  }
  for (const action of actions) {
    if (kept.has(action)) continue;
    const taken = [...kept.values()];
    kept.set(action, [action, ...actions].map((a) => defaults[a]).find((value) => !taken.includes(value))!);
  }
  return Object.fromEntries(actions.map((action) => [action, kept.get(action)!])) as Record<T, V>;
}

type Pressed = Pick<KeyboardEvent, 'key' | 'target' | 'preventDefault'>;
/** Whether this key does this. Enter and Space first belong to whatever is focused, in a dialog or for someone moving by keyboard. */
export function isKey(event: Pressed, action: KeyAction): boolean {
  if (usableKey(event.key) !== keys[action]) return false;
  if (event.key !== 'Enter' && event.key !== ' ') return true;
  const at = event.target as HTMLElement | null;
  if (at?.closest?.('dialog') || (document.documentElement.dataset.keyboard !== undefined && at?.closest?.('button, a'))) return false;
  // Or it would also press whatever a click left focused.
  event.preventDefault();
  return true;
}

export const keyName = (key: string) => (key === ' ' ? 'Space' : key.length > 1 ? key : key.toUpperCase());

const PLACES = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS'],
  playstation: ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3'],
  nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', 'Minus', 'Plus', 'LS', 'RS'],
};
/** What is printed on this controller. One the browser can't lay out has only numbers. */
export function buttonName(button: number, pad: Pick<Gamepad, 'id' | 'mapping'> | null): string {
  if (pad && pad.mapping !== 'standard') return `Button ${button + 1}`;
  const id = pad?.id ?? '';
  const kind = /054c|playstation|dualsense|dualshock/i.test(id) ? 'playstation' : /057e|nintendo|joy-con/i.test(id) ? 'nintendo' : 'xbox';
  return PLACES[kind][button] ?? `Button ${button + 1}`;
}
