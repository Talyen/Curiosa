import { useEffect, useLayoutEffect, useRef } from 'react';
import { growthOf } from '../climb';
import { ELEMENTS } from '../game/data';
import { prefersReducedMotion, released } from '../motion';
import { ElementSvg } from './FantasyArt';
import type { CastingState, LiveScoreDisplay } from './PokerTable';
import { RollingNumber } from './RollingNumber';
import { RichEffectText } from './RichEffectText';
import { ScoreClimb } from './ScoreClimb';
import './scoring.css';

const digits = (n: number) => n.toLocaleString().length;
/** How far from the edge of the screen a leaping number stays. */
const EDGE = 10;

/** How far a number may leap before it leaves the screen. It leaps to the right, from an equation that stands in the middle. */
function roomToLeap(el: HTMLElement, value: number) {
  const math = el.parentElement!;
  const size = Number(math.style.scale) || 1;
  // It is still rolling up to its value, so it is as wide as the digits it will have.
  const wide = Math.max(el.offsetWidth, digits(value) * parseFloat(getComputedStyle(el).fontSize) * 0.62);
  const all = math.offsetWidth - el.offsetWidth + wide;
  return 1 + Math.max(0, (window.innerWidth - all * size) / 2 - EDGE) / (wide * size);
}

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
    const under = swelling.current && !['finished', 'idle'].includes(swelling.current.playState);
    const from = under && ref.current ? getComputedStyle(ref.current).transform : 'scale(1)';
    swelling.current?.cancel();
    if (times > 1) {
      const leap = Math.min(1.75, 1.2 + 0.2 * Math.log2(times), ref.current ? roomToLeap(ref.current, value) : 1.75);
      swelling.current = released(ref.current?.animate(
        [
          { transform: from, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          { transform: `scale(${leap})`, offset: 0.3, easing: 'linear' },
          { transform: `scale(${leap})`, offset: 0.48, easing: 'cubic-bezier(0.6, 0, 0.9, 0.5)' },
          { transform: 'scale(0.94)', offset: 0.8, easing: 'ease-out' },
          { transform: 'scale(1)' },
        ],
        { duration: duration * 2 }
      ));
      return;
    }
    swelling.current = released(ref.current?.animate(
      [{ transform: from }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }],
      { duration, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }
    ));
  }, [value, duration, times]);
  return ref;
}

/** The hand's name and its running score, shown while a play resolves. */
export function ScoreEquation({ casting, score, speedScale, pace }: {
  casting: CastingState;
  score: LiveScoreDisplay;
  speedScale: number;
  /** The speed as it is now, with any hurry. */
  pace: number;
}) {
  const leaving = casting.phase === 'strike' || casting.phase === 'sweep';
  const summed = leaving || casting.phase === 'total';
  const showElement = summed || casting.phase === 'elemental';
  const roll = Math.round(240 * speedScale);
  const swell = Math.round(220 * speedScale);
  const power = useSwell(score.power, swell);
  const mult = useSwell(score.mult, swell, score.times);
  // The two grow together with what they would make, and stay that size, so the count is seen to build.
  const math = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = math.current;
    if (!el) return;
    // Power is still rolling up to its value, so room is left for the digits it will have.
    const em = parseFloat(getComputedStyle(el.querySelector('.is-power')!).fontSize);
    const wide = Math.max(el.offsetWidth, (digits(score.power) + digits(score.mult)) * em * 0.62 + em);
    const name = el.previousElementSibling as HTMLElement;
    const stacked = name.offsetTop + name.offsetHeight <= el.offsetTop;
    const room = window.innerWidth - 48 - (stacked ? 0 : name.offsetWidth * 2);
    const size = Math.max(1, Math.min(growthOf(score.power, score.mult), room / wide));
    el.style.scale = size.toFixed(3);
    // The hand's name gives way as they grow.
    name.style.translate = stacked ? `0 ${(1 - size) * em}px` : `${((1 - size) * wide) / 2}px 0`;
  }, [score.power, score.mult, showElement]);
  // Only the two numbers climb. What they come to is told once, as the count closes, so nobody knows before the hit is on its way.
  const total = casting.burstDamage ?? 0;

  return (
    <div className={`spell-equation phase-${casting.phase} ${summed ? 'is-summed' : ''} ${leaving ? 'is-leaving' : ''}`}>
      <span className="eq-hand">
        <RichEffectText text={score.handName} />
        {score.handLevel > 1 && <span className="eq-level">Level {score.handLevel}</span>}
      </span>
      <div ref={math} className="eq-math">
        <div ref={power} className="eq-num is-power"><span className="eq-value"><RollingNumber value={score.power} duration={roll} /></span>{score.named && <span className="eq-name">Power</span>}</div>
        <span className="eq-sign" aria-hidden="true">×</span>
        <div ref={mult} className="eq-num is-mult"><span className="eq-value"><RollingNumber value={score.mult} duration={roll} /></span>{score.named && <span className="eq-name">Mult</span>}</div>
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
      {summed && <ScoreClimb power={score.power} mult={score.mult} elementalMult={score.elementalMult} total={total} pace={pace} />}
    </div>
  );
}
