import type { ReactNode } from 'react';
import { REAGENTS, type ReagentId } from '../game/reagents';
import { ReagentArt } from './ReagentArt';
import { Tooltip, type TooltipPlacement } from './Tooltip';
import { TooltipText } from './TooltipText';

interface SatchelProps {
  reagents: ReagentId[];
  /** The slot being applied, if any. */
  active?: number | null;
  disabled?: boolean;
  /** How many can be carried. The shop marks the free places. */
  seats?: number;
  preferredPlacement?: TooltipPlacement;
  onPick: (slot: number, button: HTMLButtonElement) => void;
  /** What hangs under each one: in the shop, its sale. */
  foot?: (id: ReagentId, slot: number) => ReactNode;
}

/** The reagents being carried. An empty satchel takes no room on the table. */
export function Satchel({
  reagents,
  active = null,
  disabled = false,
  seats = 0,
  preferredPlacement = 'top',
  onPick,
  foot,
}: SatchelProps) {
  const free = Math.max(0, seats - reagents.length);
  if (!reagents.length && !free) return null;
  return (
    <div className="satchel" role="group" aria-label="Satchel">
      {reagents.map((id, slot) => {
        const reagent = REAGENTS[id];
        // Known by what it is, not where it stands, so the rest can close up when one goes.
        const key = `${id}-${reagents.slice(0, slot).filter((other) => other === id).length}`;
        const jar = (
          <Tooltip
            key={key}
            triggerMode="long-press"
            preferred={preferredPlacement}
            disabled={disabled || active === slot}
            content={<TooltipText title={reagent.name} rule={reagent.rule} />}
          >
            <button
              type="button"
              data-keep={`reagent-${slot}-${id}`}
              className={`satchel-slot ${active === slot ? 'is-active' : ''}`}
              aria-label={reagent.name}
              aria-pressed={active === slot}
              disabled={disabled}
              onClick={(event) => onPick(slot, event.currentTarget)}
            >
              <ReagentArt id={id} />
            </button>
          </Tooltip>
        );
        return foot ? <div key={key} className="carried-spot">{jar}{foot(id, slot)}</div> : jar;
      })}
      {Array.from({ length: free }, (_, i) => <span key={`free-${i}`} className="satchel-slot is-free" aria-hidden="true" />)}
    </div>
  );
}
