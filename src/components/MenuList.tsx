import type { ReactNode } from 'react';
import { sfx } from '../audio';

interface MenuItemProps {
  children: ReactNode;
  /** One quiet fact about where this leads. */
  note?: ReactNode;
  /** The way forward: one per menu. */
  lead?: boolean;
  /** Something new is waiting here. */
  fresh?: boolean;
  /** Optional speculative preload trigger on hover, focus, or press. */
  onIntent?: () => void;
  onSelect: () => void;
}

/** A line of the title or pause menu. */
export function MenuItem({ children, note, lead = false, fresh = false, onIntent, onSelect }: MenuItemProps) {
  return (
    <button
      type="button"
      className={`menu-item ${lead ? 'is-lead' : ''}`}
      onPointerEnter={onIntent}
      onFocus={onIntent}
      onPointerDown={onIntent}
      onClick={() => {
        sfx.uiClick();
        onSelect();
      }}
    >
      <span className="menu-item-name">{children}</span>
      {fresh && <span className="menu-item-fresh" role="img" aria-label="New" />}
      {note && <span className="menu-item-note">{note}</span>}
    </button>
  );
}
