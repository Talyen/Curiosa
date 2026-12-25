import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { sfx } from '../audio';
import { topDialog } from '../dialogs';
import { ELEMENTS } from '../game/data';
import { DECK_BY_ID, DECKS } from '../game/decks';
import { generateSeed, normalizeSeed, seedAttunement } from '../game/rng';
import { ElementSvg } from './FantasyArt';
import { OmenArt } from './OmenArt';
import type { Profile, Unlock } from '../game/progress';
import { OMENS, ROMAN } from '../game/rules';
import type { DeckId } from '../game/types';
import './menu.css';

interface RunSetupProps {
  profile: Profile;
  /** Unlocked since the player last looked through the cabinet. */
  fresh: Unlock[];
  initialDeck: DeckId;
  initialOmen: number;
  hasActiveRun: boolean;
  onBack: () => void;
  onBegin: (deck: DeckId, omen: number, seed: string) => void;
}

/** Before a run: choose a deck and, once unlocked, an Omen. */
export function RunSetup({
  profile,
  fresh,
  initialDeck,
  initialOmen,
  hasActiveRun,
  onBack,
  onBegin,
}: RunSetupProps) {
  const [deck, setDeck] = useState<DeckId>(profile.decks.includes(initialDeck) ? initialDeck : 'vellum');
  const [omen, setOmen] = useState(initialOmen);
  const [seedOpen, setSeedOpen] = useState(false);
  const [seedInput, setSeedInput] = useState('');
  const [confirmReplace, setConfirmReplace] = useState(false);
  // The seed is drawn once per visit to the table, so the player sees Lodestone's element before committing.
  const [drawnSeed] = useState(() => generateSeed());
  const seed = normalizeSeed(seedInput) || drawnSeed;
  const attunement = seedAttunement(seed);
  const attuned = ELEMENTS[attunement];
  const chosen = DECK_BY_ID[deck];
  const showOmens = profile.mechanics.includes('omens') && profile.omen > 0;
  const unlockedDecks = DECKS.filter((d) => profile.decks.includes(d.id));

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (topDialog()) return;
      if (confirmReplace) {
        event.preventDefault();
        sfx.uiClick();
        setConfirmReplace(false);
      } else if (seedOpen) {
        event.preventDefault();
        sfx.uiClick();
        setSeedInput('');
        setSeedOpen(false);
      } else {
        event.preventDefault();
        sfx.uiClick();
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmReplace, seedOpen, onBack]);

  const handleBeginClick = () => {
    if (hasActiveRun && !confirmReplace) {
      sfx.uiClick();
      setConfirmReplace(true);
      return;
    }
    setConfirmReplace(false);
    onBegin(deck, omen, seed);
  };

  return (
    <section className="setup-felt screen-stage" aria-labelledby="setup-title">
      <header className="setup-header">
        <h1 className="setup-title" id="setup-title">New Run</h1>
      </header>

      <div className="deck-rack" role="group" aria-label="Decks">
        {unlockedDecks.map((d, i) => {
          const wins = profile.stats.deckWins[d.id] ?? 0;
          const bestOmen = profile.stats.deckBestOmen?.[d.id];
          const hasClear = wins > 0 || bestOmen !== undefined;
          const isNew = fresh.some((u) => u.kind === 'deck' && u.id === d.id);
          return (
            <button
              key={d.id}
              type="button"
              className="deck-choice"
              style={{ '--deal-delay': `${i * 45}ms` } as React.CSSProperties}
              aria-pressed={deck === d.id}
              aria-label={isNew ? `${d.name}, new` : d.name}
              onClick={() => {
                sfx.cardSelect(true);
                setDeck(d.id);
                setConfirmReplace(false);
              }}
            >
              <span
                className={`deck-back is-${d.id}`}
                aria-hidden="true"
                data-element={d.id === 'lodestone' ? attunement : undefined}
              >
                {isNew && <span className="menu-item-fresh deck-fresh" />}
                {hasClear && (
                  <span className={`deck-seal ${(bestOmen ?? 0) > 0 ? 'is-omen' : ''}`}>
                    {(bestOmen ?? 0) > 0 ? ROMAN[bestOmen!] : <Check size={10} strokeWidth={3} />}
                  </span>
                )}
              </span>
              <span className="deck-choice-name">{d.name.replace(' Deck', '')}</span>
            </button>
          );
        })}
      </div>

      <div className="setup-detail" role="status">
        <h2 key={`name-${deck}`} className="setup-detail-name">{chosen.name}</h2>
        <p key={`rule-${deck}`} className="setup-detail-text">{chosen.rule}</p>
        {deck === 'lodestone' && (
          <p className="setup-attunement" style={{ color: attuned.color }}>
            <ElementSvg element={attunement} size={14} />
            <span>This run: {attuned.name}</span>
          </p>
        )}
      </div>

      {showOmens && (
        <div className="omen-picker">
          <div className="omen-row" role="group" aria-label="Omens">
            {OMENS.filter((o) => o.level <= profile.omen).map((o) => (
              <button
                key={o.level}
                type="button"
                className="omen-choice"
                aria-pressed={o.level <= omen}
                aria-label={`Omen ${ROMAN[o.level]}, ${o.name}. ${o.rule}`}
                onClick={() => {
                  sfx.cardSelect(o.level !== omen);
                  setOmen(o.level === omen ? o.level - 1 : o.level);
                }}
              >
                <OmenArt omen={o} />
              </button>
            ))}
          </div>
          <p className="omen-rule" aria-live="polite">
            <span key={omen} className="omen-rule-text">
              {omen === 0 ? 'Turn over an Omen for a harder run' : (
                <><span className="omen-name">{OMENS[omen - 1].name}</span> {OMENS[omen - 1].rule}</>
              )}
            </span>
          </p>
        </div>
      )}

      {confirmReplace ? (
        <div className="confirm-end-box is-neutral setup-confirm-box">
          <span className="confirm-end-text">
            This replaces the run you have in progress.
          </span>
          <div className="confirm-end-actions">
            <button type="button" className="confirm-yes-btn is-gold" onClick={handleBeginClick}>
              Begin New Run
            </button>
            <button
              type="button"
              className="confirm-cancel-btn"
              autoFocus
              onClick={() => {
                sfx.uiClick();
                setConfirmReplace(false);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <footer className="setup-footer">
          <button
            type="button"
            className="arcade-btn is-reroll"
            onClick={() => {
              sfx.uiClick();
              onBack();
            }}
          >
            Back
          </button>
          <button
            type="button"
            className="arcade-btn is-next"
            onClick={handleBeginClick}
          >
            Begin
          </button>
        </footer>
      )}

      <div className="setup-seed">
        {!seedOpen ? (
          <button
            type="button"
            className="setup-seed-toggle"
            onClick={() => {
              sfx.uiClick();
              setSeedOpen(true);
            }}
          >
            Enter seed
          </button>
        ) : (
          <div className="setup-seed-bar">
            <label className="sr-only" htmlFor="run-seed-input">Run seed</label>
            <input
              id="run-seed-input"
              type="text"
              className="setup-seed-input"
              placeholder="Random seed"
              value={seedInput}
              maxLength={24}
              autoComplete="off"
              spellCheck={false}
              autoFocus
              onChange={(e) => setSeedInput(e.target.value)}
            />
            <button
              type="button"
              className="setup-seed-clear"
              aria-label="Close seed entry"
              onClick={() => {
                sfx.uiClick();
                setSeedInput('');
                setSeedOpen(false);
              }}
            >
              <X size={14} />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
