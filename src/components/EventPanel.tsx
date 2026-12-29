import { type CSSProperties, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { levelOf } from '../game/pokerEngine';
import { rulesOf } from '../game/run';
import { EVENTS, favoredHand } from '../game/events';
import type { RunState } from '../game/run';
import type { EventId } from '../game/types';
import { CardFace } from './CardFace';
import { EventArt } from './EventArt';
import { cardName, elementVars } from './PlayingCard';
import { RichEffectText } from './RichEffectText';
import { Settle } from './Settle';
import './event.css';

/** Someone met on the way to the shop: who they are, what they ask, and then what came of it. */
export function EventPanel({ id, before, run, outcome, purseSeat, onAnswer, onLeave }: {
  id: EventId;
  /** The run as it was when they were met, so the cards they take can be seen to go. */
  before: RunState;
  run: RunState;
  outcome: string | null;
  purseSeat: HTMLElement | null;
  onAnswer: (choice: number) => void;
  onLeave: () => void;
}) {
  const event = EVENTS[id];
  const learned = id === 'library' && outcome !== null;
  const tailored = id === 'aether-vellum' && outcome !== null;
  const purse = <span className="shop-gold">${run.gold}</span>;
  const felt = useRef<HTMLElement>(null);
  const leave = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (outcome !== null && document.documentElement.dataset.keyboard) leave.current?.focus();
  }, [outcome]);
  return (
    <section ref={felt} className="event-felt" aria-labelledby="event-name" data-answered={outcome !== null || undefined}>
      <Settle host={felt} things=".event-portrait, .event-words, .event-said, .event-notes, .event-pockets, .event-cards, .event-choices, .event-choice, .event-leave" />
      {purseSeat ? createPortal(purse, purseSeat) : purse}
      <div className="event-portrait" aria-hidden="true"><EventArt id={id} /></div>
      <div className="event-words">
        <h1 className="event-name" id="event-name">{event.name}</h1>
        {event.cards && (
          <div className="event-cards" role="group" aria-label="The cards laid out">
            {(before.shopSample ?? []).slice(0, 5).map((card, i) => {
              const now = run.template.find((c) => c.uid === card.uid);
              const changed = now && (now.rank !== card.rank || now.element !== card.element);
              return (
                <span key={card.uid} className={`event-card ${!now ? 'is-gone' : changed ? 'is-changed' : ''}`} style={{ '--i': i } as CSSProperties}
                  role="img" aria-label={now ? cardName(now) : `${cardName(card)}, burned`}>
                  {changed && (
                    <span className="p-card event-face is-before" style={elementVars(card)} aria-hidden="true"><CardFace card={card} preview /></span>
                  )}
                  <span key={now ? `${now.rank}${now.element}` : 'gone'} className="p-card event-face" style={elementVars(now ?? card)} aria-hidden="true">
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
        {tailored && (
          <div className="event-pockets" role="img" aria-label={`${rulesOf(run).maxCurios} Curio slots`}>
            {Array.from({ length: rulesOf(run).maxCurios }, (_, i) => <span key={i} />)}
          </div>
        )}
        <div className="event-choices">
          {outcome === null && event.choices(run).map((choice, i) => !choice.closed && (
            <button key={choice.label} type="button" className="event-choice" onClick={() => onAnswer(i)}>
              <span className="event-choice-name">{choice.label}</span>
              <span className="event-choice-rule"><RichEffectText text={choice.rule} /></span>
            </button>
          ))}
          <button ref={leave} type="button" className={`arcade-btn ${outcome === null ? 'is-reroll' : 'is-next'} event-leave`} onClick={onLeave}>
            {outcome === null ? 'Walk On' : 'To the Shop'}
          </button>
        </div>
      </div>
    </section>
  );
}
