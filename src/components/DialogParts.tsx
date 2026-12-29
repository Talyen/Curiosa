import { type KeyboardEvent, type ReactNode, useRef } from 'react';
import { X } from 'lucide-react';
import { sfx } from '../audio';
import { useGlide } from '../useGlide';
import { RichEffectText } from './RichEffectText';

/** A dialog's title and the way out of it. */
export function DialogHeader({ id, closeLabel, children }: { id: string; closeLabel: string; children: ReactNode }) {
  return (
    <div className="guide-header">
      <h1 id={id} className="guide-title">{children}</h1>
      <form method="dialog">
        <button type="submit" className="icon-close-btn" aria-label={closeLabel} autoFocus>
          <X size={18} />
        </button>
      </form>
    </div>
  );
}

/** One thing and what it does: its picture, then its name over its rule. */
export function Fact({ art, name, note }: { art: ReactNode; name: ReactNode; note: ReactNode }) {
  return (
    <div className="fact">
      {art}
      <span className="fact-copy">
        <span className="cabinet-item-name">{name}</span>
        <span className="cabinet-item-note">{typeof note === 'string' ? <RichEffectText text={note} /> : note}</span>
      </span>
    </div>
  );
}

/** A row of joined choices. The mark beneath the chosen one slides across when another is chosen. */
export function GlideRow({ className, label, chosen, children }: { className: string; label: string; chosen: string; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  useGlide(row, chosen, '::before');
  return <div ref={row} className={className} role="group" aria-label={label}>{children}</div>;
}

interface DialogTabsProps<T extends string> {
  /** Names the tabs, so the panel can point back with `aria-labelledby`: `${prefix}-tab-${id}`. */
  prefix: string;
  label: string;
  tabs: readonly { id: T; label: ReactNode }[];
  active: T;
  onSelect: (next: T) => void;
  onIntent?: (next: T) => void;
  className?: string;
}

/** The sections of a dialog. Arrows move between tabs, across or down, Home and End jump, and the choice follows focus. */
export function DialogTabs<T extends string>({ prefix, label, tabs, active, onSelect, onIntent, className = '' }: DialogTabsProps<T>) {
  const row = useRef<HTMLDivElement>(null);
  useGlide(row, active, '::after');
  const select = (next: T) => {
    if (next === active) return;
    sfx.uiTab();
    onSelect(next);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = tabs.findIndex((t) => t.id === active);
    const [after, before] = [(index + 1) % tabs.length, (index - 1 + tabs.length) % tabs.length];
    const next = ({
      ArrowRight: after,
      ArrowDown: after,
      ArrowLeft: before,
      ArrowUp: before,
      Home: 0,
      End: tabs.length - 1,
    } as Record<string, number>)[event.key];
    if (index === -1 || next === undefined) return;
    const nextTab = tabs[next];
    if (!nextTab) return;
    event.preventDefault();
    select(nextTab.id);
    const target = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next];
    target?.focus();
    target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  return (
    <div ref={row} className={`dialog-tabs ${className}`} role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button
          key={t.id}
          id={`${prefix}-tab-${t.id}`}
          type="button"
          role="tab"
          aria-selected={active === t.id}
          tabIndex={active === t.id ? 0 : -1}
          className={`dialog-tab ${active === t.id ? 'is-active' : ''}`}
          onPointerEnter={onIntent ? () => onIntent(t.id) : undefined}
          onFocus={onIntent ? () => onIntent(t.id) : undefined}
          onPointerDown={onIntent ? () => onIntent(t.id) : undefined}
          onClick={() => select(t.id)}
          onKeyDown={handleKeyDown}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
