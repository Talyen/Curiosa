import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { sfx } from '../audio';
import { canApply, type ReagentId, trophyOf } from '../game/reagents';
import type { RunState } from '../game/run';
import type { CardSpec, Enemy } from '../game/types';
import { CardFace } from './CardFace';
import { cardName, elementVars } from './PlayingCard';
import { ReagentArt } from './ReagentArt';
import { RichEffectText } from './RichEffectText';
import { Settle } from './Settle';
import './event.css';
import './trophy.css';

const face = (c: CardSpec) => [c.rank, c.element, c.treatment, c.pin, c.bonusPower].join();

/** What a beaten elite leaves: one change of three, made to cards laid out from the deck. */
export function TrophyPanel({ enemy, offers, before, run, taken, purseSeat, onTake, onLeave }: {
  enemy: Enemy;
  offers: ReagentId[];
  /** The run as it was before anything was taken, so the cards can be seen to change. */
  before: RunState;
  run: RunState;
  taken: number | null;
  purseSeat: HTMLElement | null;
  onTake: (choice: number, uids: string[]) => void;
  onLeave: () => void;
}) {
  const [choice, setChoice] = useState<number | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const felt = useRef<HTMLElement>(null);
  const leave = useRef<HTMLButtonElement>(null);
  const done = taken !== null;
  const shown = taken ?? choice;
  const trophy = shown === null ? null : trophyOf(offers[shown]);
  const cards = before.shopSample ?? [];
  const purse = <span className="shop-gold">${run.gold}</span>;
  useEffect(() => {
    if (done && document.documentElement.dataset.keyboard) leave.current?.focus();
  }, [done]);

  const pick = (i: number) => {
    sfx.jar(i !== choice);
    setChoice(i === choice ? null : i);
    setChosen([]);
  };
  const press = (uid: string) => {
    if (choice === null || !trophy) return;
    const next = chosen.includes(uid) ? chosen.filter((id) => id !== uid) : [...chosen, uid];
    if (next.length > trophy.targets) return;
    sfx.cardSelect(next.length > chosen.length);
    setChosen(next);
  };
  const said = done
    ? trophy?.effect.kind === 'copy' ? 'The copies are in your deck.' : 'Your deck keeps the change.'
    : trophy ? `Choose up to ${trophy.targets} cards.` : 'Choose one change to make to your deck.';

  return (
    <section ref={felt} className="event-felt trophy-felt" aria-labelledby="trophy-name" data-answered={done || undefined}>
      <Settle host={felt} things=".event-portrait, .event-words, .trophy-offer, .event-cards, .trophy-actions" />
      {purseSeat ? createPortal(purse, purseSeat) : purse}
      <div className="event-portrait" aria-hidden="true"><img className="card-illustration" src={enemy.art} alt="" decoding="sync" draggable={false} /></div>
      <div className="event-words">
        <h1 className="event-name" id="trophy-name">Left by the {enemy.name}</h1>
        <div className="trophy-offers" role="group" aria-label="Choose one change">
          {offers.map((id, i) => {
            const { name, rule } = trophyOf(id);
            return (
              <button key={id} type="button" className="event-choice trophy-offer" aria-pressed={shown === i} disabled={done} onClick={() => pick(i)}>
                <ReagentArt id={id} />
                <span className="event-choice-name">{name}</span>
                <span className="event-choice-rule"><RichEffectText text={rule} /></span>
              </button>
            );
          })}
        </div>
        <p className="trophy-said" role="status">{said}</p>
        <div className="event-cards trophy-cards" role="group" aria-label="Cards from your deck">
          {cards.map((card, i) => {
            const now = run.template.find((c) => c.uid === card.uid) ?? card;
            const changed = face(now) !== face(card);
            return (
              <button key={card.uid} type="button" className={`event-card trophy-card ${changed ? 'is-changed' : ''}`} style={{ '--i': i } as CSSProperties}
                aria-label={cardName(now)} aria-pressed={!done && chosen.includes(card.uid)}
                data-idle={!done && !trophy || undefined}
                data-done={done || undefined}
                disabled={done || !trophy || !canApply(trophy, card, run.deck)} onClick={() => press(card.uid)}>
                {changed && (
                  <span className="p-card event-face is-before" style={elementVars(card)} aria-hidden="true"><CardFace card={card} preview /></span>
                )}
                <span key={face(now)} className="p-card event-face" style={elementVars(now)} aria-hidden="true"><CardFace card={now} preview /></span>
              </button>
            );
          })}
        </div>
        <div className="trophy-actions">
          {!done && (
            <button type="button" className="arcade-btn is-next" disabled={choice === null || !chosen.length}
              onClick={() => choice !== null && onTake(choice, chosen)}>Change Cards</button>
          )}
          <button ref={leave} type="button" className={`arcade-btn ${done ? 'is-next' : 'is-reroll'}`} onClick={onLeave}>
            {done ? 'To the Shop' : 'Leave It'}
          </button>
        </div>
      </div>
    </section>
  );
}
