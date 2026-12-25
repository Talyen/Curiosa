import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { sfx } from '../audio';
import { topDialog } from '../dialogs';
import { CHALLENGE_BY_ID, CHALLENGES } from '../game/challenges';
import { ELEMENTS } from '../game/data';
import { DECK_BY_ID, DECKS } from '../game/decks';
import { enteredSeed, generateSeed, seedAttunement } from '../game/rng';
import { ElementSvg } from './FantasyArt';
import { OmenArt } from './OmenArt';
import type { Profile, Unlock } from '../game/progress';
import { OMENS, ROMAN } from '../game/rules';
import type { ChallengeId, DeckId } from '../game/types';
import './menu.css';

interface RunSetupProps {
  profile: Profile;
  /** Unlocked since the player last looked through the cabinet. */
  fresh: Unlock[];
  initialDeck: DeckId;
  initialOmen: number;
  hasActiveRun: boolean;
  onBack: () => void;
  onBegin: (deck: DeckId, omen: number, seed: string, challenge?: ChallengeId) => void;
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
  const [mode, setMode] = useState<'standard' | 'challenges'>('standard');
  const [challenge, setChallenge] = useState<ChallengeId>(CHALLENGES[0].id);
  const [seedOpen, setSeedOpen] = useState(false);
  const [seedInput, setSeedInput] = useState('');
  const [confirmReplace, setConfirmReplace] = useState(false);
  // The seed is drawn once per visit to the table, so the player sees Lodestone's element before committing.
  const [drawnSeed] = useState(() => generateSeed());
  const seed = enteredSeed(seedInput) || drawnSeed;
  const attunement = seedAttunement(seed);
  const attuned = ELEMENTS[attunement];
  const chosen = DECK_BY_ID[deck];
  const chosenChallenge = CHALLENGE_BY_ID[challenge];
  const showChallenges = profile.stats.wins > 0 || (profile.stats.bestAct ?? 0) >= 3;
  const showOmens = mode === 'standard' && profile.mechanics.includes('omens') && profile.omen > 0;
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
    if (mode === 'challenges') {
      onBegin(chosenChallenge.deck, 0, seed, challenge);
    } else {
      onBegin(deck, omen, seed);
    }
  };

  return (
    <section className="setup-felt screen-stage" aria-labelledby="setup-title">
      <header className="setup-header">
        <h1 className="setup-title" id="setup-title">New Run</h1>
        {showChallenges && (
          <div className="setup-mode-switch" role="tablist" aria-label="Run mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'standard'}
              className="setup-mode-tab"
              onClick={() => {
                sfx.uiClick();
                setMode('standard');
                setConfirmReplace(false);
              }}
            >
              Decks
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'challenges'}
              className="setup-mode-tab"
              onClick={() => {
                sfx.uiClick();
                setMode('challenges');
                setConfirmReplace(false);
              }}
            >
              Challenges
            </button>
          </div>
        )}
      </header>

      {mode === 'standard' ? (
        <>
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
            <p key={`rule-${deck}`} className="setup-detail-text">{chosen.rule}</p>
            {deck === 'lodestone' && (
              <p className="setup-attunement" style={{ color: attuned.color }}>
                <ElementSvg element={attunement} size={14} />
                <span>This run: {attuned.name}</span>
              </p>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="challenge-rack" role="group" aria-label="Curator Challenges">
            {CHALLENGES.map((c, i) => {
              const cleared = profile.stats.challengeClears?.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  className="challenge-choice"
                  style={{ '--deal-delay': `${i * 45}ms` } as React.CSSProperties}
                  aria-pressed={challenge === c.id}
                  onClick={() => {
                    sfx.cardSelect(true);
                    setChallenge(c.id);
                    setConfirmReplace(false);
                  }}
                >
                  <span className="challenge-choice-name">{c.name}</span>
                  {cleared && (
                    <span className="deck-seal is-omen" aria-label="Cleared">
                      <Check size={10} strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="setup-detail" role="status">
            <p key={`challenge-${challenge}`} className="setup-detail-text">{chosenChallenge.rule}</p>
          </div>
        </>
      )}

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

      {/* A question about the saved run takes this line, so nothing on the table moves. */}
      <div className="setup-seed">
        {confirmReplace ? (
          <p className="setup-replace" id="setup-replace" role="alert">Replace your saved run?</p>
        ) : !seedOpen ? (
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
          <form
            className="setup-seed-bar"
            onSubmit={(e) => {
              e.preventDefault();
              handleBeginClick();
            }}
          >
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
          </form>
        )}
      </div>

      {/* Cancel falls under the pointer that pressed Begin, so pressing twice can't lose a run. */}
      {confirmReplace ? (
        <footer key="confirm" className="setup-footer">
          <button type="button" className="arcade-btn is-next" aria-describedby="setup-replace" onClick={handleBeginClick}>
            Replace
          </button>
          <button
            type="button"
            className="arcade-btn is-reroll"
            aria-describedby="setup-replace"
            autoFocus
            onClick={() => {
              sfx.uiClick();
              setConfirmReplace(false);
            }}
          >
            Cancel
          </button>
        </footer>
      ) : (
        <footer key="begin" className="setup-footer">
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
    </section>
  );
}
