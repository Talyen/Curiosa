import { useEffect } from 'react';
import { sfx } from '../audio';
import { topDialog } from '../dialogs';
import { DECK_BY_ID } from '../game/decks';
import { dailyRecord, type Profile } from '../game/progress';
import { type DailyDeal, seedAttunement } from '../game/rng';
import { OMENS, ROMAN } from '../game/rules';
import { OmenArt } from './OmenArt';
import { Attunement, DeckStack, OmenRules } from './SetupParts';
import { RichEffectText } from './RichEffectText';
import './menu.css';

interface DailySetupProps {
  profile: Profile;
  /** Fixed when the screen opens, so midnight can't change what is being read. */
  deal: DailyDeal;
  /** A deal from another day is unfinished, and beginning this one ends it. */
  endsDeal: boolean;
  onBack: () => void;
  onBegin: (deal: DailyDeal) => void;
}

const dayName = (dateKey: string) => {
  const [y = 2026, m = 1, d = 1] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d, 12).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
};

/** Before a Daily Deal: the deck and rules the day has picked, on the same felt as New Run, with nothing to choose. */
export function DailySetup({ profile, deal, endsDeal, onBack, onBegin }: DailySetupProps) {
  const deck = DECK_BY_ID[deal.deck];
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
        <p className="setup-date"><time dateTime={deal.dateKey}>{dayName(deal.dateKey)}</time></p>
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

      <div className="setup-stack" aria-hidden="true">
        <DeckStack deck={deal.deck} attunement={attunement} />
      </div>
      <div className="setup-about">
        <div className="setup-detail">
          <h2 className="setup-name">{deck.name}</h2>
          <p className="setup-detail-text"><RichEffectText text={deck.rule} /></p>
          {deal.deck === 'lodestone' && <Attunement element={attunement} />}
          {/* A deal always has traits, so it can be where a player first meets them. */}
          {!profile.mechanics.includes('traits') && (
            <p className="setup-detail-text">Tougher enemies have traits, each a special rule.</p>
          )}
          <p className="setup-record">{dailyRecord(profile, deal.dateKey) ?? 'Not yet tried'}</p>
        </div>

        {deal.omen > 0 && (
          <section className="omen-picker setup-kit" aria-labelledby="daily-omen">
            <h3 className="omen-heading" id="daily-omen">Omen {ROMAN[deal.omen]}</h3>
            <div className="daily-omens">
              <div className="omen-row" aria-hidden="true">
                {OMENS.slice(0, deal.omen).map((o) => <OmenArt key={o.level} omen={o} />)}
              </div>
              <OmenRules omen={deal.omen} />
            </div>
          </section>
        )}
      </div>

      <footer className="setup-footer">
        {endsDeal && <p className="setup-replace" id="daily-replace">Ends your unfinished deal</p>}
        <button type="button" className="arcade-btn is-next setup-go" aria-describedby={endsDeal ? 'daily-replace' : undefined} onClick={() => onBegin(deal)}>
          Begin
        </button>
      </footer>
    </section>
  );
}
