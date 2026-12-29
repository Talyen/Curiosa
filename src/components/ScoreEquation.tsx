import { type CSSProperties, useEffect, useRef } from 'react';
import { ELEMENTS } from '../game/data';
import { prefersReducedMotion } from '../motion';
import { ElementSvg } from './FantasyArt';
import type { CastingState, LiveScoreDisplay } from './PokerTable';
import { RollingNumber } from './RollingNumber';
import { RichEffectText } from './RichEffectText';
import './scoring.css';

/** Swells once each time the value changes, without remounting. A multiplication swells by how much it multiplies. */
function useSwell(value: number, duration: number, times = 1) {
  const ref = useRef<HTMLDivElement>(null);
  const previous = useRef(value);
  const swelling = useRef<Animation>(undefined);
  useEffect(() => {
    if (previous.current === value) return;
    previous.current = value;
    if (prefersReducedMotion()) return;
    // The next change takes over from the size this one had reached.
    const from = swelling.current && swelling.current.playState !== 'finished' && ref.current ? getComputedStyle(ref.current).transform : 'scale(1)';
    swelling.current?.cancel();
    if (times > 1) {
      const leap = Math.min(1.75, 1.2 + 0.2 * Math.log2(times));
      swelling.current = ref.current?.animate(
        [
          { transform: from, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          { transform: `scale(${leap})`, offset: 0.3, easing: 'linear' },
          { transform: `scale(${leap})`, offset: 0.48, easing: 'cubic-bezier(0.6, 0, 0.9, 0.5)' },
          { transform: 'scale(0.94)', offset: 0.8, easing: 'ease-out' },
          { transform: 'scale(1)' },
        ],
        { duration: duration * 2 }
      );
      return;
    }
    swelling.current = ref.current?.animate(
      [{ transform: from }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }],
      { duration, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }
    );
  }, [value, duration, times]);
  return ref;
}

/** The hand's name and its running score, shown while a play resolves. */
export function ScoreEquation({ casting, score, speedScale }: {
  casting: CastingState;
  score: LiveScoreDisplay;
  speedScale: number;
}) {
  const leaving = casting.phase === 'strike' || casting.phase === 'sweep';
  const summed = leaving || casting.phase === 'total';
  const showElement = summed || casting.phase === 'elemental';
  const roll = Math.round(240 * speedScale);
  const swell = Math.round(220 * speedScale);
  const power = useSwell(score.power, swell);
  const mult = useSwell(score.mult, swell, score.times);
  // Only the two numbers climb. What they come to is told once, as the count closes, so nobody knows before the hit is on its way.
  const total = casting.burstDamage ?? 0;
  const damage = total.toLocaleString();

  /** A bigger hit stands taller: once at tens, up to half again as tall at ten thousands. */
  const reach = Math.max(0, Math.min(1, (Math.log10(Math.max(1, total)) - 1.5) / 2.5));

  return (
    <div className={`spell-equation phase-${casting.phase} ${summed ? 'is-summed' : ''} ${leaving ? 'is-leaving' : ''}`}>
      <span className="eq-hand">
        <RichEffectText text={score.handName} />
        {score.handLevel > 1 && <span className="eq-level">Level {score.handLevel}</span>}
      </span>
      <div className="eq-math">
        <div ref={power} className="eq-num is-power"><RollingNumber value={score.power} duration={roll} />{score.named && <span className="eq-name">Power</span>}</div>
        <span className="eq-sign" aria-hidden="true">×</span>
        <div ref={mult} className="eq-num is-mult"><RollingNumber value={score.mult} duration={roll} />{score.named && <span className="eq-name">Mult</span>}</div>
        {score.elementalMult !== 1 && showElement && (
          <span className={`eq-num eq-element ${score.elementalMult > 1 ? 'is-weak' : 'is-resist'}`}>
            {score.affinities.map((el) => (
              <span key={el} className="eq-sigil" style={{ color: ELEMENTS[el].color }}><ElementSvg element={el} size={20} /></span>
            ))}
            ×{score.elementalMult.toFixed(2)}
          </span>
        )}
      </div>
      {/* The enemy's hit takes off from here, so the total is gone from the felt as it leaves. */}
      {summed && <span className="eq-total" data-score-total style={{ '--reach': reach.toFixed(2), '--digits': damage.length } as CSSProperties}>{damage}</span>}
    </div>
  );
}
