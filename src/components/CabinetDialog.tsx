import { useEffect, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { sfx } from '../audio';
import { ELEMENTS, RELIC_POOL } from '../game/data';
import { DECK_BY_ID, DECKS } from '../game/decks';
import { ENEMY_POOLS } from '../game/enemies';
import { POKER_HAND_DEFS } from '../game/pokerEngine';
import {
  CURIO_CONDITIONS,
  DECK_CONDITIONS,
  hasFinishedRun,
  omenCondition,
  REAGENT_CONDITIONS,
  Profile,
  type RunRecord,
  type Unlock,
} from '../game/progress';
import { REAGENT_LIST } from '../game/reagents';
import { actName, OMENS, ROMAN, TIER_NAMES } from '../game/rules';
import { TRAIT_LIST } from '../game/traits';
import { PINS, TREATMENTS } from '../game/treatments';
import type { DeckId } from '../game/types';
import { CurioArt } from './CurioArt';
import { ElementSvg } from './FantasyArt';
import { MenuConfirm } from './MenuList';
import { OmenArt } from './OmenArt';
import { ReagentArt } from './ReagentArt';
import { RichEffectText } from './RichEffectText';
import { Tooltip } from './Tooltip';
import { useModalDialog } from './useModalDialog';
import { handleTablistKeyDown } from './useTablist';
import './menu.css';

type CabinetTab = 'ledger' | 'decks' | 'curios' | 'apothecary' | 'bestiary' | 'omens';

interface CabinetDialogProps {
  open: boolean;
  onClose: () => void;
  profile: Profile;
  /** Unlocked since the player last looked. */
  fresh: Unlock[];
  /** Chooses a Curio to try for, or puts it back. */
  onToggleGoal: (id: string) => void;
  /** A run is in progress, which a replay would replace. */
  hasSavedRun: boolean;
  onReplayRun: (deck: DeckId, omen: number, seed: string, dailyDate?: string, traits?: boolean) => void;
}

const BESTIARY_LIST = [
  ...ENEMY_POOLS.normal.map((e) => ({ ...e, tier: 'normal' as const })),
  ...ENEMY_POOLS.elite.map((e) => ({ ...e, tier: 'elite' as const })),
  ...ENEMY_POOLS.boss.map((e) => ({ ...e, tier: 'boss' as const })),
];

const GENERIC_TRAIT_RULES: Record<string, string> = {
  warded: 'Cards of its resistance add no power.',
  mending: 'Heals 10% of its health when a card of its resistance scores.',
  crowding: 'Hand size −1.',
  relentless: 'One fewer discard.',
  elusive: 'Half your unchanged cards of its weakness stay out of the deck this fight.',
  'thick-hide': 'Cards in a High Card or Pair add no power.',
  armored: 'No single hit removes more than 40% of its health.',
  fleeting: 'One fewer play.',
  dull: 'Face cards (J, Q, K, A) add no power.',
  austere: 'Every hand starts with −1 Mult (min 1).',
};

/** The shelf each kind of unlock is put on. */
const FRESH_TAB: Partial<Record<Unlock['kind'], CabinetTab>> = {
  curio: 'curios', deck: 'decks', reagent: 'apothecary', omen: 'omens',
};

const FreshMark = () => <span className="menu-item-fresh cabinet-fresh" role="img" aria-label="New" />;

/** Progress between runs: tabbed compendium of stats, decks, Curios, reagents, Bestiary and Omens. */
export function CabinetDialog({ open, onClose, profile, fresh, onToggleGoal, hasSavedRun, onReplayRun }: CabinetDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [chosenTab, setTab] = useState<CabinetTab>('curios');

  /** The past run whose replay would replace the one in progress, until the player says so. */
  const [replacing, setReplacing] = useState<number | null>(null);

  const dialogProps = useModalDialog(dialogRef, open, onClose, () => setReplacing(null));
  const replay = (entry: RunRecord) => {
    onClose();
    onReplayRun(entry.deck, entry.omen, entry.seed!, entry.dailyDate, entry.traits);
  };

  const curioCondition = (id: string) => CURIO_CONDITIONS.find((c) => c.id === id)?.condition ?? '';
  const deckCondition = (id: string) => DECK_CONDITIONS.find((c) => c.id === id)?.condition ?? '';
  const isFresh = (kind: Unlock['kind'], id: string) => fresh.some((u) => u.kind === kind && u.id === id);
  const foundCurios = RELIC_POOL.filter((r) => profile.curios.includes(r.id))
    .sort((a, b) => Number(isFresh('curio', b.id)) - Number(isFresh('curio', a.id)));
  const freshTabs = new Set(fresh.map((u) => FRESH_TAB[u.kind]));
  const lockedCurios = RELIC_POOL.filter((r) => !profile.curios.includes(r.id));
  // A goal means little before the player has seen a run through.
  const canChoose = hasFinishedRun(profile);
  const met = BESTIARY_LIST.filter((e) => profile.enemies?.includes(e.id));

  // A shelf appears once there is something of its kind to put on it.
  const tabs = ([
    ['curios', 'Curios', true],
    ['decks', 'Decks', true],
    ['apothecary', 'Apothecary', profile.mechanics.includes('apothecary')],
    ['bestiary', 'Bestiary', met.length > 0],
    ['omens', 'Omens', profile.omen > 0],
    ['ledger', 'Ledger', hasFinishedRun(profile)],
  ] as [CabinetTab, string, boolean][]).filter(([, , shown]) => shown).map(([id, label]) => ({ id, label }));
  const tabIds = tabs.map((t) => t.id);
  // Resetting progress can empty the shelf that was last open.
  const tab = tabIds.includes(chosenTab) ? chosenTab : 'curios';

  useEffect(() => {
    if (open && bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [open, tab]);

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog cabinet-dialog"
      aria-labelledby="cabinet-title"
      {...dialogProps}
    >
      <div className="guide-dialog-inner">
        <div className="guide-header">
          <h1 id="cabinet-title" className="guide-title">Cabinet</h1>
          <form method="dialog">
            <button type="submit" className="icon-close-btn" aria-label="Close cabinet" autoFocus>
              <X size={18} />
            </button>
          </form>
        </div>

        <div className="dialog-tabs cabinet-tabs" role="tablist" aria-label="Cabinet sections">
          {tabs.map((t) => (
            <button
              key={t.id}
              id={`cab-tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              tabIndex={tab === t.id ? 0 : -1}
              className={`dialog-tab ${tab === t.id ? 'is-active' : ''}`}
              onClick={() => {
                if (tab !== t.id) sfx.uiTab();
                setTab(t.id);
              }}
              onKeyDown={(e) => handleTablistKeyDown(e, tabIds, tab, setTab)}
            >
              {t.label}{freshTabs.has(t.id) && <FreshMark />}
            </button>
          ))}
        </div>

        <div ref={bodyRef} className="guide-body" role="tabpanel" aria-labelledby={`cab-tab-${tab}`}>
          {tab === 'ledger' && (
            <section className="cabinet-shelf" aria-labelledby="shelf-ledger">
              <h2 className="sr-only" id="shelf-ledger">Ledger</h2>
              <dl className="cabinet-ledger-stats">
                <div className="cabinet-stat">
                  <dt className="cabinet-stat-label">Runs</dt>
                  <dd className="cabinet-stat-value">{profile.stats.runs}</dd>
                </div>
                <div className="cabinet-stat">
                  <dt className="cabinet-stat-label">Wins</dt>
                  <dd className="cabinet-stat-value">{profile.stats.wins}</dd>
                </div>
                {profile.stats.bestHand && (
                  <div className="cabinet-stat">
                    <dt className="cabinet-stat-label">Best Hand</dt>
                    <dd className="cabinet-stat-value">
                      {profile.stats.bestHand.damage}
                      <span className="cabinet-stat-sub">
                        {POKER_HAND_DEFS[profile.stats.bestHand.kind].name}
                      </span>
                    </dd>
                  </div>
                )}
                {(profile.stats.bestStreak ?? 0) > 0 && (
                  <div className="cabinet-stat">
                    <dt className="cabinet-stat-label">Best Streak</dt>
                    <dd className="cabinet-stat-value">{profile.stats.bestStreak}</dd>
                  </div>
                )}
                {(profile.stats.bestAct ?? 0) > 3 && (
                  <div className="cabinet-stat">
                    <dt className="cabinet-stat-label">Deepest Act</dt>
                    <dd className="cabinet-stat-value">{actName((profile.stats.bestAct ?? 1) - 1)}</dd>
                  </div>
                )}
              </dl>
              {(profile.stats.history?.length ?? 0) > 0 && (
                <ul className="cabinet-history">
                  {profile.stats.history!.slice(0, 12).map((entry, idx) => replacing === idx ? (
                    <li key={`${entry.seed ?? idx}-${idx}`} className="cabinet-history-row">
                      <MenuConfirm
                        question="Replace your saved run?"
                        confirm="Replay"
                        onConfirm={() => replay(entry)}
                        onCancel={() => setReplacing(null)}
                      />
                    </li>
                  ) : (
                    <li key={`${entry.seed ?? idx}-${idx}`} className="cabinet-history-row">
                      <span className={`cabinet-history-result ${entry.won ? 'is-win' : 'is-loss'}`}>
                        {entry.won ? (entry.act > 3 ? actName(entry.act - 1) : 'Won') : actName(Math.max(0, entry.act - 1))}
                      </span>
                      <span className="cabinet-item-name">{DECK_BY_ID[entry.deck].name.replace(' Deck', '')}</span>
                      {entry.omen > 0 && <span className="cabinet-omen-numeral">Omen {ROMAN[entry.omen]}</span>}
                      {entry.dailyDate && <span className="cabinet-history-daily">Daily</span>}
                      <span className="cabinet-history-meta">
                        {entry.bestDamage > 0 ? `Best ${entry.bestDamage}` : ''}
                        {entry.seed && (
                          <button
                            type="button"
                            className="cabinet-history-replay"
                            onClick={() => {
                              sfx.uiClick();
                              if (hasSavedRun) setReplacing(idx);
                              else replay(entry);
                            }}
                            aria-label={`Replay this ${DECK_BY_ID[entry.deck].name} run`}
                            title="Replay this run"
                          >
                            <RotateCcw size={13} />
                          </button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {tab === 'decks' && (
            <section className="cabinet-shelf" aria-labelledby="shelf-decks">
              <h2 className="sr-only" id="shelf-decks">Decks</h2>
              <ul className="cabinet-grid is-decks">
                {DECKS.map((d) => {
                  const openItem = profile.decks.includes(d.id);
                  const wins = profile.stats.deckWins[d.id] ?? 0;
                  const bestOmen = profile.stats.deckBestOmen?.[d.id];
                  const hasClear = wins > 0 || bestOmen !== undefined;
                  return (
                    <li key={d.id} className={`cabinet-item ${openItem ? '' : 'is-locked'} ${isFresh('deck', d.id) ? 'is-fresh' : ''}`}>
                      <span className={`deck-back is-${d.id} is-small`} aria-hidden="true" />
                      <span className="cabinet-deck-head">
                        <span className="cabinet-item-name">{d.name}{isFresh('deck', d.id) && <FreshMark />}</span>
                        {openItem && hasClear && (
                          <span
                            className={`cabinet-deck-stamp ${(bestOmen ?? 0) > 0 ? 'is-omen' : ''}`}
                            title={wins > 0 ? `${wins} win${wins === 1 ? '' : 's'}` : undefined}
                          >
                            {(bestOmen ?? 0) > 0 ? `Omen ${ROMAN[bestOmen!]}` : 'Cleared'}
                          </span>
                        )}
                      </span>
                      <span className="cabinet-item-note">{openItem ? d.rule : deckCondition(d.id)}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {tab === 'curios' && (
            <section className="cabinet-shelf" aria-labelledby="shelf-curios">
              <h2 className="sr-only" id="shelf-curios">Curios</h2>
              <ul className="cabinet-grid is-curios">
                {foundCurios.map((r) => (
                  <li key={r.id} className={`cabinet-item ${isFresh('curio', r.id) ? 'is-fresh' : ''}`}>
                    <Tooltip
                      triggerMode="inspect"
                      preferred="bottom"
                      content={
                        <>
                          <div className="curiosa-tooltip-head">
                            <strong className="curiosa-tooltip-title">{r.name}</strong>
                            <span className={`rarity-pill rarity-${r.rarity}`}>{r.rarity}</span>
                          </div>
                          <p><RichEffectText text={r.description} /></p>
                        </>
                      }
                    >
                      <button type="button" className="cabinet-curio">
                        <span className="cabinet-curio-art"><CurioArt relic={r} /></span>
                        <span className="cabinet-item-name">{r.name}{isFresh('curio', r.id) && <FreshMark />}</span>
                      </button>
                    </Tooltip>
                  </li>
                ))}
              </ul>
              {lockedCurios.length > 0 && (
                <>
                  <h3 className="cabinet-shelf-title">
                    Still to find
                    {canChoose && <span className="cabinet-item-note">Pick one to try for</span>}
                  </h3>
                  <ul className="cabinet-grid is-curios">
                    {lockedCurios.map((r) => {
                      const sought = profile.goal === r.id;
                      const face = (
                        <>
                          <span className="cabinet-curio-art is-silhouette" aria-hidden="true">
                            <CurioArt relic={r} />
                            {sought && <span className="cabinet-goal-mark">Your goal</span>}
                          </span>
                          <span className="cabinet-item-note">{curioCondition(r.id)}</span>
                        </>
                      );
                      return (
                        <li key={r.id} className="cabinet-item is-locked">
                          {canChoose ? (
                            <button
                              type="button"
                              className="cabinet-curio"
                              aria-pressed={sought}
                              onClick={() => {
                                sfx.goods(!sought);
                                onToggleGoal(r.id);
                              }}
                            >
                              {face}
                            </button>
                          ) : face}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </section>
          )}

          {tab === 'apothecary' && (
            <>
              <section className="cabinet-shelf" aria-labelledby="shelf-reagents">
                <h2 className="sr-only" id="shelf-reagents">Reagents</h2>
                <ul className="cabinet-grid is-curios is-reagents">
                  {REAGENT_LIST.map((r) => (
                    <li key={r.id} className={`cabinet-item ${profile.reagents.includes(r.id) ? '' : 'is-locked'} ${isFresh('reagent', r.id) ? 'is-fresh' : ''}`}>
                      {profile.reagents.includes(r.id) ? (
                        <Tooltip
                          triggerMode="inspect"
                          preferred="bottom"
                          content={
                            <>
                              <div className="curiosa-tooltip-head">
                                <strong className="curiosa-tooltip-title">{r.name}</strong>
                              </div>
                              <p><RichEffectText text={r.rule} /></p>
                            </>
                          }
                        >
                          <button type="button" className="cabinet-curio">
                            <span className="cabinet-curio-art"><ReagentArt id={r.id} /></span>
                            <span className="cabinet-item-name">{r.name}{isFresh('reagent', r.id) && <FreshMark />}</span>
                          </button>
                        </Tooltip>
                      ) : (
                        <>
                          <span className="cabinet-curio-art is-silhouette" aria-hidden="true"><ReagentArt id={r.id} /></span>
                          <span className="cabinet-item-note">{REAGENT_CONDITIONS.find((c) => c.id === r.id)?.condition}</span>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </section>

              <details className="cabinet-shelf cabinet-reference">
                <summary className="cabinet-shelf-title" onClick={() => sfx.uiTab()}>Treatments and Pins</summary>
                <dl className="cabinet-glossary">
                  {[...Object.values(TREATMENTS), ...Object.values(PINS)].map((item) => (
                    <div key={item.id} className="cabinet-glossary-row">
                      <dt className="cabinet-item-name">{item.name}</dt>
                      <dd className="cabinet-item-note"><RichEffectText text={item.rule} /></dd>
                    </div>
                  ))}
                </dl>
              </details>
            </>
          )}

          {tab === 'bestiary' && (
            <>
              <section className="cabinet-shelf" aria-labelledby="shelf-bestiary">
                <h2 className="sr-only" id="shelf-bestiary">Bestiary</h2>
                <ul className="cabinet-grid is-curios is-bestiary">
                  {met.map((e) => {
                    const weak = ELEMENTS[e.weakness];
                    const resist = ELEMENTS[e.resistance];
                    return (
                      <li key={e.id} className="cabinet-item">
                        <Tooltip
                          triggerMode="inspect"
                          preferred="bottom"
                          content={
                            <>
                              <div className="curiosa-tooltip-head">
                                <strong className="curiosa-tooltip-title">{e.name}</strong>
                                <span className="cabinet-tier-pill">{TIER_NAMES[e.tier]}</span>
                              </div>
                              <p className="cabinet-bestiary-affinities">
                                <span className="cabinet-affinity" style={{ color: weak.ink }}>
                                  <ElementSvg element={e.weakness} size={13} /> Weak to {weak.name}
                                </span>
                                <span className="cabinet-affinity" style={{ color: resist.ink }}>
                                  <ElementSvg element={e.resistance} size={13} /> Resists {resist.name}
                                </span>
                              </p>
                            </>
                          }
                        >
                          <button type="button" className="cabinet-curio">
                            <span className="cabinet-curio-art">
                              <img className="card-illustration" src={e.art} alt="" draggable={false} loading="lazy" />
                            </span>
                            <span className="cabinet-item-name">{e.name}</span>
                          </button>
                        </Tooltip>
                      </li>
                    );
                  })}
                </ul>
              </section>

              {profile.mechanics.includes('traits') && (
                <details className="cabinet-shelf cabinet-reference">
                  <summary className="cabinet-shelf-title" onClick={() => sfx.uiTab()}>Enemy Traits</summary>
                  <dl className="cabinet-glossary">
                    {TRAIT_LIST.map((t) => (
                      <div key={t.id} className="cabinet-glossary-row">
                        <dt className="cabinet-item-name">
                          {t.name}{' '}
                          {t.tiers.length === 1 && <span className="cabinet-tier-pill">Bosses</span>}
                        </dt>
                        <dd className="cabinet-item-note">{GENERIC_TRAIT_RULES[t.id]}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              )}
            </>
          )}

          {tab === 'omens' && (
            <section className="cabinet-shelf" aria-labelledby="shelf-omens">
              <h2 className="sr-only" id="shelf-omens">Omens</h2>
              <ul className="cabinet-list">
                {OMENS.filter((o) => o.level <= profile.omen + 1).map((o) => {
                  const openItem = o.level <= profile.omen;
                  return (
                    <li key={o.level} className={`cabinet-omen ${openItem ? '' : 'is-locked'}`}>
                      {openItem && <OmenArt omen={o} />}
                      <span>
                        <span className="cabinet-omen-numeral">{ROMAN[o.level]}</span>{' '}
                        <span className="cabinet-item-name">{openItem ? o.name : 'Next Omen'}</span>{' '}
                        <span className="cabinet-item-note">{openItem ? o.rule : omenCondition(o.level)}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </div>
    </dialog>
  );
}
