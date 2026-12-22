import { prefersReducedMotion } from '../motion';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ELEMENTS } from '../game/data';
import { actName, TIER_NAMES } from '../game/rules';
import { TRAITS } from '../game/traits';
import { Enemy } from '../game/types';
import { ElementSvg } from './FantasyArt';
import { Tooltip } from './Tooltip';

/** How long a hand's total takes to reach the opponent, at normal speed. */
export const STRIKE_FLIGHT_MS = 180;

interface EnemyStageProps {
  enemy: Enemy;
  currentHp: number;
  casting: boolean;
  impactDamage: number | null;
  /** Armored capped the hit below its full damage. */
  impactArmored?: boolean;
  damageFlashKey: number;
  screenShake: boolean;
  speedScale: number;
  vanquished: boolean;
  introKey: number;
  /** Health a Mending enemy just restored. */
  heal: { amount: number; key: number } | null;
  /** Fifth Omen: resisted cards subtract twice as much. */
  bitterResistance?: boolean;
  onInspect: () => void;
}

export function EnemyStage({
  enemy,
  currentHp,
  casting,
  impactDamage,
  impactArmored = false,
  damageFlashKey,
  screenShake,
  speedScale,
  vanquished,
  introKey,
  heal,
  bitterResistance = false,
  onInspect,
}: EnemyStageProps) {
  const stageRef = useRef<HTMLElement>(null);
  // Introduce each opponent once: name and affinities rise under the card, then the table settles.
  const [introVisible, setIntroVisible] = useState(true);
  useEffect(() => {
    setIntroVisible(true);
    // Traits add a line to read, so they keep the introduction up longer.
    const hold = 2600 + enemy.traits.length * 900;
    const t = window.setTimeout(() => setIntroVisible(false), Math.round(hold * Math.max(speedScale, 0.75)));
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [introKey]);
  useEffect(() => {
    if (casting) setIntroVisible(false);
  }, [casting]);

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
      { duration: total * speedScale, fill: 'forwards' }
    );
  }, [impactDamage === null]);

  // Recoil and flash without remounting the opponent, so the health bar glides across every hit.
  // Heavier hits throw it further.
  const flashRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (impactDamage === null || prefersReducedMotion()) return;
    flashRef.current?.animate(
      [{ opacity: 0.75 }, { opacity: 0 }],
      { duration: 240 * speedScale, easing: 'ease-out' }
    );
    if (!screenShake || !stageRef.current) return;
    const k = 0.6 + hitWeight * 1.2;
    const recoil = stageRef.current.animate(
      [
        { transform: 'translate(0, 0) scale(1)' },
        { transform: `translate(${-4 * k}px, ${-9 * k}px) scale(${1 - 0.02 * k})`, offset: 0.18 },
        { transform: `translate(${5 * k}px, ${3 * k}px) scale(${1 + 0.01 * k})`, offset: 0.45 },
        { transform: `translate(${-2 * k}px, 0) scale(1)`, offset: 0.7 },
        { transform: 'translate(0, 0) scale(1)' },
      ],
      { duration: 340 * speedScale, easing: 'ease-out' }
    );
    return () => recoil.cancel();
    // Runs once for each hit, as it lands.
  }, [damageFlashKey]);

  const hpPct = Math.max(0, Math.min(100, (currentHp / enemy.maxHp) * 100));
  const hpPctLabel = currentHp > 0 ? Math.max(1, Math.round(hpPct)) : 0;
  const weak = ELEMENTS[enemy.weakness];
  const resist = ELEMENTS[enemy.resistance];

  return (
    <section
      ref={stageRef}
      className={`enemy-card-stage ${enemy.isBoss ? 'is-boss' : ''} ${vanquished ? 'is-vanquished' : ''}`}
      aria-label={`Enemy: ${enemy.name}`}
    >
      {/* The hit, as it lands */}
      {impactDamage !== null && (
        <div
          ref={burstRef}
          className={`enemy-impact ${impactArmored ? 'is-armored' : ''}`}
          style={{ '--hit': hitWeight } as React.CSSProperties}
          aria-live="polite"
        >
          <span>{impactDamage.toLocaleString()}</span>
          {impactArmored && <span className="enemy-impact-tag">Armored</span>}
        </div>
      )}
      {heal && (
        <div key={`heal-${heal.key}`} className="enemy-impact-float is-heal" aria-live="polite">
          +{heal.amount.toLocaleString()}
        </div>
      )}

      {/* Full-art 4:3 landscape monster card (hover to quick-peek, click to inspect) */}
      <Tooltip
        preferred="right"
        triggerMode="hover"
        disabled={casting || vanquished || introVisible}
        content={
          <>
            <div className="curiosa-tooltip-head">
              <strong className="curiosa-tooltip-title">{enemy.name}</strong>
            </div>
            <div className="curiosa-tooltip-sub meta-strip">
              <span>{actName(enemy.act)}</span>
              <span>{TIER_NAMES[enemy.tier]}</span>
              <span>{hpPctLabel}% health</span>
            </div>
            <div className="curiosa-tooltip-chips">
              <span
                className="enemy-intro-chip is-weak"
                style={{ color: weak.color, borderColor: weak.border }}
              >
                <ElementSvg element={enemy.weakness} size={12} />
                <span>Weak to {weak.name}, +25%</span>
              </span>
              <span className="enemy-intro-chip is-resist" style={{ color: resist.color }}>
                <ElementSvg element={enemy.resistance} size={12} />
                <span>Resists {resist.name}, {bitterResistance ? '−50%' : '−25%'}</span>
              </span>
            </div>
            {enemy.traits.length > 0 && (
              <ul className="curiosa-tooltip-traits">
                {enemy.traits.map((t) => (
                  <li key={t} className="curiosa-tooltip-trait">
                    <strong>{TRAITS[t].name}</strong>
                    <span>{TRAITS[t].rule(enemy)}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        }
      >
        <button
          type="button"
          className="monster-card is-full-art"
          onClick={onInspect}
          aria-label={`Inspect ${enemy.name}, ${hpPctLabel}% health${enemy.traits.length ? `, ${enemy.traits.map((t) => TRAITS[t].name).join(', ')}` : ''}`}
        >
          <img className="monster-full-art" src={enemy.art} alt="" />
          <span ref={flashRef} className="monster-flash" aria-hidden="true" />
          {enemy.traits.length > 0 && (
            <span className="monster-trait-marks" aria-hidden="true">
              {enemy.traits.map((t) => <span key={t} className="monster-trait-mark" />)}
            </span>
          )}

          {/* Embedded full-width HP bar flush on bottom of the frame */}
          <div className="monster-embedded-hp" aria-hidden="true">
            <div className="hp-trail" style={{ transform: `scaleX(${hpPct / 100})` }} />
            <div className="hud-hp-fill" style={{ transform: `scaleX(${hpPct / 100})` }} />
          </div>
        </button>
      </Tooltip>

      <div className={`enemy-intro ${introVisible ? 'is-visible' : ''}`} aria-hidden={!introVisible}>
        <div className="enemy-intro-act meta-strip">
          <span>{actName(enemy.act)}</span>
          <span>{TIER_NAMES[enemy.tier]}</span>
        </div>
        <div className="enemy-intro-name">{enemy.name}</div>
        <div className="enemy-intro-affinities">
          <span className="enemy-intro-chip is-weak" style={{ color: weak.color, borderColor: weak.border }}>
            <ElementSvg element={enemy.weakness} size={12} />
            <span>Weak to {weak.name}</span>
          </span>
          <span className="enemy-intro-chip is-resist" style={{ color: resist.color }}>
            <ElementSvg element={enemy.resistance} size={12} />
            <span>Resists {resist.name}</span>
          </span>
        </div>
        {enemy.traits.length > 0 && (
          <div className="enemy-intro-affinities">
            {enemy.traits.map((t) => (
              <span key={t} className="enemy-intro-chip is-trait">{TRAITS[t].name}</span>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
