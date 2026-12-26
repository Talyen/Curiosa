import { type CSSProperties, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { RELIC_POOL } from '../game/data';
import { EVENTS } from '../game/events';
import type { RunState } from '../game/run';
import type { EventId } from '../game/types';
import { CardFace } from './CardFace';
import { CurioArt } from './CurioArt';
import { cardName, elementVars } from './PlayingCard';
import { RichEffectText } from './RichEffectText';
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
  const portrait = RELIC_POOL.find((r) => r.id === event.portrait)!;
  const purse = <span className="shop-gold">${run.gold}</span>;
  const leave = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (outcome !== null && document.documentElement.dataset.keyboard) leave.current?.focus();
  }, [outcome]);
  return (
    <section className="event-felt" aria-labelledby="event-name" data-answered={outcome !== null || undefined}>
      {purseSeat ? createPortal(purse, purseSeat) : purse}
      <div className="event-portrait" aria-hidden="true"><CurioArt relic={portrait} /></div>
      <div className="event-words">
        <h1 className="event-name" id="event-name">{event.name}</h1>
        <p className="event-scene" role="status">{outcome ?? event.scene}</p>
        {event.cards && (
          <div className="event-cards" role="group" aria-label="The cards laid out">
            {(before.shopSample ?? []).map((card, i) => {
              const now = run.template.find((c) => c.uid === card.uid);
              return (
                <span key={card.uid} className={`event-card ${now ? '' : 'is-gone'}`} style={{ '--i': i } as CSSProperties}
                  role="img" aria-label={now ? cardName(now) : `${cardName(card)}, burned`}>
                  <span key={now ? `${now.rank}${now.element}` : 'gone'} className="p-card event-face" style={elementVars(now ?? card)} aria-hidden="true">
                    <CardFace card={now ?? card} preview />
                  </span>
                </span>
              );
            })}
          </div>
        )}
        <div className="event-choices">
          {outcome === null && event.choices(run).map((choice, i) => (
            <button key={choice.label} type="button" className="event-choice" disabled={choice.closed} onClick={() => onAnswer(i)}>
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
