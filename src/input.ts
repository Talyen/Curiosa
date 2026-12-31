import { sfx } from './audio';
import { actionOn, type ButtonAction, buttonFor, type KeyAction, keyFor, usableButton } from './bindings';
import { topDialog } from './dialogs';
import { haptic, setRumble } from './haptics';

/**
 * Arrow keys and controllers move focus around the table the way it is laid out, then act through
 * the same buttons and shortcuts as everyone else. Nothing here knows a rule of the game.
 */
type Direction = 'up' | 'down' | 'left' | 'right';

const FOCUSABLE = 'button:not(:disabled), summary, input:not(:disabled), textarea, select, a[href]';

function targets(): HTMLElement[] {
  const root: ParentNode = topDialog() ?? document.querySelector('main') ?? document;
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.checkVisibility({ visibilityProperty: true }));
}

function focus(el: HTMLElement | undefined) {
  if (!el) return false;
  document.documentElement.dataset.keyboard = 'true';
  el.focus();
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return true;
}

/** Where to start when nothing is focused: the hand, or else the way forward. */
function focusFirst(all: HTMLElement[]) {
  return focus(
    all.find((el) => el.matches('.card-fan .p-card')) ??
    all.find((el) => el.matches('.menu-item.is-lead, .is-next, [aria-selected="true"], [aria-pressed="true"]')) ??
    all[0]
  );
}

function moveFocus(direction: Direction): boolean {
  const from = document.activeElement as HTMLElement | null;
  const all = targets();
  if (!from || !all.includes(from)) return focusFirst(all);

  const a = from.getBoundingClientRect();
  const horizontal = direction === 'left' || direction === 'right';
  const sign = direction === 'right' || direction === 'down' ? 1 : -1;
  let best: HTMLElement | undefined;
  let bestCost = Infinity;
  for (const el of all) {
    if (el === from) continue;
    const b = el.getBoundingClientRect();
    const dx = (b.left + b.right - a.left - a.right) / 2;
    const dy = (b.top + b.bottom - a.top - a.bottom) / 2;
    const along = (horizontal ? dx : dy) * sign;
    if (along <= 4) continue;
    // Straying sideways costs more than going further, so a row or column is followed to its end.
    const overlap = horizontal
      ? Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
      : Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const across = Math.abs(horizontal ? dy : dx);
    const cost = along + across * (overlap > 0 ? 0.6 : 2.5);
    if (cost < bestCost) {
      best = el;
      bestCost = cost;
    }
  }
  return focus(best);
}

const ARROWS: Record<string, Direction> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
};

const press = (key: string) =>
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

function closeTop(): boolean {
  const dialog = topDialog();
  if (!dialog) return false;
  const closeBtn = dialog.querySelector<HTMLElement>('form[method="dialog"] button');
  if (closeBtn) closeBtn.click();
  // A dialog of several screens answers by going back one.
  else if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
  return true;
}

/** What each controller button does, wherever the player has put it. */
const ACTIONS: Record<ButtonAction, () => void> = {
  select: () => {
    const el = document.activeElement as HTMLElement | null;
    const all = targets();
    if (el && all.includes(el)) el.click();
    else if (!topDialog() && document.querySelector('main')?.querySelector('.felt-arena.is-casting')) press('Enter');
    else focusFirst(all);
  },
  back: () => {
    if (!closeTop()) press('Escape');
  },
  play: () => onTable('play'),
  discard: () => onTable('discard'),
  sort: () => onTable('sort'),
  undo: () => onTable('undo'),
  // Held, it carries what the D-pad would otherwise leave. See steer.
  move: () => {},
  guide: () => {
    if (!closeTop()) press(keyFor('guide'));
  },
  deck: () => {
    if (!closeTop()) press(keyFor('deck'));
  },
  pause: () => {
    if (!closeTop()) document.querySelector<HTMLElement>('[data-pause]')?.click();
  },
};

function onTable(action: KeyAction) {
  if (!topDialog()) press(keyFor(action));
}

const STEER: Record<number, Direction> = { 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
const BUMPERS: Record<number, number> = { 4: -1, 5: 1 };

/** The bumpers turn a screen's pages, as on any controller. */
function turnPage(by: number): boolean {
  const tabs = [...(topDialog()?.querySelectorAll<HTMLElement>('[role=tab]') ?? [])];
  const at = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
  if (at < 0) return false;
  const next = tabs[(at + by + tabs.length) % tabs.length];
  next?.click();
  return focus(next);
}

function act(button: number) {
  const direction = STEER[button];
  if (direction) return steer(direction);
  const action = actionOn(button);
  const by = BUMPERS[button];
  // Unless the player keeps one of the two that every screen needs there.
  if (by && action !== 'select' && action !== 'back' && turnPage(by)) return;
  if (action) ACTIONS[action]();
}

/** Hears the next button instead of the game, or null if the player steers away. */
let listening: ((button: number | null) => void) | null = null;
export function listenForButton(hear: (button: number | null) => void) {
  listening = hear;
  return () => { if (listening === hear) listening = null; };
}

const arrowFor = (direction: Direction) => `Arrow${direction[0]!.toUpperCase()}${direction.slice(1)}`;

function steer(direction: Direction) {
  const el = document.activeElement;
  if (el && down.has(buttonFor('move')) && !topDialog()) {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: arrowFor(direction), shiftKey: true, bubbles: true, cancelable: true }));
    return;
  }
  if (el instanceof HTMLInputElement && el.type === 'range' && (direction === 'left' || direction === 'right')) {
    if (direction === 'right') el.stepUp();
    else el.stepDown();
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  moveFocus(direction);
}

const REPEAT_AFTER = 380;
const REPEAT_EVERY = 120;
const held = new Map<number, number>();
const down = new Set<number>();
let polling = 0;

// Embedded games can have a gamepad API that throws when permission is denied.
function controllers() {
  try {
    return navigator.getGamepads?.() ?? [];
  } catch {
    return [];
  }
}

export const connectedController = () => controllers().find((pad) => pad?.connected) ?? null;
/** The controller was the last thing touched, so it is what should be felt, and missed if it goes. */
let inHand = false;

function rumble(ms: number) {
  if (!inHand) return false;
  const strength = Math.min(1, 0.15 + ms / 120);
  // Shorter than this, a motor never gets going.
  void connectedController()?.vibrationActuator?.playEffect('dual-rumble', {
    duration: Math.max(30, ms), weakMagnitude: strength, strongMagnitude: ms > 25 ? strength : 0,
  }).catch(() => {});
  return true;
}

function poll(now: number) {
  down.clear();
  let connected = false;
  for (const pad of controllers()) {
    if (!pad) continue;
    connected = true;
    for (let i = 0; i < pad.buttons.length; i++) {
      if (pad.buttons[i]?.pressed && i < 16) down.add(i);
    }
    const [x = 0, y = 0] = pad.axes;
    if (Math.max(Math.abs(x), Math.abs(y)) > 0.55) {
      down.add(Math.abs(x) > Math.abs(y) ? (x > 0 ? 15 : 14) : y > 0 ? 13 : 12);
    }
  }
  if (!connected) {
    polling = 0;
    held.clear();
    return;
  }
  for (const i of held.keys()) if (!down.has(i)) held.delete(i);
  for (const i of down) {
    const next = held.get(i);
    if (next === undefined) {
      held.set(i, now + REPEAT_AFTER);
      inHand = true;
      if (listening) {
        const hear = listening;
        listening = null;
        hear(usableButton(i));
      } else act(i);
    } else if (i >= 12 && now >= next) {
      held.set(i, now + REPEAT_EVERY);
      act(i);
    }
  }
  polling = requestAnimationFrame(poll);
}

export function listenForInput() {
  // Every button ticks. Capture runs first, so a heavier answer from the button itself replaces the tick.
  window.addEventListener('click', (event) => {
    if ((event.target as Element | null)?.closest?.('button:not(:disabled), summary')) haptic.tap();
  }, true);
  // Bubble phase, after React: tabs and anything else that wants an arrow key has already had it.
  window.addEventListener('keydown', (event) => {
    const direction = ARROWS[event.key];
    if (!direction || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
    if ((event.target as HTMLElement | null)?.matches?.('input, textarea, select')) return;
    if (moveFocus(direction)) event.preventDefault();
  });
  const start = () => {
    if (!polling) polling = requestAnimationFrame(poll);
  };
  window.addEventListener('gamepadconnected', () => {
    sfx.uiClick();
    start();
  });
  // A flat battery in the middle of a fight stops the game where a mouse would.
  window.addEventListener('gamepaddisconnected', () => {
    if (inHand && !connectedController() && !topDialog()) document.querySelector<HTMLElement>('[data-pause]')?.click();
    inHand = false;
  });
  const elsewhere = (event: Event) => { if (event.isTrusted) inHand = false; };
  window.addEventListener('pointerdown', elsewhere, true);
  window.addEventListener('keydown', elsewhere, true);
  setRumble({ can: () => Boolean(connectedController()?.vibrationActuator), play: rumble });
  if (connectedController()) start();
}
