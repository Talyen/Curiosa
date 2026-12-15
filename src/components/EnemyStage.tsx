import { useEffect, useRef, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { ELEMENTS } from '../game/data';
import { Enemy } from '../game/types';
import { ElementSvg, EnemyCrestSvg } from './FantasyArt';

interface EnemyStageProps {
  enemy: Enemy;
  currentHp: number;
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
    if (impactDamage !== null) setIntroVisible(false);
  }, [impactDamage]);

  // Trigger recoil via Web Animations API without ever remounting the Enemy DOM
  // so the embedded HP bar smoothly glides across every hit!
  useEffect(() => {
    if (damageFlashKey === 0 || !screenShake || !stageRef.current) return;
    stageRef.current.animate(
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
  }, [damageFlashKey, screenShake, speedScale]);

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
        title={`Click to inspect ${enemy.name}`}
      >
        <div
          className="monster-full-art"
          style={{
            color: enemy.isBoss ? '#f5b841' : weak.color,
            boxShadow: `inset 0 0 64px ${enemy.isBoss ? 'rgba(245, 184, 65, 0.2)' : weak.bg}`,
          }}
        >
          <EnemyCrestSvg enemyId={enemy.id} size={104} />
        </div>

        {/* Embedded full-width HP bar flush on bottom of the frame */}
        <div
          className="monster-embedded-hp"
          role="progressbar"
          aria-valuenow={currentHp}
          aria-valuemin={0}
          aria-valuemax={enemy.maxHp}
          aria-label={`${enemy.name} health`}
        >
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
        {enemy.curseName && (
          <div className="enemy-intro-curse">
            <ShieldAlert size={12} />
            <span><strong>{enemy.curseName}</strong> · {enemy.curseShort}</span>
          </div>
        )}
      </div>
    </section>
  );
}
