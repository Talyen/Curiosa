import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import { copyOf, sendTo, shake, swell } from '../flight';
import { canApply, previewOn, type ReagentId, trophyOf } from '../game/reagents';
import type { Bounty, RunState } from '../game/run';
import type { Enemy } from '../game/types';
import { PINS, TREATMENTS } from '../game/treatments';
import { haptic } from '../haptics';
import { prefersReducedMotion, released } from '../motion';
import { enemyRoomOf } from '../rooms';
import { CardFace } from './CardFace';
import { cardName, elementVars, faceKey } from './PlayingCard';
import { ReagentCards } from './KeywordCards';
import { ReagentArt } from './ReagentArt';
import { Purse } from './Purse';
import { RichEffectText } from './RichEffectText';
import { Tooltip } from './Tooltip';
import { TooltipText } from './TooltipText';
import './trophy.css';

/** How long what was taken is in the air, and the wait between one card and the next. */
const POUR_MS = 420;
const POUR_GAP = 90;

/** What an act's second enemy leaves: one change of three, made to a hand of cards laid out from the deck. */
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
  // What was taken is poured over the cards it was given to: a piece of its own picture falls on each, and they turn.
  useLayoutEffect(() => {
    const jar = felt.current?.querySelector('.trophy-offer[aria-pressed=true] .reagent-art');
    if (!done || !jar || prefersReducedMotion()) return;
    const from = jar.getBoundingClientRect();
    felt.current!.querySelectorAll('.trophy-card[data-given]').forEach((card, i) => {
      const to = card.getBoundingClientRect();
      const drop = copyOf(jar, from, felt.current!);
      drop.classList.add('trophy-drop');
      const x = to.left + to.width / 2 - from.left - from.width / 2, y = to.top + to.height / 2 - from.top - from.height / 2;
      const trip = drop.animate([
        { transform: 'none', opacity: 0.95, easing: 'cubic-bezier(0.4, 0, 0.9, 0.6)' },
        { transform: `translate(${x * 0.45}px, ${Math.min(0, y * 0.2) - 30}px) scale(0.5) rotate(${i % 2 ? 30 : -30}deg)`, opacity: 1, offset: 0.45, easing: 'cubic-bezier(0.4, 0, 1, 0.7)' },
        { transform: `translate(${x}px, ${y}px) scale(0.16)`, opacity: 0.9 },
      ], { duration: POUR_MS * pace, delay: i * POUR_GAP * pace, fill: 'both' });
      trip.onfinish = trip.oncancel = () => drop.remove();
      released(card.animate([{ scale: '1' }, { scale: '1.14', offset: 0.3 }, { scale: '1' }], { duration: 310 * pace, delay: (POUR_MS + i * POUR_GAP) * pace, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }));
    });
    // It is poured once, at the speed it began at.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);
  // What it became stands where the offers were, and the rest of the hand stays below.
  useLayoutEffect(() => {
    if (!done) return;
    const lay = () => {
      const row = felt.current!.querySelector<HTMLElement>('.trophy-offers')!;
      const given = [...felt.current!.querySelectorAll<HTMLElement>('.trophy-card[data-given]')];
      const card = given[0];
      if (!card) return;
      const gap = card.offsetWidth * 0.16;
      const wide = Math.min(row.offsetHeight * 0.75, (row.offsetWidth - gap * (given.length - 1)) / given.length);
      const all = wide * given.length + gap * (given.length - 1);
      const left = row.offsetLeft + (innerWidth > innerHeight ? 0 : (row.offsetWidth - all) / 2);
      given.forEach((el, i) => {
        const x = left + i * (wide + gap) + wide / 2 - el.offsetLeft - el.offsetWidth / 2;
        const y = row.offsetTop + row.offsetHeight - el.offsetTop - el.offsetHeight;
        el.style.setProperty('--risen', `translate(${x}px, ${y}px) scale(${wide / el.offsetWidth})`);
      });
    };
    lay();
    window.addEventListener('resize', lay);
    return () => window.removeEventListener('resize', lay);
  }, [done]);
  useEffect(() => {
    if (done && document.documentElement.dataset.keyboard) leave.current?.focus();
  }, [done]);

  const pick = (i: number) => {
    sfx.jar(i !== choice);
    setChoice(i === choice ? null : i);
    setChosen([]);
  };
  const press = (uid: string, card: Element) => {
    if (choice === null || !trophy) {
      // There is nothing to give it yet, so the offers answer.
      sfx.refuse();
      haptic.refuse();
      felt.current?.querySelectorAll('.trophy-offer .reagent-art').forEach(shake);
      return;
    }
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
  const became = done && trophy?.effect.kind === 'treat' ? TREATMENTS[trophy.effect.treatment] : done && trophy?.effect.kind === 'pin' ? PINS[trophy.effect.pin] : null;
  const only = chosen.length === 1 ? run.template.find((c) => c.uid === chosen[0]) : undefined;
  const said = done && !became
    ? trophy?.effect.kind === 'copy' ? (run.template.length - before.template.length === 1 ? 'The copy is in your deck.' : 'The copies are in your deck.') : 'Your deck keeps the change.'
    : null;

  const go = () => {
    // The cards you changed go back into the deck as you leave.
    const pile = document.querySelector('[data-deck]');
    const given = felt.current?.querySelectorAll('.trophy-card[data-given]') ?? [];
    given.forEach((card) => sendTo(card, pile, pace));
    if (given.length) swell(pile, 1.3, 300 * pace);
    onLeave();
  };

  return (
    <section ref={felt} className="event-felt trophy-felt" aria-labelledby="trophy-name" data-picked={shown !== null || undefined} data-answered={done || undefined} style={{ '--of': cards.length } as CSSProperties}>
      <header className="shop-header"><Purse gold={run.gold} bounty={bounty} seat={purseSeat} pace={pace} /></header>
      <img className="event-room" src={enemyRoomOf(enemy.art)} alt="" aria-hidden="true" decoding="sync" draggable={false} />
      <img className="trophy-foe" src={enemy.art} alt="" aria-hidden="true" decoding="sync" draggable={false} />
      <h1 className="trophy-name" id="trophy-name">Left by the {enemy.name}</h1>
      <div className="trophy-offers" role="group" aria-label="Choose one change">
        {offers.map((id, i) => {
          const { name, rule } = trophyOf(id);
          return (
            <Tooltip key={id} triggerMode="long-press" preferred="bottom" disabled={shown === i || done} content={<TooltipText title={name} rule={rule}><ReagentCards id={id} /></TooltipText>}>
              <button type="button" className="trophy-offer" style={{ '--i': i } as CSSProperties} aria-label={name} aria-pressed={shown === i} disabled={done} onClick={() => pick(i)}>
                <ReagentArt id={id} />
              </button>
            </Tooltip>
          );
        })}
      </div>
      {/* What the one in hand does. Its place is kept while nothing is, so the cards never move. */}
      <div className="trophy-told">
        {trophy && !done && (
          <div key={trophy.id}>
            <strong className="trophy-told-name">{trophy.name}</strong>
            <span className="trophy-told-rule"><RichEffectText text={trophy.rule} /></span>
          </div>
        )}
        <div className="trophy-said" role="status">
          {became && <strong className="trophy-told-name">{only ? cardName(only) : became.name}</strong>}
          {became ? <span className="trophy-told-rule"><RichEffectText text={became.rule} /></span> : said}
        </div>
      </div>
      <div className="trophy-cards" role="group" aria-label="Cards from your deck">
        {cards.map((card, i) => {
          const kept = run.template.find((c) => c.uid === card.uid) ?? card;
          const given = chosen.includes(card.uid);
          // One that is chosen already looks as it will. Nothing is given until Change Cards.
          const shownAs = given && trophy ? previewOn(trophy, card) : card;
          const now = done ? kept : shownAs;
          // Only what was not already seen has to turn over.
          const turns = done && faceKey(shownAs) !== faceKey(kept);
          const dull = done ? !given : Boolean(trophy && !canApply(trophy, card, run.deck));
          return (
            <button key={card.uid} type="button" className={`trophy-card ${turns ? 'is-changed' : ''}`} style={{ '--i': i, '--from': i - (cards.length - 1) / 2, '--nth': chosen.indexOf(card.uid) } as CSSProperties}
              aria-label={cardName(now)} aria-pressed={!done && given} data-given={(done && given) || undefined} data-dull={dull || undefined}
              disabled={done || dull} onClick={(event) => press(card.uid, event.currentTarget)}>
              {turns && (
                <span className="p-card event-face is-before" style={elementVars(shownAs)} aria-hidden="true"><CardFace card={shownAs} preview /></span>
              )}
              <span key={faceKey(now)} className="p-card event-face" style={elementVars(now)} aria-hidden="true"><CardFace card={now} preview /></span>
            </button>
          );
        })}
      </div>
      <div className="trophy-actions">
        {!done && (
          <button type="button" className="trophy-go is-next" disabled={choice === null || !chosen.length}
            onClick={() => choice !== null && onTake(choice, chosen)}>Change Cards</button>
        )}
        <button ref={leave} type="button" className={`trophy-go ${done ? 'is-next' : 'is-leave'}`} onClick={go}>
          {done ? 'To the Shop' : 'Leave It'}
        </button>
      </div>
    </section>
  );
}
