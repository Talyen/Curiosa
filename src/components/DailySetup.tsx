import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import { sendDeck } from '../deal';
import { topDialog } from '../dialogs';
import { DECK_BY_ID } from '../game/decks';
import { type DailyDeal, seedAttunement } from '../game/rng';
import { OMENS } from '../game/rules';
import type { RunState } from '../game/run';
import { prefersReducedMotion } from '../motion';
import { setupArt } from '../preload';
import { DeckBack, DECK_BRIGHT } from './DeckBack';
import { OmenArt } from './OmenArt';
import { RichEffectText } from './RichEffectText';
import { endsRun } from './runPlace';
import { useDrift } from './useDrift';
import { WayOut } from './WayOut';
import './dealt.css';
import './run-setup.css';
import './daily.css';

interface DailySetupProps {
  /** Fixed when the screen opens, so midnight can't change what is being read. */
  deal: DailyDeal;
  /** An earlier day's deal still under way, which beginning this one ends. */
  replaces: RunState | null;
  pace: number;
  onBack: () => void;
  onBegin: (deal: DailyDeal) => void;
}

/** Before a Daily Deal: New Run with the deck and Omens the day has picked, and nothing to choose. */
export function DailySetup({ deal, replaces, pace, onBack, onBegin }: DailySetupProps) {
  const deck = DECK_BY_ID[deal.deck];
  const omens = OMENS.slice(0, deal.omen);
  const attunement = seedAttunement(deal.seed);
  const [drifts, point] = useDrift();
  const body = useRef<HTMLSpanElement | null>(null);
  const [going, setGoing] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || topDialog()) return;
      event.preventDefault();
      sfx.uiClick();
      onBack();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack]);

  const begin = () => {
    if (going) return;
    sfx.slip();
    if (body.current) sendDeck(body.current, pace);
    setGoing(true);
    onBegin(deal);
  };

  return (
    <section className={`new-run on-deck is-daily ${going ? 'is-dealing' : ''}`} aria-label="Daily Deal" style={{ '--bright': DECK_BRIGHT[deal.deck] } as CSSProperties}
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse' && !prefersReducedMotion()) point(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1);
      }}>
      <div className="nr-place">
        <div className="nr-rooms"><div className="nr-room"><div><img ref={drifts} src={setupArt(`${deal.deck}-room`)} alt="" draggable={false} /></div></div></div>
        <div className="nr-day" data-on={!omens.length} />
        <div className="nr-night" data-on={omens.length > 0} style={{ '--late': 0 } as CSSProperties} />
        {omens.length > 0 && <div className="nr-stage daily-omens" aria-hidden="true">{omens.map((o) => <OmenArt key={o.level} omen={o} />)}</div>}
        <div className="nr-stage is-front" aria-hidden="true">
          <div className="nr-flight is-top">
            <span ref={(el) => { body.current = el; return drifts(el); }} className="nr-body">
              <span className={`nr-face is-${deal.deck}`}><DeckBack deck={deal.deck} element={attunement} /></span>
              <span className="dealt-varnish"><i /></span>
            </span>
          </div>
        </div>
      </div>
      <div className="nr-words">
        <div className="nr-about">
          <p className="daily-name">Daily Deal</p>
          <h1>{deck.name.replace(' Deck', '')}</h1>
          <p><RichEffectText text={deck.id === 'lodestone' ? `18 cards are {e:${attunement}}` : deck.rule} /></p>
          {omens.length > 0 && (
            <ul className="daily-rules" aria-label="Omens">
              {omens.map((o) => <li key={o.level}><strong>{o.name}</strong><RichEffectText text={o.rule} /></li>)}
            </ul>
          )}
        </div>
        <div className="nr-acts">
          <button type="button" className="nr-do is-next setup-go" aria-describedby={replaces ? 'daily-replace' : undefined} onClick={begin}>Begin</button>
          {replaces && <p className="nr-note" id="daily-replace">{endsRun(replaces)}</p>}
        </div>
      </div>
      <WayOut to="home" className="setup-back" onClick={() => { sfx.uiClick(); onBack(); }} />
    </section>
  );
}
