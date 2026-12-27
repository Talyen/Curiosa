import { type ReactNode, useEffect, useRef } from 'react';
import { sfx } from '../audio';
import { topDialog } from '../dialogs';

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

/** Takes the place of the line it questions, so nothing else in the menu moves. */
export function MenuConfirm({ question, confirm, cancel = 'Cancel', danger = false, onConfirm, onCancel }: {
  question: string;
  confirm: string;
  cancel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;
  // Escape answers the question first. A second one leaves the menu.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const dialog = topDialog();
      if (dialog && !dialog.contains(box.current)) return;
      event.preventDefault();
      sfx.uiClick();
      cancelRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  return (
    <div ref={box} className="menu-confirm" role="group" aria-label={question}>
      <span className="menu-confirm-text">{question}</span>
      <span className="menu-confirm-actions">
        <button type="button" className={`menu-confirm-yes ${danger ? 'is-danger' : ''}`} onClick={() => {
          sfx.uiClick();
          onConfirm();
        }}>
          {confirm}
        </button>
        <button type="button" className="menu-confirm-no" autoFocus onClick={() => {
          sfx.uiClick();
          onCancel();
        }}>
          {cancel}
        </button>
      </span>
    </div>
  );
}
