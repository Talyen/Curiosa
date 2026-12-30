import { useEffect } from 'react';
import { sfx } from '../audio';
import { topDialog } from '../dialogs';
import { DECK_BY_ID } from '../game/decks';
import { type DailyDeal, seedAttunement } from '../game/rng';
import { OMENS } from '../game/rules';
import type { RunState } from '../game/run';
import { OmenArt } from './OmenArt';
import { DeckStack, OmenIcon } from './SetupParts';
import { RichEffectText } from './RichEffectText';
import { endsRun } from './runPlace';
import './menu.css';

interface DailySetupProps {
  /** Fixed when the screen opens, so midnight can't change what is being read. */
  deal: DailyDeal;
  /** An earlier day's deal still under way, which beginning this one ends. */
  replaces: RunState | null;
  onBack: () => void;
  onBegin: (deal: DailyDeal) => void;
}

/** Before a Daily Deal: the deck and rules the day has picked, on the same felt as New Run, with nothing to choose. */
export function DailySetup({ deal, replaces, onBack, onBegin }: DailySetupProps) {
  const deck = DECK_BY_ID[deal.deck];
  const omens = OMENS.slice(0, deal.omen);
  const attunement = seedAttunement(deal.seed);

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

  return (
    <section className="setup-felt is-daily screen-stage" aria-labelledby="daily-title">
      <header className="setup-header">
        <h1 className="setup-title" id="daily-title">Daily Deal</h1>
        <button
          type="button"
          className="arcade-btn shop-action-btn setup-back"
          onClick={() => {
            sfx.uiClick();
            onBack();
          }}
        >
          Back
        </button>
      </header>

      <div className="daily-offer">
        <div className="daily-fan" aria-hidden="true">
          {omens.map((o) => <OmenArt key={o.level} omen={o} />)}
          <div className="setup-stack">
            <DeckStack deck={deal.deck} attunement={attunement} />
          </div>
        </div>
        <div className="daily-copy">
          <h2 className="setup-name">{deck.name}</h2>
          <p className="setup-detail-text">
            <RichEffectText text={deck.id === 'lodestone' ? `18 cards are {e:${attunement}}` : deck.rule} />
          </p>
          {omens.length > 0 && (
            <ul className="daily-rules" aria-label="Omens">
              {omens.map((o) => (
                <li key={o.level}>
                  <OmenIcon omen={o} />
                  <span><RichEffectText text={o.rule} /></span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <footer className="daily-way">
        {replaces && <p className="setup-replace" id="daily-replace">{endsRun(replaces)}</p>}
        <button type="button" className="arcade-btn is-next setup-go" aria-describedby={replaces ? 'daily-replace' : undefined} onClick={() => onBegin(deal)}>
          Begin
        </button>
      </footer>
    </section>
  );
}
