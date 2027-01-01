import { Fragment, useEffect, useState } from 'react';
import { sfx } from '../audio';
import {
  type ButtonAction, buttonName, type Buttons, DEFAULT_BUTTONS, DEFAULT_KEYS, type KeyAction, keyName, type Keys, rebind, usableKey,
} from '../bindings';
import { listenForButton } from '../input';
import { GlideRow } from './DialogParts';

type Row<T> = { action: T; label: string } | { fixed: string; label: string };

const KEYS: Row<KeyAction>[] = [
  { action: 'play', label: 'Play the hand, or speed up scoring' },
  { action: 'discard', label: 'Discard selected cards' },
  { action: 'sort', label: 'Sort by rank or element' },
  { action: 'undo', label: 'Undo a deal in the shop' },
  { action: 'deck', label: 'Look through the deck' },
  { action: 'guide', label: 'How to play' },
  { action: 'mute', label: 'Mute or unmute' },
  { action: 'restart', label: 'Hold to restart the run' },
  { fixed: 'Arrows', label: 'Move around the table' },
  { fixed: '1-9', label: 'Select or deselect cards in hand' },
  { fixed: 'Shift + Arrows', label: 'Reorder a card or Curio' },
  { fixed: 'Esc', label: 'Clear the selection, go back or pause' },
  { fixed: 'Right click', label: 'Clear the selection' },
];

const BUTTONS: Row<ButtonAction>[] = [
  { action: 'select', label: 'Select' },
  { action: 'back', label: 'Back, or clear the selection' },
  { action: 'play', label: 'Play the hand, or speed up scoring' },
  { action: 'discard', label: 'Discard selected cards' },
  { action: 'sort', label: 'Sort by rank or element' },
  { action: 'move', label: 'Hold to reorder a card or Curio' },
  { action: 'undo', label: 'Undo a deal in the shop' },
  { action: 'guide', label: 'How to play' },
  { action: 'deck', label: 'Look through the deck' },
  { action: 'pause', label: 'Pause' },
];

const differs = <T extends string>(a: Record<T, unknown>, b: Record<T, unknown>) => (Object.keys(a) as T[]).some((k) => a[k] !== b[k]);

interface BindingsProps {
  pad: Gamepad | null;
  /** Someone with only a phone and a controller has no keys to change. */
  hasKeys: boolean;
  keys: Keys;
  buttons: Buttons;
  onChange: (patch: { keys?: Keys; buttons?: Buttons }) => void;
}

/** What does what. A key that can be changed is pressed, then waits for the one to take its place. */
export function Bindings({ pad, hasKeys, keys, buttons, onChange }: BindingsProps) {
  const [chosen, setChosen] = useState<'keys' | 'pad'>('pad');
  const showing = pad ? chosen : 'keys';
  const [waiting, setWaiting] = useState<string | null>(null);

  useEffect(() => {
    if (!waiting) return;
    const done = () => setWaiting(null);
    const onKey = (event: KeyboardEvent) => {
      // Nothing else may hear it, or it would also do what it does now.
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      if (event.key === 'Escape' || event.key === 'Tab') return done();
      if (showing === 'pad' || ['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
      const key = usableKey(event.key);
      if (key === null || event.ctrlKey || event.metaKey || event.altKey) return sfx.refuse();
      sfx.uiTab();
      onChange({ keys: rebind(keys, waiting as KeyAction, key) });
      done();
    };
    window.addEventListener('keydown', onKey, true);
    const deaf = showing === 'pad' ? listenForButton((button) => {
      if (button !== null) {
        sfx.uiTab();
        onChange({ buttons: rebind(buttons, waiting as ButtonAction, button) });
      }
      done();
    }) : undefined;
    return () => {
      window.removeEventListener('keydown', onKey, true);
      deaf?.();
    };
  }, [waiting, showing, keys, buttons, onChange]);

  const list = (rows: Row<string>[], nameOf: (action: string) => string) => (
    <dl className="shortcuts-list">
      {rows.map((row) => (
        <div key={row.label} className="shortcut-row">
          <dt>
            {'fixed' in row ? <kbd className="shortcut-kbd">{row.fixed}</kbd> : (
              <button type="button" className="shortcut-kbd" aria-pressed={waiting === row.action}
                aria-label={waiting === row.action ? `${row.label}: press a new ${showing === 'pad' ? 'button' : 'key'}` : `${row.label}: ${nameOf(row.action)}`}
                onBlur={() => setWaiting(null)}
                onClick={() => { sfx.uiClick(); setWaiting(waiting === row.action ? null : row.action); }}>
                {waiting === row.action ? 'Press' : nameOf(row.action)}
              </button>
            )}
          </dt>
          <dd>{row.label}</dd>
        </div>
      ))}
    </dl>
  );

  /** Those that can be changed come first. The fixed ones have columns of their own, since their names are longer. */
  const lists = (rows: Row<string>[], nameOf: (action: string) => string) => (
    <div key={showing} className="shortcuts">
      {[rows.filter((r) => 'action' in r), rows.filter((r) => 'fixed' in r)].map((part, i) => part.length > 0 && <Fragment key={i}>{list(part, nameOf)}</Fragment>)}
    </div>
  );

  const changed = showing === 'pad' ? differs(buttons, DEFAULT_BUTTONS) : differs(keys, DEFAULT_KEYS);
  return (
    <div className="bindings">
      {showing === 'pad' ? lists(BUTTONS, (a) => buttonName(buttons[a as ButtonAction], pad)) : lists(KEYS, (a) => keyName(keys[a as KeyAction]))}
      <div className="option-actions">
        {pad && hasKeys && (
          <GlideRow className="option-segmented" label="Controls for" chosen={showing}>
            {([['pad', 'Controller'], ['keys', 'Keyboard']] as const).map(([id, name]) => (
              <button key={id} type="button" className={`opt-seg-btn ${id === showing ? 'is-active' : ''}`} aria-pressed={id === showing}
                onClick={() => { sfx.uiClick(); setWaiting(null); setChosen(id); }}>{name}</button>
            ))}
          </GlideRow>
        )}
        {/* Always in its place, so nothing moves when the first key is changed. */}
        <button type="button" className="option-action" disabled={!changed}
          onClick={() => { sfx.uiClick(); onChange(showing === 'pad' ? { buttons: DEFAULT_BUTTONS } : { keys: DEFAULT_KEYS }); }}>Restore Controls</button>
      </div>
    </div>
  );
}
