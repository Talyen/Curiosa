import { useRef } from 'react';
import { ShieldAlert, Skull, X } from 'lucide-react';
import { ELEMENTS } from '../game/data';
import { ACT_NAMES, TIER_NAMES } from '../game/rules';
import { TRAITS } from '../game/traits';
import { Enemy } from '../game/types';
import { ElementSvg } from './FantasyArt';
import { useModalDialog } from './useModalDialog';

interface EnemyInspectDialogProps {
  open: boolean;
  onClose: () => void;
  enemy: Enemy;
  currentHp: number;
  plays: number;
  discards: number;
  /** Fifth Omen: resisted cards subtract twice as much. */
  bitterResistance?: boolean;
}

export function EnemyInspectDialog({
  open,
  onClose,
  enemy,
  currentHp,
  plays,
  discards,
  bitterResistance = false,
}: EnemyInspectDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogProps = useModalDialog(dialogRef, open, onClose);

  const weak = ELEMENTS[enemy.weakness];
  const resist = ELEMENTS[enemy.resistance];
  const hpPct = currentHp > 0 ? Math.max(1, Math.min(100, Math.round((currentHp / enemy.maxHp) * 100))) : 0;

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog options-dialog"
      aria-labelledby="enemy-inspect-title"
      {...dialogProps}
    >
      <div className="guide-dialog-inner">
        <div className="guide-header">
          <h1 id="enemy-inspect-title" className="guide-title inspect-enemy-title">
            {enemy.isBoss && <Skull size={18} className="inspect-boss-icon" />}
            <span>{enemy.name}</span>
          </h1>
          <form method="dialog">
            <button type="submit" className="icon-close-btn" aria-label="Close enemy details" autoFocus>
              <X size={18} />
            </button>
          </form>
        </div>

        <div className="guide-body">
          <img className="inspect-art" src={enemy.art} alt="" />
          <div className="inspect-status-col">
            <div className="inspect-hp-label">Vitality · {hpPct}%</div>
            <div className="enemy-stage-hp-bar">
              <div className="hud-hp-fill" style={{ width: `${hpPct}%` }} />
            </div>
          </div>

          <div className="inspect-affinities">
            <div className="inspect-aff-row">
              <span className="inspect-aff-label">Weakness</span>
              <span
                className="hud-aff-chip is-weak"
                style={{ color: weak.color, borderColor: weak.border }}
              >
                <ElementSvg element={enemy.weakness} size={13} />
                <span>{weak.name} (+25% / card)</span>
              </span>
            </div>

            <div className="inspect-aff-row">
              <span className="inspect-aff-label">Resistance</span>
              <span className="hud-aff-chip is-resist" style={{ color: resist.color }}>
                <ElementSvg element={enemy.resistance} size={13} />
                <span>{resist.name} ({bitterResistance ? '-50%' : '-25%'} / card)</span>
              </span>
            </div>
          </div>

          {enemy.traits.length > 0 && (
            <ul className="inspect-traits">
              {enemy.traits.map((t) => (
                <li key={t} className="inspect-trait">
                  <span className="inspect-trait-name">{TRAITS[t].name}</span>
                  <span className="inspect-trait-rule">{TRAITS[t].rule(enemy)}</span>
                </li>
              ))}
            </ul>
          )}

          <div className={`inspect-boss-rule ${enemy.isBoss ? 'is-boss' : ''}`}>
            {enemy.isBoss && <ShieldAlert size={14} />}
            <span>
              {ACT_NAMES[enemy.act]} · {TIER_NAMES[enemy.tier]} · {plays} {plays === 1 ? 'play' : 'plays'} · {discards} {discards === 1 ? 'discard' : 'discards'}
            </span>
          </div>
        </div>
      </div>
    </dialog>
  );
}
