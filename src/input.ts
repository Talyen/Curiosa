import { sfx } from './audio';
import { haptic } from './haptics';

/**
 * Arrow keys and controllers move focus around the table the way it is laid out, then act through
 * the same buttons and shortcuts as everyone else. Nothing here knows a rule of the game.
 */
type Direction = 'up' | 'down' | 'left' | 'right';

const FOCUSABLE = 'button:not(:disabled), summary, input:not(:disabled), textarea, select, a[href]';

const topDialog = () => [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].at(-1) ?? null;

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
function focusFirst() {
  const all = targets();
  return focus(
    all.find((el) => el.matches('.card-fan .p-card')) ??
    all.find((el) => el.matches('.menu-item.is-lead, .is-next, [aria-selected="true"], [aria-pressed="true"]')) ??
    all[0]
  );
}

function moveFocus(direction: Direction): boolean {
  const from = document.activeElement as HTMLElement | null;
  const all = targets();
  if (!from || !all.includes(from)) return focusFirst();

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
  else dialog.close();
  return true;
}

/** The standard controller layout: A, B, X, Y, bumpers, View and Menu. */
const BUTTONS: Record<number, () => void> = {
  0: () => {
    const el = document.activeElement as HTMLElement | null;
    if (el && targets().includes(el)) el.click();
    else if (!topDialog() && document.querySelector('.felt-arena.is-casting')) press('Enter');
    else focusFirst();
  },
  1: () => {
    if (!closeTop()) press('Escape');
  },
  2: () => {
    if (!topDialog()) press('Enter');
  },
  3: () => {
    if (!topDialog()) press('d');
  },
  4: () => {
    if (!topDialog()) press('s');
  },
  5: () => {
    if (!topDialog()) press('s');
  },
  8: () => {
    if (!closeTop()) press('v');
  },
  9: () => {
    if (!closeTop()) document.querySelector<HTMLElement>('[data-pause]')?.click();
  },
  12: () => steer('up'),
  13: () => steer('down'),
  14: () => steer('left'),
  15: () => steer('right'),
};

function steer(direction: Direction) {
  const el = document.activeElement;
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
let polling = 0;

function poll(now: number) {
  const pads = navigator.getGamepads().filter((p): p is Gamepad => Boolean(p));
  if (!pads.length) {
    polling = 0;
    held.clear();
    return;
  }
  const down = new Set<number>();
  for (const pad of pads) {
    pad.buttons.forEach((b, i) => b.pressed && BUTTONS[i] && down.add(i));
    const [x = 0, y = 0] = pad.axes;
    if (Math.max(Math.abs(x), Math.abs(y)) > 0.55) {
      down.add(Math.abs(x) > Math.abs(y) ? (x > 0 ? 15 : 14) : y > 0 ? 13 : 12);
    }
  }
  for (const i of held.keys()) if (!down.has(i)) held.delete(i);
  for (const i of down) {
    const next = held.get(i);
    if (next === undefined) {
      held.set(i, now + REPEAT_AFTER);
      BUTTONS[i]();
    } else if (i >= 12 && now >= next) {
      held.set(i, now + REPEAT_EVERY);
      BUTTONS[i]();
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
  if (navigator.getGamepads?.().some(Boolean)) start();
}
