import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { arriveFrom, sweepLater } from '../flight';
import { prefersReducedMotion } from '../motion';
import { Check, X } from 'lucide-react';
import { sfx } from '../audio';
import { topDialog } from '../dialogs';
import { CHALLENGE_BY_ID } from '../game/challenges';
import { ELEMENTS, RELIC_POOL } from '../game/data';
import { DECK_BY_ID, DECKS } from '../game/decks';
import { enteredSeed, generateSeed, seedAttunement } from '../game/rng';
import { challengeCurios } from '../game/run';
import { curioRule } from '../game/finishes';
import { RichEffectText } from './RichEffectText';
import { CurioArt } from './CurioArt';
import { ElementSvg } from './FantasyArt';
import { OmenArt } from './OmenArt';
import { hasChallenges, openChallenges, type Profile, type Unlock } from '../game/progress';
import { OMENS, ROMAN } from '../game/rules';
import type { ChallengeId, DeckId } from '../game/types';
import './menu.css';

/** Each challenge is shown by the Curio that says most about it. */
const EMBLEMS: Record<ChallengeId, string> = {
  'glass-menagerie': 'glaziers-kiln',
  'gilded-cage': 'gilded-coinpurse',
  'shifting-table': 'weathervane',
  minimalist: 'carving-knife',
  'all-in': 'wager-coin',
  'alchemists-gambit': 'alchemists-mortar',
  'steady-hand': 'clockwork-key',
  'royal-court': 'court-mirror',
  'hall-of-mirrors': 'mirror-frame',
  'high-roller': 'minting-die',
};
const emblemOf = (id: ChallengeId) => RELIC_POOL.find((r) => r.id === EMBLEMS[id])!;
export const CHALLENGE_EMBLEM_IDS: readonly string[] = Object.values(EMBLEMS);

const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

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

/** Before a run: choose a deck and, once unlocked, an Omen, or one of the challenges. */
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
  /** A challenge brings its own deck and rules, so it takes the deck's place. */
  const [challenge, setChallenge] = useState<ChallengeId | null>(null);
  const [seedOpen, setSeedOpen] = useState(false);
  const [seedInput, setSeedInput] = useState('');
  const [confirmReplace, setConfirmReplace] = useState(false);
  // The seed is drawn once per visit to the table, so the player sees Lodestone's element before committing.
  const [drawnSeed] = useState(() => generateSeed());
  const seed = enteredSeed(seedInput) || drawnSeed;
  const attunement = seedAttunement(seed);
  const attuned = ELEMENTS[attunement];
  const chosen = challenge ? CHALLENGE_BY_ID[challenge] : DECK_BY_ID[deck];
  const kit = challenge ? challengeCurios(challenge) : [];
  const showChallenges = hasChallenges(profile);
  const showOmens = !challenge && profile.mechanics.includes('omens') && profile.omen > 0;
  const unlockedDecks = DECKS.filter((d) => profile.decks.includes(d.id));

  // What was picked from the rack grows out of its place there, as the last one is put away.
  const challenges = useRef<HTMLDivElement>(null);
  const stack = useRef<HTMLDivElement>(null);
  const picked = useRef<{ from: DOMRect; sweep: () => void } | null>(null);
  const pickUp = (choice: HTMLElement) => {
    if (choice.getAttribute('aria-pressed') === 'true' || !stack.current) return;
    picked.current = {
      from: choice.firstElementChild!.getBoundingClientRect(),
      sweep: sweepLater([stack.current], stack.current.closest('main'), 0.55),
    };
  };
  useLayoutEffect(() => {
    const pick = picked.current;
    picked.current = null;
    if (!pick || !stack.current || prefersReducedMotion()) return;
    stack.current.style.animation = 'none';
    pick.sweep();
    arriveFrom(stack.current, pick.from, 0.55);
  }, [deck, challenge]);

  // Where the list has to scroll, the Omen just added is the one to read.
  const rules = useRef<HTMLDListElement>(null);
  useEffect(() => {
    if (rules.current) rules.current.scrollTop = rules.current.scrollHeight;
  }, [omen]);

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
    if (challenge) {
      onBegin(CHALLENGE_BY_ID[challenge].deck, 0, seed, challenge);
    } else {
      onBegin(deck, omen, seed);
    }
  };

  const wins = profile.stats.deckWins[deck] ?? 0;
  const bestOmen = profile.stats.deckBestOmen?.[deck] ?? 0;
  const record = challenge
    ? `${DECK_BY_ID[CHALLENGE_BY_ID[challenge].deck].name}. ${profile.stats.challengeClears?.includes(challenge) ? 'Won.' : 'Not yet won.'}`
    : wins > 0 ? `Won ${times(wins)}${bestOmen > 0 ? `, at best with Omen ${ROMAN[bestOmen]}` : ''}`
    : bestOmen > 0 ? `Won with Omen ${ROMAN[bestOmen]}` : 'Not yet won';

  return (
    <section className="setup-felt screen-stage" aria-labelledby="setup-title">
      <header className="setup-header">
        <h1 className="setup-title" id="setup-title">New Run</h1>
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

      {/* What will be played, large. The rack below only chooses it, so nothing here changes place. */}
      <div ref={stack} className="setup-stack" key={challenge ?? deck} data-keep={challenge ? undefined : 'deck'} aria-hidden="true">
        {challenge ? <span className="setup-emblem"><CurioArt relic={emblemOf(challenge)} /></span> : [0, 1, 2].map((layer) => (
          <span
            key={layer}
            className={`deck-back is-${deck}`}
            style={{ '--layer': layer } as React.CSSProperties}
            data-element={deck === 'lodestone' ? attunement : undefined}
          />
        ))}
      </div>
      <div className="setup-about">
        <div className="setup-detail" role="status" key={challenge ?? deck}>
          <h2 className="setup-name">{chosen.name}</h2>
          <p className="setup-detail-text">{chosen.rule}</p>
          {!challenge && deck === 'lodestone' && (
            <p className="setup-attunement" style={{ color: attuned.color }}>
              <ElementSvg element={attunement} size={14} />
              <span>This run: {attuned.name}</span>
            </p>
          )}
          <p className="setup-record">{record}</p>
        </div>

        {challenge && (
          <section key={`kit-${challenge}`} className="omen-picker setup-kit" aria-label="Starting rules">
            <h3 className="omen-heading">Starting rules</h3>
            <dl className="omen-rules">
              <div className="omen-rule"><dt className="omen-name">Deck</dt><dd>{challenge === 'minimalist' || challenge === 'royal-court' ? 'Only the ranks listed above.' : DECK_BY_ID[CHALLENGE_BY_ID[challenge].deck].rule}</dd></div>
              {challenge === 'royal-court' && <div className="omen-rule"><dt className="omen-name">Iron</dt><dd>{DECK_BY_ID.iron.rule}</dd></div>}
              {kit.map(r => <div className="omen-rule" key={r.id}><dt className="omen-name">{r.name}</dt><dd><RichEffectText text={curioRule(r)} /></dd></div>)}
            </dl>
          </section>
        )}
        {showOmens && (
          <div className="omen-picker">
            <h3 className="omen-heading">
              {omen > 0 ? `Omen ${ROMAN[omen]}` : 'Omens'}
              <span className="omen-note">Each adds to the ones before it.</span>
              <button type="button" className="text-link omen-none" onClick={() => { sfx.uiClick(); setOmen(0); }} aria-pressed={omen === 0}>None</button>
            </h3>
            <div className="omen-row" role="group" aria-label="Omens">
              {OMENS.filter((o) => o.level <= profile.omen).map((o) => (
                <button
                  key={o.level}
                  type="button"
                  className="omen-choice"
                  aria-current={o.level === omen ? 'step' : undefined}
                  aria-pressed={o.level <= omen}
                  aria-label={`Omen ${ROMAN[o.level]}, ${o.name}. ${o.rule}`}
                  onClick={() => {
                    sfx.cardSelect(o.level !== omen);
                    setOmen(o.level);
                  }}
                >
                  <OmenArt omen={o} />
                  <span className="omen-choice-num" aria-hidden="true">{ROMAN[o.level]}</span>
                </button>
              ))}
            </div>
            <dl ref={rules} className="omen-rules" aria-live="polite">
              {OMENS.slice(0, omen).map((o) => (
                <div key={o.level} className="omen-rule">
                  <dt className="omen-name">{o.name}</dt>
                  <dd>{o.rule}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>

      <div className="setup-rack">
        <div className="setup-shelf" role="group" aria-labelledby="setup-decks">
          <h2 className="setup-shelf-name">
            <span id="setup-decks">Decks</span>
            {showChallenges && (
              <button type="button" className="text-link jump-rack" onClick={() => {
                const first = challenges.current?.querySelector('button');
                first?.focus({ preventScroll: true });
                first?.scrollIntoView({ block: 'nearest', inline: 'start' });
              }}>Challenges</button>
            )}
          </h2>
          <div className="deck-rack">
            {unlockedDecks.map((d, i) => {
              const best = profile.stats.deckBestOmen?.[d.id];
              const hasClear = (profile.stats.deckWins[d.id] ?? 0) > 0 || best !== undefined;
              const isNew = fresh.some((u) => u.kind === 'deck' && u.id === d.id);
              return (
                <button
                  key={d.id}
                  type="button"
                  className="deck-choice"
                  style={{ '--deal-delay': `${i * 45}ms` } as React.CSSProperties}
                  aria-pressed={!challenge && deck === d.id}
                  aria-label={isNew ? `${d.name}, new` : d.name}
                  onClick={(e) => {
                    sfx.cardSelect(true);
                    pickUp(e.currentTarget);
                    e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
                    setDeck(d.id);
                    setChallenge(null);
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
                      <span className={`deck-seal ${(best ?? 0) > 0 ? 'is-omen' : ''}`}>
                        {(best ?? 0) > 0 ? ROMAN[best!] : <Check size={10} strokeWidth={3} />}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        {showChallenges && (
          <div className="setup-shelf" role="group" aria-labelledby="setup-challenges">
            <h2 className="setup-shelf-name" id="setup-challenges">Challenges</h2>
            <div ref={challenges} className="deck-rack">
              {openChallenges(profile).map((c, i) => (
                <button
                  key={c.id}
                  type="button"
                  className="deck-choice"
                  style={{ '--deal-delay': `${(unlockedDecks.length + i) * 45}ms` } as React.CSSProperties}
                  aria-pressed={challenge === c.id}
                  aria-label={c.name}
                  onClick={(e) => {
                    sfx.cardSelect(true);
                    pickUp(e.currentTarget);
                    e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
                    setChallenge(c.id);
                    setConfirmReplace(false);
                  }}
                >
                  <span className="setup-emblem" aria-hidden="true">
                    <CurioArt relic={emblemOf(c.id)} />
                    <span className="setup-emblem-name">{c.name}</span>
                    {profile.stats.challengeClears?.includes(c.id) && (
                      <span className="deck-seal is-omen"><Check size={10} strokeWidth={3} /></span>
                    )}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Cancel takes the exact place of Begin, so pressing twice can't lose a run. The question stands over it. */}
      <footer className="setup-footer">
        {confirmReplace ? (
          <>
            <div className="setup-confirm">
              <p className="setup-replace" id="setup-replace" role="alert">Replace your saved run?</p>
              <button type="button" className="arcade-btn is-next" aria-describedby="setup-replace" onClick={handleBeginClick}>
                Replace
              </button>
            </div>
            <button
              key="cancel"
              type="button"
              className="arcade-btn shop-action-btn setup-go"
              aria-describedby="setup-replace"
              autoFocus
              onClick={() => {
                sfx.uiClick();
                setConfirmReplace(false);
              }}
            >
              Cancel
            </button>
          </>
        ) : (
          <button key="begin" type="button" className="arcade-btn is-next setup-go" onClick={handleBeginClick}>
            Begin
          </button>
        )}
      </footer>
    </section>
  );
}
