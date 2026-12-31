import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import { levelOf } from '../game/pokerEngine';
import { rulesOf } from '../game/run';
import { EVENTS, favoredHand } from '../game/events';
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
/** Where the furnace is open, as a share of its painting. */
const FIRE = { x: 0.545, y: 0.55 };

/** Someone met on the way to the shop: who they are, what they ask, and then what came of it. */
export function EventPanel({ id, before, run: now, outcome: answer, purseSeat, bounty, pace, onAnswer, onLeave }: {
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
  const won = dice && answer !== null ? now.gold > before.gold : null;
  // The dice have the answer. Until they have stopped, nothing else gives it away.
  const [stopped, setStopped] = useState(false);
  const [wager, setWager] = useState<number | null>(null);
  const rolling = won !== null && !stopped;
  const run = rolling ? before : now;
  const outcome = rolling ? null : answer;
  useEffect(() => {
    if (won === null) return;
    const timer = window.setTimeout(() => {
      setStopped(true);
      if (won) sfx.sold(); else sfx.pay();
    }, prefersReducedMotion() ? 0 : DICE_MS * pace);
    return () => window.clearTimeout(timer);
    // They stop once, at the speed they were thrown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [won]);
  const learned = id === 'library' && outcome !== null;
  const pockets = rulesOf(run).maxCurios;
  const sewn = id === 'aether-vellum' && pockets > rulesOf(before).maxCurios;
  const felt = useRef<HTMLElement>(null);
  const leave = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (outcome !== null && document.documentElement.dataset.keyboard) leave.current?.focus();
  }, [outcome]);
  const burned = id === 'crucible' && outcome !== null ? (before.shopSample ?? []).slice(0, 5).filter((card) => !run.template.some((c) => c.uid === card.uid)).length : 0;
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
        { transform: `translate(${x}px, ${y}px) rotate(${i % 2 ? 200 : -160}deg) scale(${small})`, opacity: 1, offset: 0.86, easing: 'linear' },
        { transform: `translate(${x}px, ${y}px) rotate(${i % 2 ? 214 : -174}deg) scale(${small * 0.3})`, opacity: 0 },
      ], { duration: 640 * pace, delay: i * 130 * pace, fill: 'backwards' }));
    });
    released(felt.current!.querySelector('.event-flare')?.animate([{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }],
      { duration: (700 + burning.length * 130) * pace, delay: 520 * pace, easing: 'ease-out', fill: 'backwards' }));
    // The answer comes once, and the speed it began at is the speed it ends at.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [burned]);
  const [bright, deep] = TINTS[id];
  return (
    <section ref={felt} className="event-felt" style={{ '--bright': bright, '--deep': deep } as CSSProperties} aria-labelledby="event-name" data-answered={outcome !== null || undefined}>
      <Settle host={felt} things=".event-portrait, .event-words, .event-said, .event-notes, .event-pockets, .event-cards, .event-choices, .event-choice, .event-leave" />
      <header className="shop-header"><Purse gold={run.gold} bounty={bounty} seat={purseSeat} pace={pace} /></header>
      <img className="event-room" src={eventRoomOf(id)} alt="" aria-hidden="true" decoding="sync" draggable={false} />
      <div className="event-portrait" aria-hidden="true">{dice ? <Dice won={won} pace={pace} /> : <EventArt id={id} />}{id === 'crucible' && <i className="event-flare" />}</div>
      <div className="event-words">
        <h1 className="event-name" id="event-name">{event.name}</h1>
        {event.cards && (
          <div className="event-cards" role="group" aria-label="The cards laid out">
            {(before.shopSample ?? []).slice(0, 5).map((card, i) => {
              const now = run.template.find((c) => c.uid === card.uid);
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
        {learned && (
          <div className="event-notes" aria-hidden="true">
            <span>Level {levelOf(before.pokerLevels, favoredHand(before))}</span>
            <strong>Level {levelOf(run.pokerLevels, favoredHand(before))}</strong>
          </div>
        )}
        {sewn && (
          <div className="event-pockets" role="img" aria-label={`${pockets} Curio slots`}>
            {Array.from({ length: pockets }, (_, i) => <span key={i} />)}
          </div>
        )}
        <div className="event-choices">
          {outcome === null && event.choices(run).map((choice, i) => !choice.closed && (
            <button key={choice.label} type="button" className="event-choice" disabled={rolling} data-taken={(rolling && wager === i) || undefined} onClick={() => { setWager(i); onAnswer(i); }}>
              <span className="event-choice-name">{choice.label}</span>
              <span className="event-choice-rule"><RichEffectText text={choice.rule} /></span>
            </button>
          ))}
          <button ref={leave} type="button" className={`event-leave ${outcome === null ? '' : 'is-next'}`} disabled={rolling} onClick={onLeave}>
            {outcome === null ? 'Walk On' : 'To the Shop'}
          </button>
        </div>
      </div>
    </section>
  );
}
