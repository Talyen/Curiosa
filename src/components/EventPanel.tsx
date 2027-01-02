import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import { rulesOf } from '../game/run';
import { EVENTS } from '../game/events';
import type { Bounty, RunState } from '../game/run';
import type { EventId } from '../game/types';
import { GLIDE, prefersReducedMotion, released } from '../motion';
import { eventRoomOf } from '../rooms';
import { CardFace } from './CardFace';
import { Dice, DICE_MS } from './Dice';
import { EventArt } from './EventArt';
import { cardName, elementVars, faceKey } from './PlayingCard';
import { Purse } from './Purse';
import { RichEffectText } from './RichEffectText';
import { Settle } from './Settle';
import './event.css';

/** The light and the shade each painting lends the words beside it. */
const TINTS: Record<EventId, [bright: string, deep: string]> = {
  'philosophers-salt': ['#ecc383', '#5a3568'],
  'aether-vellum': ['#c3cdff', '#2f3486'],
  crucible: ['#ffa067', '#8c2c14'],
  transmutation: ['#8ce3cd', '#13574f'],
  'dice-table': ['#9bdcae', '#1b5936'],
  collector: ['#f5bb74', '#6e1f3e'],
  duelist: ['#f79b92', '#8a2320'],
  library: ['#f4e5b8', '#23467a'],
};
/** How long a burning card is in the air, how far apart they go, and how much of its trip is over when it reaches the fire. */
const BURN = { ms: 640, apart: 130, lands: 0.86 };
/** Where the furnace is open, as a share of its painting. */
const FIRE = { x: 0.545, y: 0.55 };

/** Someone met on the way to the shop: who they are, what they ask, and then what came of it. */
export function EventPanel({ id, before, run: answered, outcome: answer, purseSeat, bounty, pace, onAnswer, onLeave }: {
  id: EventId;
  /** The run as it was when they were met, so the cards they take can be seen to go. */
  before: RunState;
  run: RunState;
  outcome: string | null;
  purseSeat: HTMLElement | null;
  /** What the fight just won paid, if this is the first screen after it. */
  bounty: Bounty | null;
  pace: number;
  onAnswer: (choice: number) => void;
  onLeave: () => void;
}) {
  const event = EVENTS[id];
  const dice = id === 'dice-table';
  const won = dice && answer !== null ? answered.gold > before.gold : null;
  const burned = id === 'crucible' && answer !== null ? (before.shopSample ?? []).slice(0, 5).filter((card) => !answered.template.some((c) => c.uid === card.uid)).length : 0;
  // The dice have the answer, and the furnace pays for what has reached it. Until then nothing else gives it away.
  const [settled, setSettled] = useState(false);
  const [taken, setTaken] = useState<number | null>(null);
  const waits = won !== null ? DICE_MS : burned ? (burned - 1) * BURN.apart + BURN.ms * BURN.lands : 0;
  const waiting = waits > 0 && !settled;
  const run = waiting ? before : answered;
  const outcome = waiting ? null : answer;
  useEffect(() => {
    if (!waits) return;
    const timer = window.setTimeout(() => {
      setSettled(true);
      if (answered.gold > before.gold) sfx.sold(); else if (answered.gold < before.gold) sfx.pay();
    }, prefersReducedMotion() ? 0 : waits * pace);
    return () => window.clearTimeout(timer);
    // It is paid once, at the speed it began at.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waits]);
  const pockets = rulesOf(run).maxCurios;
  const sewn = id === 'aether-vellum' && pockets > rulesOf(before).maxCurios;
  const felt = useRef<HTMLElement>(null);
  const leave = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (outcome !== null && document.documentElement.dataset.keyboard) leave.current?.focus();
  }, [outcome]);
  // What the furnace takes goes into it, and the fire answers.
  useLayoutEffect(() => {
    const fire = felt.current?.querySelector('.event-portrait > img')?.getBoundingClientRect();
    if (!burned || !fire || prefersReducedMotion()) return;
    const burning = [...felt.current!.querySelectorAll('.event-card.is-gone .p-card')];
    burning.forEach((card, i) => {
      const at = card.getBoundingClientRect();
      const x = fire.left + fire.width * FIRE.x - at.left - at.width / 2;
      const y = fire.top + fire.height * FIRE.y - at.top - at.height / 2;
      const small = (fire.width * 0.09) / at.width;
      released(card.animate([
        { transform: 'none', opacity: 1, easing: GLIDE },
        { transform: `translate(${x}px, ${y}px) rotate(${i % 2 ? 200 : -160}deg) scale(${small})`, opacity: 1, offset: BURN.lands, easing: 'linear' },
        { transform: `translate(${x}px, ${y}px) rotate(${i % 2 ? 214 : -174}deg) scale(${small * 0.3})`, opacity: 0 },
      ], { duration: BURN.ms * pace, delay: i * BURN.apart * pace, fill: 'backwards' }));
    });
    released(felt.current!.querySelector('.event-flare')?.animate([{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }],
      { duration: (700 + burning.length * BURN.apart) * pace, delay: 520 * pace, easing: 'ease-out', fill: 'backwards' }));
    // The answer comes once, and the speed it began at is the speed it ends at.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [burned]);
  const [bright, deep] = TINTS[id];
  return (
    <section ref={felt} className="event-felt" style={{ '--bright': bright, '--deep': deep } as CSSProperties} aria-labelledby="event-name" data-answered={outcome !== null || undefined}>
      <Settle host={felt} things=".event-portrait, .event-words, .event-said, .event-pockets, .event-cards, .event-choices, .event-choice, .event-leave" />
      <header className="shop-header"><Purse gold={run.gold} bounty={bounty} seat={purseSeat} pace={pace} /></header>
      <img className="event-room" src={eventRoomOf(id)} alt="" aria-hidden="true" decoding="sync" draggable={false} />
      <div className="event-portrait" aria-hidden="true">{dice ? <Dice won={won} pace={pace} /> : <EventArt id={id} />}{id === 'crucible' && <i className="event-flare" />}</div>
      <div className="event-words">
        <h1 className="event-name" id="event-name">{event.name}</h1>
        {event.cards && (
          <div className="event-cards" role="group" aria-label="The cards laid out">
            {(before.shopSample ?? []).slice(0, 5).map((card, i) => {
              // What the furnace takes is on its way there before anything is said of it.
              const now = (burned ? answered : run).template.find((c) => c.uid === card.uid);
              const changed = now && faceKey(now) !== faceKey(card);
              return (
                <span key={card.uid} className={`event-card ${!now ? 'is-gone' : changed ? 'is-changed' : ''}`} style={{ '--i': i } as CSSProperties}
                  role="img" aria-label={now ? cardName(now) : `${cardName(card)}, burned`}>
                  {changed && (
                    <span className="p-card event-face is-before" style={elementVars(card)} aria-hidden="true"><CardFace card={card} preview /></span>
                  )}
                  <span key={now ? faceKey(now) : 'gone'} className="p-card event-face" style={elementVars(now ?? card)} aria-hidden="true">
                    <CardFace card={now ?? card} preview />
                  </span>
                </span>
              );
            })}
          </div>
        )}
        {/* Below the cards, where the choices were, so the answer moves nothing above it. */}
        <p className="event-outcome" role="status">{outcome !== null && <span className="event-said"><RichEffectText text={outcome} /></span>}</p>
        {sewn && (
          <div className="event-pockets" role="img" aria-label={`${pockets} Curio slots`}>
            {Array.from({ length: pockets }, (_, i) => <span key={i} />)}
          </div>
        )}
        <div className="event-choices">
          {outcome === null && event.choices(run).map((choice, i) => !choice.closed && (
            <button key={choice.label} type="button" className="event-choice" disabled={waiting} data-taken={(waiting && taken === i) || undefined} onClick={() => { setTaken(i); onAnswer(i); }}>
              <span className="event-choice-name">{choice.label}</span>
              <span className="event-choice-rule"><RichEffectText text={choice.rule} /></span>
            </button>
          ))}
          {/* It is another thing to press once there is an answer, so the one fades and the other comes in its own place. */}
          <button key={outcome === null ? 'walk' : 'next'} ref={leave} type="button" className={`event-leave ${outcome === null ? '' : 'is-next'}`} disabled={waiting} onClick={onLeave}>
            {outcome === null ? 'Walk On' : 'To the Shop'}
          </button>
        </div>
      </div>
    </section>
  );
}
