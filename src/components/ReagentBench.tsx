import { type CSSProperties, useEffect, useLayoutEffect, useRef } from 'react';
import { arriveFrom, FLIGHT_MS, sendTo, swell } from '../flight';
import { ELEMENTS } from '../game/data';
import { canApply, previewOn, replacedBy, type ReagentDef } from '../game/reagents';
import type { CardSpec, DeckId, Enemy } from '../game/types';
import { reagentRoomOf } from '../rooms';
import { CardFace } from './CardFace';
import { ElementSvg } from './FantasyArt';
import { cardName, elementVars, faceKey } from './PlayingCard';
import { ReagentArt } from './ReagentArt';
import { RichEffectText } from './RichEffectText';
import './reagent-bench.css';

/** Long enough to see what each card became. */
const SHOW_MS = 1050;

interface ReagentBenchProps {
  using: ReagentDef;
  /** The cards laid out, as they were before it was used. */
  cards: CardSpec[];
  deck: DeckId;
  chosen: string[];
  /** Once it is used: what each card has become, or nothing for one that is gone. */
  became: ((uid: string) => CardSpec | undefined) | null;
  boss: Enemy | null;
  /** The slot it was taken from. */
  from: HTMLElement | null;
  pace: number;
  onChoose: (uid: string) => void;
  onUse: () => void;
  onPutBack: () => void;
  /** The changed cards have gone back to the deck. */
  onDone: () => void;
}

/** A carried reagent in use between fights. Its painting makes the room, and cards from the deck are laid out like a hand. */
export function ReagentBench({ using, cards, deck, chosen, became, boss, from, pace, onChoose, onUse, onPutBack, onDone }: ReagentBenchProps) {
  const bench = useRef<HTMLDivElement>(null);
  const jar = useRef<HTMLDivElement>(null);
  const ready = chosen.length >= (using.needs ?? 1);
  const used = became !== null;

  useLayoutEffect(() => {
    if (jar.current && from) arriveFrom(jar.current, from.getBoundingClientRect(), pace);
    if (document.documentElement.dataset.keyboard) bench.current?.querySelector<HTMLElement>('.bench-card:enabled, .shop-put-back')?.focus();
    // It is brought in once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finished = useRef(false);
  const homeTimer = useRef(0);
  const finish = useRef(() => {});
  useEffect(() => {
    finish.current = () => {
      if (finished.current) return;
      finished.current = true;
      window.clearTimeout(homeTimer.current);
      const pile = document.querySelector('[data-deck]');
      bench.current?.querySelectorAll<HTMLElement>('.bench-card.is-changed').forEach((card) => {
        sendTo(card, pile, pace);
        // It has left the room, which fades without it.
        card.style.visibility = 'hidden';
      });
      // What burned stays gone while the room fades.
      bench.current?.querySelectorAll<HTMLElement>('.bench-card.is-gone').forEach((card) => { card.style.visibility = 'hidden'; });
      window.setTimeout(() => swell(pile), FLIGHT_MS * pace);
      onDone();
    };
  });
  // A press anywhere sends them home at once.
  useEffect(() => {
    if (!used) return;
    homeTimer.current = window.setTimeout(() => finish.current(), SHOW_MS * pace);
    return () => window.clearTimeout(homeTimer.current);
  }, [used, pace]);

  const putBack = () => {
    if (jar.current) sendTo(jar.current, from, pace, true);
    onPutBack();
  };
  const middle = (cards.length - 1) / 2;
  const first = using.effect.kind === 'distil' && chosen.length === 1 && cards.find((c) => c.uid === chosen[0]);

  return (
    <div ref={bench} className="shop-detail" onClick={() => { if (used) finish.current(); }} data-used={used || undefined} style={{ '--beat': `${pace}ms` } as CSSProperties}>
      <img className="bench-room" src={reagentRoomOf(using.id)} alt="" aria-hidden="true" decoding="sync" draggable={false} />
      <div ref={jar} className="bench-jar" aria-hidden="true"><ReagentArt id={using.id} /></div>
      <div className="bench-words">
        <h2 className="bench-name">{using.name}</h2>
        <p className="bench-rule" role="status">
          {first ? `${cardName(first)} becomes a copy of the second.` : <RichEffectText text={(!used && replacedBy(using, cards.filter((c) => chosen.includes(c.uid)))) || using.rule} />}
        </p>
        {/* What the cards are being readied for. */}
        {boss && (
          <p className="bench-foe">
            <img src={boss.art} alt="" decoding="sync" draggable={false} />
            <strong>{boss.name}</strong>
            <span style={{ color: ELEMENTS[boss.weakness].color }}><ElementSvg element={boss.weakness} size={16} /> Weak to {ELEMENTS[boss.weakness].name}</span>
            <span style={{ color: ELEMENTS[boss.resistance].color }}><ElementSvg element={boss.resistance} size={16} /> Resists {ELEMENTS[boss.resistance].name}</span>
          </p>
        )}
      </div>
      {cards.length ? (
        <div className="bench-cards" role="group" aria-label={`Choose cards for ${using.name}`}>
          {cards.map((card, i) => {
            // One that is chosen already looks as it will, until the reagent is used or the choice taken back.
            const now = became ? became(card.uid) : chosen.includes(card.uid) ? previewOn(using, card, chosen[0] === card.uid ? cards.find((c) => c.uid === chosen[1]) : undefined) : card;
            const changed = used && now && faceKey(now) !== faceKey(card);
            const copied = used && using.effect.kind === 'copy' && chosen.includes(card.uid);
            return (
              <button key={card.uid} type="button" className={`bench-card ${changed || copied ? 'is-changed' : ''} ${now ? '' : 'is-gone'}`}
                style={{ '--i': i, '--from': i - middle } as CSSProperties} data-uid={card.uid}
                disabled={used || !canApply(using, card, deck)} aria-pressed={!used && chosen.includes(card.uid)} aria-label={cardName(now ?? card)} onClick={() => onChoose(card.uid)}>
                {changed && <span className="p-card bench-face is-before" style={elementVars(card)} aria-hidden="true"><CardFace card={card} /></span>}
                <span key={now ? faceKey(now) : 'gone'} className="p-card bench-face" style={elementVars(now ?? card)} aria-hidden="true"><CardFace card={now ?? card} /></span>
                {copied && <span className="p-card bench-face is-copy" style={elementVars(card)} aria-hidden="true"><CardFace card={card} /></span>}
              </button>
            );
          })}
        </div>
      ) : <p className="bench-none">Only works in a fight.</p>}
      <div className="bench-actions">
        {cards.length > 0 && (
          <button type="button" className="bench-do is-next" disabled={!ready || used} onClick={onUse}>{using.verb}</button>
        )}
        <button type="button" className="bench-do shop-put-back" disabled={used} onClick={putBack}>Put Back</button>
      </div>
    </div>
  );
}
