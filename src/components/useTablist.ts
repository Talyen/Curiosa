import type { KeyboardEvent } from 'react';
import { sfx } from '../audio';

/**
 * Standard WAI-ARIA horizontal tablist keyboard handling:
 * ArrowLeft / ArrowRight cycle tabs with wrap-around; Home / End jump to ends.
 * Selection follows focus and scrolls the active tab into view inside its tablist.
 */
export function handleTablistKeyDown<T extends string>(
  event: KeyboardEvent<HTMLButtonElement>,
  tabs: readonly T[],
  current: T,
  onSelect: (next: T) => void
) {
  const index = tabs.indexOf(current);
  if (index === -1) return;

  let nextIndex = -1;
  if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
  else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
  else if (event.key === 'Home') nextIndex = 0;
  else if (event.key === 'End') nextIndex = tabs.length - 1;
  else return;

  event.preventDefault();
  const nextId = tabs[nextIndex];
  onSelect(nextId);
  sfx.uiTab();

  const tablist = event.currentTarget.parentElement;
  const target = tablist?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex];
  if (target) {
    target.focus();
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}
