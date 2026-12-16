import { prefersReducedMotion } from '../motion';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ELEMENTS } from '../game/data';
import { Enemy } from '../game/types';
import { ElementSvg } from './FantasyArt';

interface EnemyStageProps {
  enemy: Enemy;
  currentHp: number;
  casting: boolean;
  impactDamage: number | null;
  damageFlashKey: number;
  screenShake: boolean;
  speedScale: number;
  vanquished: boolean;
  introKey: number;
  onInspect: () => void;
}

export function EnemyStage({
  enemy,
  currentHp,
  casting,
  impactDamage,
  damageFlashKey,
  screenShake,
  speedScale,
  vanquished,
  introKey,
  onInspect,
}: EnemyStageProps) {
  const stageRef = useRef<HTMLElement>(null);
  // Introduce each opponent once: name and affinities rise under the card, then the table settles.
  const [introVisible, setIntroVisible] = useState(true);
  useEffect(() => {
    setIntroVisible(true);
    const t = window.setTimeout(() => setIntroVisible(false), Math.round(2600 * Math.max(speedScale, 0.75)));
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

  // Trigger recoil via Web Animations API without ever remounting the Enemy DOM
  // so the embedded HP bar smoothly glides across every hit!
  useEffect(() => {
    if (impactDamage === null || prefersReducedMotion() || !screenShake || !stageRef.current) return;
    const recoil = stageRef.current.animate(
      [
        { transform: 'translate(0, 0) scale(1)' },
        { transform: 'translate(-8px, -4px) scale(0.98)' },
        { transform: 'translate(7px, 2px) scale(1.015)' },
        { transform: 'translate(-4px, 0) scale(1)' },
        { transform: 'translate(0, 0) scale(1)' },
      ],
      {
        duration: Math.round(320 * speedScale),
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      }
    );
    return () => recoil.cancel();
  }, [damageFlashKey, impactDamage, screenShake, speedScale]);

  const hpPct = Math.max(0, Math.min(100, (currentHp / enemy.maxHp) * 100));
  const weak = ELEMENTS[enemy.weakness];
  const resist = ELEMENTS[enemy.resistance];

  return (
    <section
      ref={stageRef}
      className={`enemy-card-stage ${enemy.isBoss ? 'is-boss' : ''} ${vanquished ? 'is-vanquished' : ''}`}
      aria-label={`Enemy: ${enemy.name}`}
    >
      {/* Transient impact burst — floats up and fades cleanly away, never lingers */}
      {impactDamage !== null && (
        <div key={`burst-${damageFlashKey}`} className="enemy-impact-float" aria-live="polite">
          -{impactDamage.toLocaleString()}
        </div>
      )}

      {/* Full-Art 4:3 Landscape Monster Card — Click to Inspect */}
      <button
        type="button"
        className={`monster-card is-full-art ${impactDamage !== null ? 'is-flashing' : ''}`}
        onClick={onInspect}
        aria-label={`Inspect ${enemy.name}`}
      >
        <img className="monster-full-art" src={enemy.art} alt="" />

        {/* Embedded full-width HP bar flush on bottom of the frame */}
        <div
          className="monster-embedded-hp"
          role="progressbar"
          aria-valuenow={currentHp}
          aria-valuemin={0}
          aria-valuemax={enemy.maxHp}
          aria-label={`${enemy.name} health`}
        >
          <div className="hp-trail" style={{ width: `${hpPct}%` }} />
          <div className="hud-hp-fill" style={{ width: `${hpPct}%` }} />
        </div>
      </button>

      <div className={`enemy-intro ${introVisible ? 'is-visible' : ''}`} aria-hidden={!introVisible}>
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
      </div>
    </section>
  );
}
