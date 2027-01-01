import type { CSSProperties, ReactNode } from 'react';
import { REAGENTS, type ReagentId } from '../game/reagents';
import { usePile } from '../usePile';
import { ReagentCards } from './KeywordCards';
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
  /** In the shop, the pile lies open while something in it has to go. */
  spread?: boolean;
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
  spread = false,
  preferredPlacement = 'top',
  onPick,
  foot,
}: SatchelProps) {
  const free = Math.max(0, seats - reagents.length);
  const pile = usePile(reagents.length, spread || active !== null);
  if (!reagents.length && !free) return null;
  return (
    <div ref={foot ? pile.ref : undefined} className="satchel" role="group" aria-label="Satchel" data-spread={(foot && pile.open) || undefined}>
      {reagents.map((id, slot) => {
        const reagent = REAGENTS[id];
        // Known by what it is, not where it stands, so the rest can close up when one goes.
        const key = `${id}-${reagents.slice(0, slot).filter((other) => other === id).length}`;
        const jar = (
          <Tooltip
            key={key}
            triggerMode="long-press"
            preferred={preferredPlacement}
            disabled={disabled || active === slot || Boolean(foot && !pile.settled)}
            summoned={Boolean(foot) && pile.asks(`reagent-${slot}-${id}`)}
            content={<TooltipText title={reagent.name} rule={reagent.rule}><ReagentCards id={id} /></TooltipText>}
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
        return foot ? <div key={key} className="carried-spot" style={{ '--i': slot } as CSSProperties}>{jar}{foot(id, slot)}</div> : jar;
      })}
      {Array.from({ length: free }, (_, i) => <span key={`free-${i}`} className="satchel-slot is-free" aria-hidden="true" />)}
    </div>
  );
}
