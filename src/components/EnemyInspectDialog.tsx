import { useRef } from 'react';
import { X } from 'lucide-react';
import { ELEMENTS } from '../game/data';
import { actName, TIER_NAMES } from '../game/rules';
import { phaseBounds, phaseIndexOf, stageMarks, stagesOf, stagesRule, OVERDUE, threatRule, THREATS } from '../game/threats';
import { affinityRates, TRAITS } from '../game/traits';
import type { Enemy, ThreatId } from '../game/types';
import { ElementSvg } from './FantasyArt';
import { useModalDialog } from './useModalDialog';
import { RichEffectText } from './RichEffectText';

interface EnemyInspectDialogProps {
  open: boolean;
  onClose: () => void;
  enemy: Enemy;
  currentHp: number;
  /** Fifth Omen: resisted cards subtract twice as much. */
  bitterResistance?: boolean;
  earnsDiscard?: boolean;
  threat?: ThreatId | null;
  /** A broken phase has put it off already. */
  overdue?: boolean;
}

export function EnemyInspectDialog({
  open,
  onClose,
  enemy,
  currentHp,
  bitterResistance = false,
  earnsDiscard = true,
  threat = null,
  overdue = false,
}: EnemyInspectDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogProps = useModalDialog(dialogRef, open, onClose);

  const weak = ELEMENTS[enemy.weakness];
  const resist = ELEMENTS[enemy.resistance];
  const totalPhases = stagesOf(enemy);
  const bossPhased = enemy.isBoss && totalPhases > 1;
  const phaseIdx = bossPhased ? phaseIndexOf(enemy, currentHp) : 0;
  const bounds = bossPhased ? phaseBounds(enemy, phaseIdx) : { floor: 0, top: enemy.maxHp, max: enemy.maxHp };
  const health = Math.max(0, Math.ceil(bossPhased ? Math.min(bounds.max, currentHp - bounds.floor) : currentHp));
  const barMax = bossPhased ? bounds.max : enemy.maxHp;

  const rates = affinityRates(enemy, bitterResistance);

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
          <img className="plate-art" src={enemy.art} alt="" decoding="sync" draggable={false} />
          <div className="plate-hp" aria-hidden="true">
            <div className="plate-hp-fill" style={{ transform: `scaleX(${Math.min(1, health / barMax)})` }} />
            {!enemy.isBoss && stageMarks(enemy).map((mark) => <span key={mark} className="hp-notch" style={{ left: `${(mark / enemy.maxHp) * 100}%` }} />)}
          </div>
          <div className="plate-caption">
            <h1 id="enemy-inspect-title" className="plate-name">{enemy.name}</h1>
            <span className="plate-tier">{actName(enemy.act)}{enemy.tier === 'normal' ? '' : `, ${TIER_NAMES[enemy.tier]}`}</span>
          </div>
          <p className="plate-health">
            {bossPhased && <span className="plate-phase">Phase {phaseIdx + 1} of {totalPhases}</span>}
            <strong>{health.toLocaleString()}</strong> of {barMax.toLocaleString()} health
          </p>
          <ul className="plate-facts">
            <li style={{ color: weak.ink }}>
              <ElementSvg element={enemy.weakness} size={15} />
              <span>Weak to {weak.name}</span>
              <span className="plate-rate">{rates.weak} per card</span>
            </li>
            <li style={{ color: resist.ink }}>
              <ElementSvg element={enemy.resistance} size={15} />
              <span>Resists {resist.name}</span>
              <span className="plate-rate">{rates.resist} per card</span>
            </li>
            {enemy.traits.map((t) => (
              <li key={t} className="is-trait"><strong>{TRAITS[t].name}</strong><RichEffectText text={TRAITS[t].rule(enemy)} /></li>
            ))}
            {totalPhases > 1 && <li className="is-trait"><strong>{enemy.isBoss ? 'Phases' : 'Stages'}</strong>{stagesRule(enemy, earnsDiscard)}</li>}
            {threat && <li className="is-trait"><strong>Next, it {THREATS[threat].tell}</strong><RichEffectText text={`${threatRule(threat, enemy)}${overdue ? `\n${OVERDUE}` : ''}`} /></li>}
          </ul>
        </div>
      </div>
    </dialog>
  );
}
