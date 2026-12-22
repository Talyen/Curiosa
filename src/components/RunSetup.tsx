import { useEffect, useState } from 'react';
import { Check, Lock, X } from 'lucide-react';
import { sfx } from '../audio';
import { ELEMENTS } from '../game/data';
import { DECK_BY_ID, DECKS, randomElement } from '../game/decks';
import { normalizeSeed } from '../game/rng';
import { ElementSvg } from './FantasyArt';
import { OmenArt } from './OmenArt';
import { DECK_CONDITIONS, Profile } from '../game/progress';
import { OMENS, ROMAN } from '../game/rules';
import { DeckId, ElementType } from '../game/types';
import './menu.css';

interface RunSetupProps {
  profile: Profile;
  initialDeck: DeckId;
  initialOmen: number;
  hasActiveRun: boolean;
  onBack: () => void;
  onBegin: (deck: DeckId, omen: number, attunement: ElementType, seed?: string, dailyDate?: string) => void;
}

/** Before a run: choose a deck and, once unlocked, an Omen. */
export function RunSetup({
  profile,
  initialDeck,
  initialOmen,
  hasActiveRun,
  onBack,
  onBegin,
}: RunSetupProps) {
  const [deck, setDeck] = useState<DeckId>(initialDeck);
  const [omen, setOmen] = useState(initialOmen);
  const [seedOpen, setSeedOpen] = useState(false);
  const [seedInput, setSeedInput] = useState('');
  const [confirmReplace, setConfirmReplace] = useState(false);
  // Lodestone's element is drawn once per visit to the table, so the player sees it before committing.
  const [attunement] = useState(() => randomElement());
  const attuned = ELEMENTS[attunement];
  const unlocked = profile.decks.includes(deck);
  const chosen = DECK_BY_ID[deck];
  const condition = DECK_CONDITIONS.find((c) => c.id === deck)?.condition;
  const showOmens = profile.mechanics.includes('omens') && profile.omen > 0;
  const unlockedDecks = DECKS.filter((d) => profile.decks.includes(d.id));
  const chosenWins = profile.stats.deckWins[deck] ?? 0;
  const chosenBestOmen = profile.stats.deckBestOmen?.[deck];

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (document.querySelector('dialog[open]')) return;
      if (confirmReplace) {
        event.preventDefault();
        setConfirmReplace(false);
      } else if (seedOpen) {
        event.preventDefault();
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

  const handleRandomDeck = () => {
    if (unlockedDecks.length < 2) return;
    const candidates = unlockedDecks.filter((d) => d.id !== deck);
    const pick = candidates[Math.floor(Math.random() * candidates.length)] ?? unlockedDecks[0];
    sfx.cardSelect(true);
    setDeck(pick.id);
    setConfirmReplace(false);
  };

  const handleBeginClick = () => {
    if (!unlocked) return;
    if (hasActiveRun && !confirmReplace) {
      sfx.uiClick();
      setConfirmReplace(true);
      return;
    }
    setConfirmReplace(false);
    onBegin(deck, omen, attunement, normalizeSeed(seedInput) || undefined);
  };

  return (
    <section className="setup-felt screen-stage" aria-labelledby="setup-title">
      <header className="setup-header">
        <h1 className="setup-title" id="setup-title">New Run</h1>
      </header>

      <div className="deck-rack" role="group" aria-label="Decks">
        {DECKS.map((d, i) => {
          const open = profile.decks.includes(d.id);
          const wins = profile.stats.deckWins[d.id] ?? 0;
          const bestOmen = profile.stats.deckBestOmen?.[d.id];
          const hasClear = open && (wins > 0 || bestOmen !== undefined);
          return (
            <button
              key={d.id}
              type="button"
              className={`deck-choice ${open ? '' : 'is-locked'}`}
              style={{ '--deal-delay': `${i * 45}ms` } as React.CSSProperties}
              aria-pressed={deck === d.id}
              aria-label={open ? d.name : `${d.name}, locked`}
              onClick={() => {
                sfx.cardSelect(true);
                setDeck(d.id);
                setConfirmReplace(false);
              }}
            >
              <span
                className={`deck-back is-${d.id}`}
                aria-hidden="true"
                data-element={d.id === 'lodestone' && open ? attunement : undefined}
              >
                {!open && <Lock size={18} />}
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
        <div className="setup-detail-head">
          <h2 className="setup-detail-name">{chosen.name}</h2>
          {unlocked && chosenWins > 0 && (
            <span className="cabinet-deck-stamp">
              {chosenWins} {chosenWins === 1 ? 'win' : 'wins'}
            </span>
          )}
          {unlocked && (chosenBestOmen ?? 0) > 0 && (
            <span className="cabinet-deck-stamp is-omen">
              Omen {ROMAN[chosenBestOmen!]}
            </span>
          )}
        </div>
        <p className="setup-detail-text">{unlocked ? chosen.rule : condition}</p>
        {unlocked && deck === 'lodestone' && (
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
            {omen === 0 ? 'Turn over an Omen for a harder run' : (
              <><span className="omen-name">{OMENS[omen - 1].name}</span> {OMENS[omen - 1].rule}</>
            )}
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
            disabled={!unlocked}
            onClick={handleBeginClick}
          >
            {unlocked ? 'Begin' : 'Locked'}
          </button>
        </footer>
      )}

      <div className="setup-seed">
        {!seedOpen && unlockedDecks.length > 1 && (
          <button type="button" className="setup-seed-toggle" onClick={handleRandomDeck}>Random deck</button>
        )}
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
