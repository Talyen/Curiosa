import { useRef } from 'react';
import { ELEMENTS } from '../game/data';
import { actName, bossRule, TIER_NAMES } from '../game/rules';
import { abilityOf, phaseBounds, phaseIndexOf, stageMarks, stagesOf, stagesRule, staggerPays, moveRule } from '../game/threats';
import { affinityRates, TRAITS } from '../game/traits';
import discardCoin from '../assets/effects/coin-discard.webp';
import type { ArcanaCard, ElementType, Enemy, ThreatId } from '../game/types';
import { SerpentSkin } from './Ailments';
import { ElementSvg } from './FantasyArt';
import { MoveScene } from './MoveScene';
import { useModalDialog } from './useModalDialog';
import { enemyRoomOf } from '../rooms';
import { RichEffectText } from './RichEffectText';
import { WayOut } from './WayOut';
import './enemy-held.css';

interface EnemyInspectDialogProps {
  open: boolean;
  onClose: () => void;
  enemy: Enemy;
  currentHp: number;
  /** Fifth Omen: resisted cards subtract twice as much. */
  bitterResistance?: boolean;
  omen?: number;
  threat?: ThreatId | null;
  /** A broken phase has put it off already. */
  overdue?: boolean;
  /** It won't stagger or fall until its move is answered. */
  holding?: boolean;
  /** What it will resist once staggered. */
  nextResistance?: ElementType;
  /** The cards in hand it is after. */
  marked?: ArcanaCard[];
}

export function EnemyInspectDialog({
  open,
  onClose,
  enemy,
  currentHp,
  bitterResistance = false,
  omen = 0,
  threat = null,
  overdue = false,
  holding = false,
  nextResistance,
  marked,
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

  const rates = affinityRates(bitterResistance);
  const stagger = stagesRule(enemy, currentHp, { omen, threat, overdue });
  const pays = staggerPays(enemy, currentHp, omen);

  return (
    // A look in the middle of a fight, so a press anywhere puts it away.
    <dialog
      ref={dialogRef}
      className="enemy-plate is-felt"
      aria-labelledby="enemy-inspect-title"
      {...dialogProps}
      onClick={() => dialogRef.current?.close()}
    >
      <img className="plate-room" src={enemyRoomOf(enemy.art)} alt="" decoding="sync" draggable={false} />
      <div className="plate-held">
        {/* The serpent keeps the skin it wears in the fight, since its color is its Weakness. */}
        {abilityOf(enemy.id)?.id === 'bite'
          ? <span className="plate-art is-skinned"><SerpentSkin art={enemy.art} color={weak.color} /></span>
          : <img className="plate-art" src={enemy.art} alt="" decoding="sync" draggable={false} />}
        <div className="plate-words">
          <h1 id="enemy-inspect-title" className="plate-name">{enemy.name}</h1>
          <span className="plate-tier">{actName(enemy.act)}{enemy.isBoss ? `, ${TIER_NAMES.boss}. ${bossRule(enemy, omen)}` : ''}</span>
          <p className="plate-health">
            {bossPhased && <span className="plate-phase">Health bar {phaseIdx + 1} of {totalPhases}</span>}
            <strong>{health.toLocaleString()}</strong> of {barMax.toLocaleString()} health
          </p>
          <div className="plate-hp" aria-hidden="true">
            <div className="plate-hp-fill" style={{ transform: `scaleX(${Math.min(1, health / barMax)})` }} />
            {!enemy.isBoss && stageMarks(enemy).map((mark) => <span key={mark} className={`hp-notch ${currentHp <= mark ? 'is-broken' : ''}`} style={{ left: `${(mark / enemy.maxHp) * 100}%` }} />)}
            {pays && <img className="hp-coin" src={discardCoin} alt="" style={{ left: `${enemy.isBoss ? 0 : (stageMarks(enemy).find((mark) => currentHp > mark)! / enemy.maxHp) * 100}%` }} />}
          </div>
          <ul className="plate-facts">
            <li className="plate-meets" style={{ color: weak.color }}>
              <ElementSvg element={enemy.weakness} size={18} /><span className="plate-meets-name">Weak to {weak.name}</span><span className="plate-rate">Whole hand {rates.weak} per card</span>
            </li>
            <li className="plate-meets" style={{ color: resist.color }}>
              <ElementSvg element={enemy.resistance} size={18} /><span className="plate-meets-name">Resists {resist.name}{nextResistance && <>, then <span style={{ color: ELEMENTS[nextResistance].color }}>{ELEMENTS[nextResistance].name}</span></>}</span><span className="plate-rate">Whole hand {rates.resist} per card</span>
            </li>
            {threat && <li className="is-trait"><strong className="plate-next">Next</strong><RichEffectText text={moveRule(threat, enemy, { overdue, holding })} /><MoveScene threat={threat} marked={marked} /></li>}
            {enemy.traits.map((t) => (
              <li key={t} className="is-trait"><strong>{TRAITS[t].name}</strong><RichEffectText text={TRAITS[t].rule(enemy)} /></li>
            ))}
            {stagger && <li className="is-trait"><strong>Stagger</strong>{stagger}</li>}
          </ul>
        </div>
      </div>
      <WayOut to="back" autoFocus />
    </dialog>
  );
}
