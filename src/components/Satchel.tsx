import { REAGENTS, type ReagentId } from '../game/reagents';
import { ReagentArt } from './ReagentArt';
import { RichEffectText } from './RichEffectText';
import { Tooltip, type TooltipPlacement } from './Tooltip';

interface SatchelProps {
  reagents: ReagentId[];
  /** The slot being applied, if any. */
  active?: number | null;
  disabled?: boolean;
  preferredPlacement?: TooltipPlacement;
  onPick: (slot: number) => void;
}

/** The reagents being carried. An empty satchel takes no room on the table. */
export function Satchel({
  reagents,
  active = null,
  disabled = false,
  preferredPlacement = 'top',
  onPick,
}: SatchelProps) {
  if (!reagents.length) return null;
  return (
    <div className="satchel" role="group" aria-label="Satchel">
      {reagents.map((id, slot) => {
        const reagent = REAGENTS[id];
        return (
          <Tooltip
            key={`${slot}-${id}`}
            triggerMode="long-press"
            preferred={preferredPlacement}
            disabled={disabled || active === slot}
            content={
              <>
                <div className="curiosa-tooltip-head">
                  <strong className="curiosa-tooltip-title">{reagent.name}</strong>
                </div>
                <p>
                  <RichEffectText text={reagent.rule} />
                </p>
              </>
            }
          >
            <button
              type="button"
              className={`satchel-slot ${active === slot ? 'is-active' : ''}`}
              aria-label={reagent.name}
              aria-pressed={active === slot}
              disabled={disabled}
              onClick={() => onPick(slot)}
            >
              <ReagentArt id={id} />
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}
