import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import { shake } from '../flight';
import { canApply, type ReagentId, trophyOf } from '../game/reagents';
import type { Bounty, RunState } from '../game/run';
import type { Enemy } from '../game/types';
import { haptic } from '../haptics';
import { enemyRoomOf } from '../rooms';
import { CardFace } from './CardFace';
import { cardName, elementVars, faceKey } from './PlayingCard';
import { ReagentArt } from './ReagentArt';
import { Purse } from './Purse';
import { RichEffectText } from './RichEffectText';
import { Settle } from './Settle';
import './event.css';
import './trophy.css';

/** What an act's second enemy leaves: one change of three, made to cards laid out from the deck. */
export function TrophyPanel({ enemy, offers, before, run, taken, purseSeat, bounty, pace, onTake, onLeave }: {
  enemy: Enemy;
  offers: ReagentId[];
  /** The run as it was before anything was taken, so the cards can be seen to change. */
  before: RunState;
  run: RunState;
  taken: number | null;
  purseSeat: HTMLElement | null;
  /** What the fight just won paid, if this is the first screen after it. */
  bounty: Bounty | null;
  pace: number;
  onTake: (choice: number, uids: string[]) => void;
  onLeave: () => void;
}) {
  const [choice, setChoice] = useState<number | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const felt = useRef<HTMLElement>(null);
  const leave = useRef<HTMLButtonElement>(null);
  const done = taken !== null;
  const shown = taken ?? choice;
  const offerId = shown === null ? undefined : offers[shown];
  const trophy = offerId ? trophyOf(offerId) : null;
  const cards = before.shopSample ?? [];
  useEffect(() => {
    if (done && document.documentElement.dataset.keyboard) leave.current?.focus();
  }, [done]);

  const pick = (i: number) => {
    sfx.jar(i !== choice);
    setChoice(i === choice ? null : i);
    setChosen([]);
  };
  const press = (uid: string, card: Element) => {
    if (choice === null || !trophy) return;
    const next = chosen.includes(uid) ? chosen.filter((id) => id !== uid) : [...chosen, uid];
    if (next.length > trophy.targets) {
      sfx.refuse();
      haptic.refuse();
      shake(card);
      return;
    }
    sfx.cardSelect(next.length > chosen.length);
    setChosen(next);
  };
  const said = done
    ? trophy?.effect.kind === 'copy' ? (run.template.length - before.template.length === 1 ? 'The copy is in your deck.' : 'The copies are in your deck.') : 'Your deck keeps the change.'
    : null;

  return (
    <section ref={felt} className="event-felt trophy-felt" aria-labelledby="trophy-name" data-answered={done || undefined}>
      <Settle host={felt} things=".event-portrait, .event-words, .trophy-offer, .event-cards, .trophy-actions" />
      <header className="shop-header"><Purse gold={run.gold} bounty={bounty} seat={purseSeat} pace={pace} /></header>
      <img className="event-room" src={enemyRoomOf(enemy.art)} alt="" aria-hidden="true" decoding="sync" draggable={false} />
      <div className="event-portrait" aria-hidden="true"><img className="card-illustration" src={enemy.art} alt="" decoding="sync" draggable={false} /></div>
      <div className="event-words">
        <h1 className="event-name" id="trophy-name">Left by the {enemy.name}</h1>
        <div className="trophy-offers" role="group" aria-label="Choose one change">
          {offers.map((id, i) => {
            const { name, rule } = trophyOf(id);
            return (
              <button key={id} type="button" className="event-choice trophy-offer" style={{ '--i': i } as CSSProperties} aria-pressed={shown === i} disabled={done} onClick={() => pick(i)}>
                <ReagentArt id={id} />
                <span className="event-choice-name">{name}</span>
                <span className="event-choice-rule"><RichEffectText text={rule} /></span>
              </button>
            );
          })}
        </div>
        <div className="event-cards trophy-cards" role="group" aria-label="Cards from your deck">
          {cards.map((card, i) => {
            const now = run.template.find((c) => c.uid === card.uid) ?? card;
            const changed = faceKey(now) !== faceKey(card);
            return (
              <button key={card.uid} type="button" className={`event-card trophy-card ${changed ? 'is-changed' : ''}`} style={{ '--i': i } as CSSProperties}
                aria-label={cardName(now)} aria-pressed={!done && chosen.includes(card.uid)}
                data-idle={!done && !trophy || undefined}
                data-done={done || undefined}
                disabled={done || !trophy || !canApply(trophy, card, run.deck)} onClick={(event) => press(card.uid, event.currentTarget)}>
                {changed && (
                  <span className="p-card event-face is-before" style={elementVars(card)} aria-hidden="true"><CardFace card={card} preview /></span>
                )}
                <span key={faceKey(now)} className="p-card event-face" style={elementVars(now)} aria-hidden="true"><CardFace card={now} preview /></span>
              </button>
            );
          })}
        </div>
        <div className="trophy-actions">
          {!done && (
            <button type="button" className="event-leave is-next" disabled={choice === null || !chosen.length}
              onClick={() => choice !== null && onTake(choice, chosen)}>Change Cards</button>
          )}
          <button ref={leave} type="button" className={`event-leave ${done ? 'is-next' : ''}`} onClick={onLeave}>
            {done ? 'To the Shop' : 'Leave It'}
          </button>
          <p className="trophy-said" role="status">{said}</p>
        </div>
      </div>
    </section>
  );
}
