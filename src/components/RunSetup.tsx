import { useMemo, useState } from 'react';
import { ArrowRight, Calendar, Check, Hash, Library, Lock, X } from 'lucide-react';
import { ELEMENTS } from '../game/data';
import { DECK_BY_ID, DECKS, randomElement } from '../game/decks';
import { dailyDeal, normalizeSeed } from '../game/rng';
import { ElementSvg } from './FantasyArt';
import { OmenArt } from './OmenArt';
import { Tooltip } from './Tooltip';
import { DECK_CONDITIONS, Profile } from '../game/progress';
import { OMENS, ROMAN } from '../game/rules';
import { DeckId, ElementType } from '../game/types';
import './menu.css';

interface RunSetupProps {
  profile: Profile;
  initialDeck: DeckId;
  initialOmen: number;
  onBegin: (deck: DeckId, omen: number, attunement: ElementType, seed?: string, dailyDate?: string) => void;
  onOpenCabinet: () => void;
}

/** Before a run: choose a deck and, once unlocked, an Omen. */
export function RunSetup({ profile, initialDeck, initialOmen, onBegin, onOpenCabinet }: RunSetupProps) {
  const [deck, setDeck] = useState<DeckId>(initialDeck);
  const [omen, setOmen] = useState(initialOmen);
  const [seedOpen, setSeedOpen] = useState(false);
  const [seedInput, setSeedInput] = useState('');
  const today = useMemo(() => dailyDeal(), []);
  const dailyCleared = profile.stats.dailyClears?.includes(today.dateKey) ?? false;
  // Lodestone's element is drawn once per visit to the table, so the player sees it before committing.
  const [attunement] = useState(() => randomElement());
  const attuned = ELEMENTS[attunement];
  const unlocked = profile.decks.includes(deck);
  const chosen = DECK_BY_ID[deck];
  const condition = DECK_CONDITIONS.find((c) => c.id === deck)?.condition;
  const showOmens = profile.mechanics.includes('omens') && profile.omen > 0;

  return (
    <section className="setup-felt" aria-labelledby="setup-title">
      <header className="setup-header">
        <h1 className="setup-title" id="setup-title">Curiosa</h1>
        <p className="setup-prompt">Choose a deck</p>
      </header>

      <div className="deck-rack" role="group" aria-label="Decks">
        {DECKS.map((d, i) => {
          const open = profile.decks.includes(d.id);
          return (
            <button
              key={d.id}
              type="button"
              className={`deck-choice ${open ? '' : 'is-locked'}`}
              style={{ '--deal-delay': `${i * 45}ms` } as React.CSSProperties}
              aria-pressed={deck === d.id}
              aria-label={open ? d.name : `${d.name}, locked`}
              onClick={() => setDeck(d.id)}
            >
              <span
                className={`deck-back is-${d.id}`}
                aria-hidden="true"
                data-element={d.id === 'lodestone' && open ? attunement : undefined}
              >
                {!open && <Lock size={18} />}
              </span>
              <span className="deck-choice-name">{d.name.replace(' Deck', '')}</span>
            </button>
          );
        })}
      </div>

      <div className="setup-detail" role="status">
        <h2 className="setup-detail-name">{chosen.name}</h2>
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
          <div className="option-segmented" role="group" aria-label="Omen">
            {[0, ...OMENS.filter((o) => o.level <= profile.omen).map((o) => o.level)].map((level) => (
              <button
                key={level}
                type="button"
                className={`opt-seg-btn ${omen === level ? 'is-active' : ''}`}
                aria-pressed={omen === level}
                aria-label={level ? `Omen ${ROMAN[level]}, ${OMENS[level - 1].name}` : 'No Omen'}
                onClick={() => setOmen(level)}
              >
                {level ? ROMAN[level] : 'None'}
              </button>
            ))}
          </div>
          <p className="omen-rule" aria-live="polite">
            {omen === 0 ? 'No Omen. Enemies follow the usual rules.' : (
              <>
                <OmenArt omen={OMENS[omen - 1]} />
                <span>
                  <span className="omen-name">{OMENS[omen - 1].name}</span> {OMENS[omen - 1].rule}
                  {omen > 1 && ' And every Omen before it.'}
                </span>
              </>
            )}
          </p>
        </div>
      )}

      <footer className="setup-footer">
        <button type="button" className="arcade-btn is-reroll" onClick={onOpenCabinet}>
          <Library size={16} /> Cabinet
        </button>
        <button
          type="button"
          className="arcade-btn is-next"
          disabled={!unlocked}
          onClick={() => onBegin(deck, omen, attunement, normalizeSeed(seedInput) || undefined)}
        >
          {unlocked ? <>Begin <ArrowRight size={16} /></> : 'Locked'}
        </button>
      </footer>

      <div className="setup-seed">
        {!seedOpen ? (
          <>
            <Tooltip
              variant="compact"
              preferred="bottom"
              content={`Daily Deal · ${DECK_BY_ID[today.deck].name}${today.omen ? ` · Omen ${ROMAN[today.omen]}` : ''}`}
            >
              <button
                type="button"
                className={`setup-seed-toggle ${dailyCleared ? 'is-cleared' : ''}`}
                onClick={() => onBegin(today.deck, today.omen, today.attunement, today.seed, today.dateKey)}
              >
                {dailyCleared ? <Check size={13} /> : <Calendar size={13} />}
                Daily Deal
              </button>
            </Tooltip>
            <span className="setup-seed-sep" aria-hidden="true">·</span>
            <button type="button" className="setup-seed-toggle" onClick={() => setSeedOpen(true)}>
              <Hash size={13} /> Enter seed
            </button>
          </>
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
              onChange={(e) => setSeedInput(e.target.value)}
            />
            <button
              type="button"
              className="setup-seed-clear"
              aria-label="Close seed entry"
              onClick={() => {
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
