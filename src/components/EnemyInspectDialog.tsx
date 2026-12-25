import { useRef } from 'react';
import { X } from 'lucide-react';
import { ELEMENTS } from '../game/data';
import { actName, TIER_NAMES } from '../game/rules';
import { TRAITS } from '../game/traits';
import { Enemy } from '../game/types';
import { ElementSvg } from './FantasyArt';
import { useModalDialog } from './useModalDialog';

interface EnemyInspectDialogProps {
  open: boolean;
  onClose: () => void;
  enemy: Enemy;
  currentHp: number;
  /** Fifth Omen: resisted cards subtract twice as much. */
  bitterResistance?: boolean;
}

export function EnemyInspectDialog({
  open,
  onClose,
  enemy,
  currentHp,
  bitterResistance = false,
}: EnemyInspectDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogProps = useModalDialog(dialogRef, open, onClose);

  const weak = ELEMENTS[enemy.weakness];
  const resist = ELEMENTS[enemy.resistance];
  const health = Math.max(0, Math.ceil(currentHp));

  const rate = bitterResistance ? '50%' : '25%';

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog enemy-plate"
      aria-labelledby="enemy-inspect-title"
      {...dialogProps}
    >
      <div className="guide-dialog-inner">
        <form method="dialog" className="guide-header">
          <button type="submit" className="icon-close-btn" aria-label="Close enemy details" autoFocus>
            <X size={18} />
          </button>
        </form>

        <div className="guide-body">
          <img className="plate-art" src={enemy.art} alt="" />
          <div className="plate-hp" aria-hidden="true">
            <div className="plate-hp-fill" style={{ transform: `scaleX(${Math.min(1, health / enemy.maxHp)})` }} />
          </div>
          <div className="plate-caption">
            <h1 id="enemy-inspect-title" className="plate-name">{enemy.name}</h1>
            <span className="plate-tier">{actName(enemy.act)}{enemy.tier === 'normal' ? '' : `, ${TIER_NAMES[enemy.tier]}`}</span>
          </div>
          <p className="plate-health"><strong>{health.toLocaleString()}</strong> of {enemy.maxHp.toLocaleString()} health</p>
          <ul className="plate-facts">
            <li style={{ color: weak.ink }}>
              <ElementSvg element={enemy.weakness} size={15} />
              <span>Weak to {weak.name}</span>
              <span className="plate-rate">+25% per card</span>
            </li>
            <li style={{ color: resist.ink }}>
              <ElementSvg element={enemy.resistance} size={15} />
              <span>Resists {resist.name}</span>
              <span className="plate-rate">−{rate} per card</span>
            </li>
            {enemy.traits.map((t) => (
              <li key={t} className="is-trait"><strong>{TRAITS[t].name}</strong>{TRAITS[t].rule(enemy)}</li>
            ))}
          </ul>
        </div>
      </div>
    </dialog>
  );
}
