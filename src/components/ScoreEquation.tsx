import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import { growthOf } from '../climb';
import { ELEMENTS } from '../game/data';
import { haptic } from '../haptics';
import { GLIDE, prefersReducedMotion, released } from '../motion';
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

/** How long a hidden name takes to come to light, at normal speed: the cards land, its letters turn, and it is left to be read. */
export const UNMASK_MS = 1350;
const UNMASK_AFTER = 300;
const LETTER_MS = 46;

/** A name that was hidden turns over a letter at a time. */
function Unmasked({ name, mask, pace }: { name: string; mask: string; pace: number }) {
  const long = Math.max(name.length, mask.length);
  const [turned, setTurned] = useState(prefersReducedMotion() ? long : 0);
  const root = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (turned >= long) return;
    const timer = window.setTimeout(() => {
      setTurned(turned + 1);
      if (turned % 2 === 0) sfx.endLetter(turned / 2);
      if (turned + 1 === long) {
        sfx.surge();
        haptic.tick(true);
      }
    }, (turned ? LETTER_MS : UNMASK_AFTER) * pace);
    return () => window.clearTimeout(timer);
  }, [turned, long, pace]);
  useLayoutEffect(() => {
    if (prefersReducedMotion()) return;
    const grown = released(root.current?.animate([
      { transform: 'none', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      { transform: 'scale(1.6)', offset: 0.24, easing: 'linear' },
      { transform: 'scale(1.6)', offset: 0.76, easing: 'cubic-bezier(0.5, 0, 0.2, 1)' },
      { transform: 'none' },
    ], { duration: (UNMASK_MS - 60) * pace, delay: 60 * pace }));
    return () => grown?.cancel();
    // It grows once, at the speed it began at.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <span ref={root} className="eq-unmasked">
      <span className="sr-only">{name}</span>
      {Array.from({ length: long }, (_, i) => (
        <span key={`${i}-${i < turned}`} aria-hidden="true" className={i < turned ? 'is-turned' : ''}>{(i < turned ? name : mask)[i]}</span>
      ))}
    </span>
  );
}

/** The hand's name and its running score, shown while a play resolves. */
export function ScoreEquation({ casting, score, speedScale, pace, gone = false }: {
  /** Null while the hand is only chosen, when it is said smaller, with its starting numbers. */
  casting: Pick<CastingState, 'phase' | 'burstDamage'> | null;
  score: Omit<LiveScoreDisplay, 'totalDamage' | 'isAnimating' | 'pulseKey'>;
  /** Nothing is chosen any more. It fades where it was. */
  gone?: boolean;
  speedScale: number;
  /** The speed as it is now, with any hurry. */
  pace: number;
}) {
  const choosing = !casting;
  const phase = casting?.phase ?? 'enter';
  const leaving = phase === 'strike' || phase === 'sweep';
  const summed = leaving || phase === 'total';
  const showElement = summed || phase === 'elemental';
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
    const size = choosing ? (window.innerHeight <= 640 ? 0.52 : 0.62) : Math.min(growthOf(score.power, score.mult), room / wide);
    el.style.scale = size.toFixed(3);
    // The hand's name gives way as they grow.
    name.style.translate = stacked ? `0 ${(1 - size) * em}px` : `${((1 - size) * wide) / 2}px 0`;
  }, [score.power, score.mult, showElement, choosing]);
  // The affinity's mark makes the row wider. What was already there slides over for it.
  const apart = score.elementalMult !== 1 && phase === 'elemental';
  useLayoutEffect(() => {
    const el = math.current;
    const mark = el?.querySelector<HTMLElement>('.eq-element');
    if (!el || !mark || !apart || prefersReducedMotion()) return;
    const name = el.previousElementSibling as HTMLElement;
    const stacked = name.offsetTop + name.offsetHeight <= el.offsetTop;
    const by = (mark.offsetWidth + parseFloat(getComputedStyle(el).columnGap)) / 2;
    const sliding = released((stacked ? el : el.parentElement!).animate(
      [{ transform: `translateX(${by}px)` }, { transform: 'none' }], { duration: 240 * speedScale, easing: GLIDE }));
    return () => sliding.cancel();
    // Once, as the mark comes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apart]);
  // Only the two numbers climb. What they come to is told once, as the count closes, so nobody knows before the hit is on its way.
  const total = casting?.burstDamage ?? 0;

  return (
    <div className={`spell-equation phase-${phase} ${summed ? 'is-summed' : ''} ${leaving ? 'is-leaving' : ''} ${choosing ? 'is-choosing' : ''} ${gone ? 'is-gone' : ''}`}>
      <span className="eq-hand">
        {score.unmasks ? <Unmasked name={score.handName} mask={score.unmasks} pace={pace} /> : <RichEffectText text={score.handName} />}
        {score.handLevel > 1 && <span className="eq-level">Level {score.handLevel}</span>}
      </span>
      <div ref={math} className="eq-math">
        <div ref={power} className="eq-num is-power"><span className="eq-value"><RollingNumber value={score.power} duration={roll} /></span></div>
        <span className="eq-sign" aria-hidden="true">×</span>
        <div ref={mult} className="eq-num is-mult"><span className="eq-value"><RollingNumber value={score.mult} duration={roll} /></span></div>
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
