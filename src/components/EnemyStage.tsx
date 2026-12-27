import { takeKept } from '../flight';
import { prefersReducedMotion } from '../motion';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { Coins, Hand, Heart, Scissors, Shield, VolumeX } from 'lucide-react';
import { sfx } from '../audio';
import { ELEMENTS } from '../game/data';
import { stageMarks, stagesOf, stagesRule, THREATS } from '../game/threats';
import { affinityRates, TRAITS } from '../game/traits';
import type { Enemy, ThreatId } from '../game/types';
import { ElementSvg } from './FantasyArt';
import { RollingNumber } from './RollingNumber';
import { Settle } from './Settle';
import { Tooltip } from './Tooltip';
import { TooltipText } from './TooltipText';

/** How long a hand's total takes to reach the opponent, at normal speed. */
export const STRIKE_FLIGHT_MS = 180;

interface EnemyStageProps {
  enemy: Enemy;
  currentHp: number;
  casting: boolean;
  impactDamage: number | null;
  /** What stopped the hit short: Armored, or the end of a stage. */
  impactTag?: 'Armored' | 'Broken' | null;
  damageFlashKey: number;
  screenShake: boolean;
  speedScale: number;
  /** The speed of the hit itself, which a hurried count shortens. */
  hitScale: number;
  vanquished: boolean;
  introKey: number;
  /** Plays spent, from 0 to 1 at the last one. */
  menace: number;
  /** What it did after the hand: health it restored, a threat it carried out, or both. */
  answer: { healed: number; deed: ThreatId | null; key: number } | null;
  earnsDiscard?: boolean;
  /** What it will do after the next play, and whether it is braced against that play. */
  threat?: ThreatId | null;
  braced?: boolean;
  /** Fifth Omen: resisted cards subtract twice as much. */
  bitterResistance?: boolean;
  /** Whether the chosen cards strike the weakness or meet the resistance. */
  meets?: { weakness: boolean; resistance: boolean };
  /** Out of sight, to prepare the effects. It arrives without a sound. */
  rehearsing?: boolean;
  onInspect: () => void;
}

export function EnemyStage({
  enemy,
  currentHp,
  casting,
  impactDamage,
  impactTag = null,
  damageFlashKey,
  screenShake,
  speedScale,
  hitScale,
  vanquished,
  introKey,
  menace,
  answer,
  earnsDiscard = true,
  threat = null,
  braced = false,
  bitterResistance = false,
  meets,
  rehearsing = false,
  onInspect,
}: EnemyStageProps) {
  const stageRef = useRef<HTMLElement>(null);
  // Every opponent is dealt onto the table. A boss looms over it first, then drops into place.
  // One already seen in the shop sets out from its picture there, so it is plainly the same one.
  useLayoutEffect(() => {
    if (prefersReducedMotion()) return;
    // While it is larger than its place, its name would lie over the words beneath, so that is set down after it lands.
    const nameAfter = (ms: number) => stageRef.current?.querySelector('.enemy-intro')?.animate(
      [{ opacity: 0, translate: '0 -6px' }, { opacity: 1, translate: '0 0' }],
      { duration: 240 * speedScale, delay: ms * speedScale, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' }
    );
    const seen = rehearsing ? null : takeKept(`foe-${enemy.id}`);
    const stage = stageRef.current?.getBoundingClientRect();
    const card = stageRef.current?.querySelector('.monster-card')?.getBoundingClientRect();
    if (seen && stage && card?.width) {
      const size = seen.width / card.width;
      const middle = (box: DOMRect) => [box.left + box.width / 2, box.top + box.height / 2];
      const [[sx, sy], [cx, cy], [fx, fy]] = [stage, card, seen].map(middle);
      const start = `translate(${fx - sx - size * (cx - sx)}px, ${fy - sy - size * (cy - sy)}px) scale(${size})`;
      const { isBoss } = enemy;
      const elite = enemy.tier === 'elite';
      const [length, lands] = isBoss ? [1000, 0.8] : elite ? [620, 0.76] : [540, 0.76];
      // It swells no wider than the window, which it nearly fills on a phone.
      const loom = Math.min(isBoss ? 1.3 : elite ? 1.13 : 1.07, Math.max(1, (window.innerWidth - 8) / card.width));
      const crossing = stageRef.current!.animate(
        [
          { transform: start, zIndex: 40, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' },
          { transform: `translate(0, ${isBoss ? 0 : -10}px) scale(${loom})`, offset: isBoss ? 0.5 : 0.56, easing: 'cubic-bezier(0.6, 0, 0.9, 0.5)' },
          { transform: 'translate(0, 0) scale(0.985)', zIndex: 40, offset: lands, easing: 'ease-out' },
          { transform: 'none' },
        ],
        { duration: length * speedScale }
      );
      nameAfter(length * lands);
      const landing = window.setTimeout(() => (isBoss ? sfx.bossArrive() : sfx.opponentArrive(elite)), length * lands * speedScale);
      return () => {
        crossing.cancel();
        window.clearTimeout(landing);
      };
    }
    if (!enemy.isBoss) {
      const elite = enemy.tier === 'elite';
      const arrival = stageRef.current?.animate(
        [
          { transform: `translateY(-26px) scale(${elite ? 1.14 : 1.06})`, opacity: 0, easing: 'cubic-bezier(0.5, 0, 0.8, 0.5)' },
          { transform: 'translateY(2px) scale(0.99)', opacity: 1, offset: 0.62, easing: 'ease-out' },
          { transform: 'none' },
        ],
        { duration: (elite ? 560 : 440) * speedScale }
      );
      const landing = window.setTimeout(() => !rehearsing && sfx.opponentArrive(elite), (elite ? 340 : 265) * speedScale);
      return () => {
        arrival?.cancel();
        window.clearTimeout(landing);
      };
    }
    nameAfter(800);
    const arrival = stageRef.current?.animate(
      [
        { transform: 'scale(1.55)', opacity: 0, easing: 'ease-out' },
        { transform: 'scale(1.4)', opacity: 1, offset: 0.4, easing: 'cubic-bezier(0.6, 0, 0.9, 0.5)' },
        { transform: 'scale(0.98)', offset: 0.8, easing: 'ease-out' },
        { transform: 'scale(1)' },
      ],
      { duration: 1000 * speedScale }
    );
    const landing = window.setTimeout(() => !rehearsing && sfx.bossArrive(), 800 * speedScale);
    return () => {
      arrival?.cancel();
      window.clearTimeout(landing);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [introKey]);

  // A hand that doesn't finish it brings it a step closer.
  const lastMenace = useRef(menace);
  useEffect(() => {
    const closer = menace > lastMenace.current;
    lastMenace.current = menace;
    if (!closer || prefersReducedMotion()) return;
    stageRef.current?.animate(
      [
        { scale: '1' },
        { scale: '0.985', offset: 0.2, easing: 'cubic-bezier(0.5, 0, 0.8, 0.4)' },
        { scale: String(1.04 + 0.03 * menace), offset: 0.5, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        { scale: '1' },
      ],
      { duration: 620 * speedScale }
    );
  }, [menace, speedScale]);

  // Ease into the centered scoring layout independently of the hit recoil.
  const previousTop = useRef<number | null>(null);
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const top = stage.getBoundingClientRect().top;
    const delta = (previousTop.current ?? top) - top;
    previousTop.current = top;
    if (!delta || prefersReducedMotion()) return;
    const movement = stage.animate(
      [{ translate: `0 ${delta}px` }, { translate: '0 0' }],
      { duration: 260 * speedScale, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );
    return () => movement.cancel();
  }, [casting, speedScale]);

  // The hand's total flies from the felt, lands here, holds long enough to read, and lifts away.
  const burstRef = useRef<HTMLDivElement>(null);
  const hitWeight = impactDamage === null ? 0 : Math.min(1, impactDamage / enemy.maxHp);
  useLayoutEffect(() => {
    const burst = burstRef.current;
    if (!burst || prefersReducedMotion()) return;
    const source = document.querySelector('[data-score-total]')?.getBoundingClientRect();
    const rest = burst.getBoundingClientRect();
    const dx = source ? source.left + source.width / 2 - (rest.left + rest.width / 2) : 0;
    const dy = source ? source.top + source.height / 2 - (rest.top + rest.height / 2) : 60;
    const total = STRIKE_FLIGHT_MS + 760;
    const land = STRIKE_FLIGHT_MS / total;
    burst.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(0.7)`, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
        { transform: 'translate(0, 0) scale(1.22)', offset: land, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        { transform: 'translate(0, 0) scale(1)', offset: land + 0.2 },
        { transform: 'translate(0, 0) scale(1)', opacity: 1, offset: 0.8, easing: 'ease-in' },
        { transform: 'translate(0, -18px) scale(1)', opacity: 0 },
      ],
      { duration: total * hitScale, fill: 'forwards' }
    );
  }, [impactDamage === null]);

  // Recoil and flash without remounting the opponent, so the health bar glides across every hit.
  // Heavier hits throw it further.
  const flashRef = useRef<HTMLSpanElement>(null);
  const ringRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (impactDamage === null || prefersReducedMotion()) return;
    flashRef.current?.animate(
      vanquished
        ? [{ opacity: 0.75 }, { opacity: 0.6, offset: 0.25 }, { opacity: 0 }]
        : [{ opacity: 0.35 + hitWeight * 0.35 }, { opacity: 0 }],
      { duration: (vanquished ? 380 : 240) * hitScale, easing: 'ease-out' }
    );
    if (vanquished) {
      // The finishing blow: the number punches, and a ring of light leaves the card.
      burstRef.current?.animate(
        [{ scale: '1' }, { scale: '1.3', offset: 0.25 }, { scale: '1' }],
        { duration: 420 * hitScale, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
      ringRef.current?.animate(
        [{ transform: 'scale(1)', opacity: 0.9 }, { transform: `scale(${enemy.isBoss ? 1.5 : 1.3})`, opacity: 0 }],
        { duration: (enemy.isBoss ? 760 : 520) * hitScale, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
    } else if (impactTag === 'Broken') {
      ringRef.current?.animate(
        [{ transform: 'scale(1)', opacity: 0.8 }, { transform: 'scale(1.18)', opacity: 0 }],
        { duration: 460 * hitScale, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
    }
    if (!stageRef.current) return;
    // Only a heavy hit or the last one is felt through the whole table.
    const jolt = screenShake ? (vanquished ? (enemy.isBoss ? 7 : 5) : hitWeight >= 0.4 ? 1 + hitWeight * 3 : 0) : 0;
    if (jolt) {
      stageRef.current.closest('.felt-arena')?.animate(
        [
          { translate: '0 0' },
          { translate: `0 ${jolt}px`, offset: 0.2 },
          { translate: `0 ${-jolt * 0.5}px`, offset: 0.5 },
          { translate: '0 0' },
        ],
        { duration: 280 * hitScale, easing: 'ease-out' }
      );
    }
    if (vanquished) {
      // Struck, it hangs for a moment at the far end of the blow before it gives way.
      const blow = stageRef.current.animate(
        [
          { transform: 'translate(0, 0) scale(1)' },
          { transform: 'translate(-6px, -16px) scale(0.95) rotate(1.5deg)', offset: 0.14 },
          { transform: 'translate(-6px, -16px) scale(0.95) rotate(1.5deg)', offset: 0.5 },
          { transform: 'translate(4px, 3px) scale(1)', offset: 0.8 },
          { transform: 'translate(0, 0) scale(1)' },
        ],
        { duration: (enemy.isBoss ? 520 : 360) * hitScale, easing: 'ease-out' }
      );
      return () => blow.cancel();
    }
    const k = 0.5 + hitWeight * 1.5;
    const recoil = stageRef.current.animate(
      [
        { transform: 'translate(0, 0) scale(1)' },
        { transform: `translate(${-4 * k}px, ${-9 * k}px) scale(${1 - 0.02 * k})`, offset: 0.18 },
        { transform: `translate(${5 * k}px, ${3 * k}px) scale(${1 + 0.01 * k})`, offset: 0.45 },
        { transform: `translate(${-2 * k}px, 0) scale(1)`, offset: 0.7 },
        { transform: 'translate(0, 0) scale(1)' },
      ],
      { duration: 340 * hitScale, easing: 'ease-out' }
    );
    return () => recoil.cancel();
    // Runs once for each hit, as it lands.
  }, [damageFlashKey]);

  const hpPct = Math.max(0, Math.min(100, (currentHp / enemy.maxHp) * 100));
  const weak = ELEMENTS[enemy.weakness];
  const resist = ELEMENTS[enemy.resistance];
  const rates = affinityRates(enemy, bitterResistance);

  return (
    <section
      ref={stageRef}
      className={`enemy-card-stage ${enemy.isBoss ? 'is-boss' : enemy.tier === 'elite' ? 'is-elite' : ''} ${vanquished ? 'is-vanquished' : ''}`}
      aria-label={`Enemy: ${enemy.name}`}
    >
      <span ref={ringRef} className="monster-ring" aria-hidden="true" />
      {/* The hit, as it lands */}
      {impactDamage !== null && (
        <div
          ref={burstRef}
          className={`enemy-impact ${impactTag ? 'is-stopped' : ''}`}
          style={{ '--hit': hitWeight } as React.CSSProperties}
          aria-live="polite"
        >
          <span>{impactDamage.toLocaleString()}</span>
          {impactTag && <span className="enemy-impact-tag">{impactTag === 'Broken' ? (earnsDiscard ? 'Broken. +1 Discard' : 'Stage broken') : impactTag}</span>}
        </div>
      )}
      {answer && (
        <div key={`answer-${answer.key}`} className="enemy-impact-float is-heal" aria-live="polite">
          {answer.healed > 0 && <span>+{answer.healed.toLocaleString()}</span>}
          {answer.deed && answer.deed !== 'mend' && <span className="enemy-deed">{THREATS[answer.deed].done}</span>}
        </div>
      )}

      {/* Full-art 4:3 landscape monster card (hover to quick-peek, click to inspect) */}
      <Tooltip
        preferred="right"
        triggerMode="hover"
        disabled={casting || vanquished}
        content={
          <TooltipText title={enemy.name}>
            <div className="curiosa-tooltip-chips">
              <span
                className="enemy-intro-chip is-weak"
                style={{ color: weak.color, borderColor: weak.border }}
              >
                <ElementSvg element={enemy.weakness} size={16} />
                <span>Weak to {weak.name}, {rates.weak}</span>
              </span>
              <span className="enemy-intro-chip is-resist" style={{ color: resist.color }}>
                <ElementSvg element={enemy.resistance} size={16} />
                <span>Resists {resist.name}, {rates.resist}</span>
              </span>
            </div>
            {(enemy.traits.length > 0 || threat || stagesOf(enemy) > 1) && (
              <ul className="curiosa-tooltip-traits">
                {enemy.traits.map((t) => (
                  <li key={t} className="curiosa-tooltip-trait">
                    <strong>{TRAITS[t].name}</strong>
                    <span>{TRAITS[t].rule(enemy)}</span>
                  </li>
                ))}
                {stagesOf(enemy) > 1 && <li className="curiosa-tooltip-trait"><strong>Stages</strong><span>{stagesRule(enemy, earnsDiscard)}</span></li>}
                {threat && <li className="curiosa-tooltip-trait"><strong>Next</strong><span>{THREATS[threat].rule}</span></li>}
              </ul>
            )}
          </TooltipText>
        }
      >
        <button
          type="button"
          className="monster-card is-full-art"
          disabled={casting || vanquished}
          onClick={onInspect}
          aria-label={`Inspect ${enemy.name}, ${Math.ceil(Math.max(0, currentHp)).toLocaleString()} of ${enemy.maxHp.toLocaleString()} health${enemy.traits.length ? `, ${enemy.traits.map((t) => TRAITS[t].name).join(', ')}` : ''}${threat ? `. ${THREATS[threat].rule}` : ''}${braced ? '. This play deals 25% less' : ''}`}
        >
          <span className="monster-lean" style={{ '--menace': menace } as React.CSSProperties}>
            <img className="monster-full-art" src={enemy.art} alt="" decoding="sync" draggable={false} />
          </span>
          <span className="monster-pall" aria-hidden="true" />
          <span ref={flashRef} className="monster-flash" aria-hidden="true" />
          {enemy.traits.length > 0 && (
            <span className="monster-trait-marks" aria-hidden="true">
              {enemy.traits.map((t) => <span key={t} className="monster-trait-mark" />)}
            </span>
          )}

          <Settle host={stageRef} things=".monster-threat" />
          {(casting ? threat && impactTag === 'Broken' : threat || braced) && (
            <span key={threat ?? 'braced'} className="monster-threat" data-stopped={casting || undefined} aria-hidden="true">
              {threat && (
                <span className="monster-intent-chip">
                  {threat === 'snatch' ? <Hand size={13} /> :
                   threat === 'steal' ? <Coins size={13} /> :
                   threat === 'sap' ? <Scissors size={13} /> :
                   threat === 'brace' ? <Shield size={13} /> :
                   threat === 'mend' ? <Heart size={13} /> :
                   <VolumeX size={13} />}
                  <span>{threat === 'brace' ? 'Braces after this play' : 'Next: ' + THREATS[threat].tell}</span>
                </span>
              )}
              {braced && !casting && (
                <span className="monster-braced monster-intent-chip">
                  <Shield size={13} />
                  <span>This play deals 25% less</span>
                </span>
              )}
            </span>
          )}

          {/* Embedded full-width HP bar flush on bottom of the frame */}
          <div className={`monster-embedded-hp ${stagesOf(enemy) === 2 ? 'is-halved' : ''}`} aria-hidden="true">
            <div className="hp-trail" style={{ transform: `scaleX(${hpPct / 100})` }} />
            <div className="hud-hp-fill" style={{ transform: `scaleX(${hpPct / 100})` }} />
            {stageMarks(enemy).map((mark) => (
              <span key={mark} className={`hp-notch ${currentHp <= mark ? 'is-broken' : ''}`} style={{ left: `${(mark / enemy.maxHp) * 100}%` }} />
            ))}
            <span className="monster-hp-count"><RollingNumber value={Math.max(0, Math.ceil(currentHp))} duration={Math.round(180 * hitScale)} /></span>
          </div>
        </button>
      </Tooltip>

      <div className={`enemy-intro ${casting ? '' : 'is-visible'}`} aria-hidden={casting}>
        <div className="enemy-intro-name">{enemy.name}</div>
        <div className="enemy-intro-affinities">
          <span
            className={`enemy-intro-chip is-weak ${meets?.weakness ? 'is-met' : ''}`}
            style={{ color: weak.color }}
            title={`Weak to ${weak.name} (${rates.weak})`}
            aria-label={`Weak to ${weak.name}, ${rates.weak}`}
          >
            <ElementSvg element={enemy.weakness} size={17} />
            <span>Weak {rates.weak}</span>
          </span>
          <span
            key={enemy.resistance}
            className={`enemy-intro-chip is-resist ${meets?.resistance ? 'is-met' : ''}`}
            style={{ color: resist.color }}
            title={`Resists ${resist.name} (${rates.resist})`}
            aria-label={`Resists ${resist.name}, ${rates.resist}`}
          >
            <ElementSvg element={enemy.resistance} size={17} />
            <span>Resists {rates.resist}</span>
          </span>
          {enemy.traits.length > 0 && (
            <span className="enemy-intro-traits">
              {enemy.traits.map((t) => (
                <button key={t} type="button" className="enemy-intro-chip is-trait" disabled={casting} onClick={onInspect}>{TRAITS[t].name}</button>
              ))}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
