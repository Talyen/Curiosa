import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import { handAtLevel, POKER_HAND_DEFS } from '../game/pokerEngine';
import type { HandRaise } from '../game/runState';
import type { CardSpec } from '../game/types';
import { HAND_EXAMPLES } from '../handExamples';
import { haptic } from '../haptics';
import { prefersReducedMotion, released } from '../motion';
import { tomeArtOf } from '../preload';
import { CardFace } from './CardFace';
import { elementVars } from './PlayingCard';
import './hand-level.css';

/** When each part begins, at normal speed: the Tome turns, Power climbs, Mult climbs, and it all goes. */
const TURN_MS = 540;
const POWER_MS = 1180;
const MULT_MS = 1610;
const LEAVE_MS = 2760;
const GONE_MS = 420;
const COUNT_MS = 420;
/** Without motion it is only read, so the game's speed doesn't shorten it. */
const READ_MS = 1700;
/** How long the new numbers stay once the rest has been hurried past. */
const HURRIED_MS = 420;

/** A number that runs up to its new value. It writes to its own text, so nothing around it renders for each step. */
function Climbing({ from, to, up, pace, className }: { from: number; to: number; up: boolean; pace: number; className: string }) {
  const text = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = text.current;
    if (!el || !up) return;
    if (prefersReducedMotion()) {
      el.textContent = to.toLocaleString();
      return;
    }
    released(el.animate([{ scale: '1' }, { scale: '1.42', offset: 0.35 }, { scale: '0.96', offset: 0.75 }, { scale: '1' }], { duration: COUNT_MS * pace, easing: 'ease-out' }));
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, now - start) / (COUNT_MS * pace));
      el.textContent = Math.round(from + (to - from) * (1 - (1 - t) ** 3)).toLocaleString();
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // It climbs once, at the speed it began at.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [up]);
  return <b ref={text} className={className}>{from.toLocaleString()}</b>;
}

/**
 * A hand has gained a level. Its Tome comes up from where it lay, turns over and is the hand, and the two numbers it
 * starts from are seen to climb. Then it goes where it stands. Any press hurries it.
 */
export function HandLevel({ raise: { kind, from, to }, origin, multScale, pace, onDone }: {
  raise: HandRaise;
  /** Where the Tome was taken from. Someone who only teaches has none to show, so it rises out of their picture. */
  origin: DOMRect | null;
  multScale: number;
  pace: number;
  onDone: () => void;
}) {
  const [stage, setStage] = useState<'turning' | 'power' | 'mult' | 'going'>('turning');
  const book = useRef<HTMLDivElement>(null);
  const cards = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  const done = useRef(onDone);
  done.current = onDone;

  // What is under it waits, and whatever had the focus gets it back.
  const whole = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const focused = document.activeElement;
    const under = [...whole.current?.parentElement?.children ?? []].filter((el): el is HTMLElement => el instanceof HTMLElement && el !== whole.current && !el.inert);
    under.forEach((el) => { el.inert = true; });
    return () => {
      under.forEach((el) => { el.inert = false; });
      if (focused instanceof HTMLElement && focused.isConnected && document.activeElement === document.body) focused.focus({ preventScroll: true });
    };
  }, []);

  useLayoutEffect(() => {
    const el = book.current;
    if (!el || prefersReducedMotion()) return;
    const at = el.getBoundingClientRect();
    const portrait = origin ? null : document.querySelector('.event-portrait')?.getBoundingClientRect();
    const lay = origin ?? portrait;
    if (!lay?.width) return;
    const size = origin ? lay.width / at.width : 0.35;
    released(el.animate([
      { transform: `translate(${lay.left + lay.width / 2 - at.left - at.width / 2}px, ${lay.top + lay.height / 2 - at.top - at.height / 2}px) scale(${size})`, opacity: origin ? 1 : 0 },
      { opacity: 1, offset: 0.3 },
      { transform: 'none', opacity: 1 },
    ], { duration: 460 * pace, easing: 'cubic-bezier(0.3, 0, 0.15, 1)' }));
    // It comes up once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const clear = () => { timers.current.forEach((t) => window.clearTimeout(t)); timers.current = []; };
    const at = (ms: number, act: () => void) => { timers.current.push(window.setTimeout(act, ms)); };
    let hurried = false;
    const leave = () => {
      hurried = true;
      setStage('going');
      sfx.bookShut();
      at(prefersReducedMotion() ? 0 : GONE_MS * pace, () => done.current());
    };
    const raised = () => {
      setStage('mult');
      sfx.scoreHit(2, COUNT_MS, 0.7);
      haptic.tick(true);
    };
    if (prefersReducedMotion()) {
      raised();
      at(READ_MS, leave);
    } else {
      at(TURN_MS * pace, () => sfx.pageTurn());
      at(POWER_MS * pace, () => {
        setStage('power');
        sfx.scoreHit(1, COUNT_MS, 0.4);
        haptic.tick(false);
      });
      at(MULT_MS * pace, () => {
        raised();
        cards.current?.querySelectorAll('.p-card').forEach((card, i) => released(card.animate(
          [{ transform: 'none' }, { transform: 'translateY(-9%) scale(1.05)', offset: 0.35 }, { transform: 'none' }],
          { duration: 420 * pace, delay: i * 38 * pace, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' })));
      });
      at(LEAVE_MS * pace, leave);
    }
    // Nothing under it can be pressed meanwhile. The first press shows where the numbers end, and then it goes.
    const hurry = (event: Event) => {
      if (event instanceof KeyboardEvent && (event.ctrlKey || event.altKey || event.metaKey || event.key === 'Shift')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (hurried || (event instanceof KeyboardEvent && event.repeat)) return;
      hurried = true;
      clear();
      setStage((now) => (now === 'going' ? now : 'mult'));
      at(HURRIED_MS * pace, leave);
    };
    window.addEventListener('click', hurry, true);
    window.addEventListener('keydown', hurry, true);
    return () => {
      clear();
      window.removeEventListener('click', hurry, true);
      window.removeEventListener('keydown', hurry, true);
    };
    // It plays once, at the speed it began at.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { name } = POKER_HAND_DEFS[kind];
  const [was, now] = [handAtLevel(kind, from, multScale), handAtLevel(kind, to, multScale)];
  const hand = HAND_EXAMPLES[kind].filter(([, , idle]) => !idle);
  const reached = stage === 'mult' || stage === 'going';
  return (
    <div ref={whole} className="hand-level" data-stage={stage}>
      <p className="sr-only" role="status">{`${name} is now level ${to}: ${now.power} Power, ${now.mult} Mult.`}</p>
      <div className="hand-level-all" aria-hidden="true">
        <div ref={book} className="hand-level-book">
          <span className="hand-level-tome"><img src={tomeArtOf(kind)} alt="" decoding="sync" draggable={false} /></span>
          <div ref={cards} className="hand-level-cards">
            {hand.map(([rank, element], i) => {
              const card: CardSpec = { uid: `level-${i}`, rank, element };
              return (
                <span key={card.uid} style={{ '--from': i - (hand.length - 1) / 2 } as CSSProperties}>
                  <span className="p-card hand-level-card" style={elementVars(card)}><CardFace card={card} preview /></span>
                </span>
              );
            })}
          </div>
        </div>
        <p className="hand-level-name"><span>{name}</span><span className="hand-level-step">Level <b key={String(reached)}>{reached ? to : from}</b></span></p>
        <p className="hand-level-sum">
          <Climbing className="is-power" from={was.power} to={now.power} up={stage !== 'turning'} pace={pace} />
          <i>×</i>
          <Climbing className="is-mult" from={was.mult} to={now.mult} up={reached} pace={pace} />
        </p>
      </div>
    </div>
  );
}
