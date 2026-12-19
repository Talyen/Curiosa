import { REAGENTS, type ReagentId } from '../game/reagents';
import { ReagentArt } from './ReagentArt';

interface SatchelProps {
  reagents: ReagentId[];
  /** The slot being applied, if any. */
  active?: number | null;
  disabled?: boolean;
  onPick: (slot: number) => void;
}

/** The reagents being carried. An empty satchel takes no room on the table. */
export function Satchel({ reagents, active = null, disabled = false, onPick }: SatchelProps) {
  if (!reagents.length) return null;
  return (
    <div className="satchel" role="group" aria-label="Satchel">
      {reagents.map((id, slot) => (
        <button
          key={`${slot}-${id}`}
          type="button"
          className={`satchel-slot ${active === slot ? 'is-active' : ''}`}
          aria-label={REAGENTS[id].name}
          title={REAGENTS[id].name}
          aria-pressed={active === slot}
          disabled={disabled}
          onClick={() => onPick(slot)}
        >
          <ReagentArt id={id} />
        </button>
      ))}
    </div>
  );
}
