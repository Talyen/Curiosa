import { useEffect, useRef, useState } from 'react';
import { Check, Copy, RotateCcw, X } from 'lucide-react';
import { sfx } from '../audio';
import { ELEMENTS, RELIC_POOL } from '../game/data';
import { DECK_BY_ID, DECKS } from '../game/decks';
import { ENEMY_POOLS } from '../game/enemies';
import { POKER_HAND_DEFS } from '../game/pokerEngine';
import {
  CURIO_CONDITIONS,
  DECK_CONDITIONS,
  MECHANIC_CONDITIONS,
  omenCondition,
  REAGENT_CONDITIONS,
  Profile,
} from '../game/progress';
import { REAGENT_LIST } from '../game/reagents';
import { actName, OMENS, ROMAN, TIER_NAMES } from '../game/rules';
import { TRAIT_LIST } from '../game/traits';
import { PINS, TREATMENTS } from '../game/treatments';
import type { DeckId, EnemyTier } from '../game/types';
import { CurioArt } from './CurioArt';
import { ElementSvg } from './FantasyArt';
import { OmenArt } from './OmenArt';
import { ReagentArt } from './ReagentArt';
import { RichEffectText } from './RichEffectText';
import { Tooltip } from './Tooltip';
import { useModalDialog } from './useModalDialog';
import { handleTablistKeyDown } from './useTablist';
import './menu.css';

export type CabinetTab = 'ledger' | 'decks' | 'curios' | 'apothecary' | 'bestiary' | 'omens';
const CABINET_TAB_IDS: readonly CabinetTab[] = ['curios', 'decks', 'apothecary', 'bestiary', 'omens', 'ledger'];

interface CabinetDialogProps {
  open: boolean;
  onClose: () => void;
  profile: Profile;
  onReplayRun?: (deck: DeckId, omen: number, seed: string, dailyDate?: string) => void;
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

/** Progress between runs: tabbed compendium of stats, decks, Curios, reagents, Bestiary and Omens. */
export function CabinetDialog({ open, onClose, profile, onReplayRun }: CabinetDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<CabinetTab>('curios');
  const [curioFilter, setCurioFilter] = useState<'all' | 'unlocked' | 'locked'>('all');
  const [tierFilter, setTierFilter] = useState<'all' | EnemyTier>('all');
  const [copiedSeed, setCopiedSeed] = useState<string | null>(null);

  useEffect(() => {
    if (open && bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [open, tab]);

  const dialogProps = useModalDialog(dialogRef, open, () => {
    setCopiedSeed(null);
    onClose();
  });

  const handleCopySeed = (seed: string) => {
    navigator.clipboard?.writeText(seed).catch(() => {});
    setCopiedSeed(seed);
    window.setTimeout(() => setCopiedSeed((prev) => (prev === seed ? null : prev)), 1500);
  };

  const curioCondition = (id: string) => CURIO_CONDITIONS.find((c) => c.id === id)?.condition ?? '';
  const deckCondition = (id: string) => DECK_CONDITIONS.find((c) => c.id === id)?.condition ?? '';
  const lockedMechanics = MECHANIC_CONDITIONS.filter(
    (m) => !profile.mechanics.includes(m.id as Profile['mechanics'][number])
  );

  const foundCount =
    profile.decks.length +
    profile.curios.length +
    profile.reagents.length +
    profile.omen +
    (profile.enemies?.length ?? 0);
  const totalCount =
    DECKS.length + RELIC_POOL.length + REAGENT_LIST.length + OMENS.length + BESTIARY_LIST.length;
  const pct = Math.round((foundCount / totalCount) * 100);

  const filteredCurios = RELIC_POOL.filter((r) => {
    const openItem = profile.curios.includes(r.id);
    if (curioFilter === 'unlocked') return openItem;
    if (curioFilter === 'locked') return !openItem;
    return true;
  });

  const filteredBestiary = BESTIARY_LIST.filter((e) => tierFilter === 'all' || e.tier === tierFilter);

  const tabs: { id: CabinetTab; label: string; count?: string }[] = [
    { id: 'curios', label: 'Curios', count: `${profile.curios.length}/${RELIC_POOL.length}` },
    { id: 'decks', label: 'Decks', count: `${profile.decks.length}/${DECKS.length}` },
    { id: 'apothecary', label: 'Apothecary', count: `${profile.reagents.length}/${REAGENT_LIST.length}` },
    { id: 'bestiary', label: 'Bestiary', count: `${(profile.enemies ?? []).length}/${BESTIARY_LIST.length}` },
    { id: 'omens', label: 'Omens', count: `${profile.omen}/${OMENS.length}` },
    { id: 'ledger', label: 'Ledger' },
  ];

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog cabinet-dialog"
      aria-labelledby="cabinet-title"
      {...dialogProps}
    >
      <div className="guide-dialog-inner">
        <div className="guide-header">
          <div className="cabinet-header-group">
            <h1 id="cabinet-title" className="guide-title">Cabinet</h1>
            <span className="cabinet-completion-pill">{pct}% discovered</span>
          </div>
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
              onKeyDown={(e) => handleTablistKeyDown(e, CABINET_TAB_IDS, tab, setTab)}
            >
              <span>{t.label}</span>
              {t.count && <span className="dialog-tab-count">{t.count}</span>}
            </button>
          ))}
        </div>

        <div ref={bodyRef} className="guide-body" role="tabpanel" aria-labelledby={`cab-tab-${tab}`}>
          {tab === 'ledger' && (
            <section className="cabinet-shelf" aria-labelledby="shelf-ledger">
              <h2 className="sr-only" id="shelf-ledger">Ledger</h2>
              {profile.stats.runs === 0 && (profile.stats.history?.length ?? 0) === 0 ? (
                <p className="deck-empty-note">
                  Complete your first run to record wins, high hands, and replayable seeds here.
                </p>
              ) : (
                <>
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
                      {profile.stats.history!.slice(0, 12).map((entry, idx) => (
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
                              <>
                                <button
                                  type="button"
                                  className="cabinet-history-seed"
                                  onClick={() => handleCopySeed(entry.seed!)}
                                  aria-label={copiedSeed === entry.seed ? 'Seed copied' : `Copy seed ${entry.seed}`}
                                >
                                  <span>{entry.seed}</span>
                                  {copiedSeed === entry.seed ? <Check size={11} /> : <Copy size={11} />}
                                </button>
                                {onReplayRun && (
                                  <button
                                    type="button"
                                    className="cabinet-history-seed is-replay"
                                    onClick={() => {
                                      onClose();
                                      onReplayRun(entry.deck, entry.omen, entry.seed!, entry.dailyDate);
                                    }}
                                    aria-label={`Replay seed ${entry.seed}`}
                                    title="Replay this seed"
                                  >
                                    <RotateCcw size={11} />
                                  </button>
                                )}
                              </>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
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
                    <li key={d.id} className={`cabinet-item ${openItem ? '' : 'is-locked'}`}>
                      <span className={`deck-back is-${d.id} is-small`} aria-hidden="true" />
                      <span className="cabinet-deck-head">
                        <span className="cabinet-item-name">{d.name}</span>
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
              <div className="cabinet-filter-bar">
                <h2 className="sr-only" id="shelf-curios">Curios</h2>
                <div className="option-segmented" role="group" aria-label="Filter curios">
                  {(['all', 'unlocked', 'locked'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`opt-seg-btn ${curioFilter === f ? 'is-active' : ''}`}
                      aria-pressed={curioFilter === f}
                      onClick={() => setCurioFilter(f)}
                    >
                      {f === 'all' ? 'All' : f === 'unlocked' ? 'Found' : 'Locked'}
                    </button>
                  ))}
                </div>
              </div>
              <ul className="cabinet-grid is-curios">
                {filteredCurios.map((r) => {
                  const openItem = profile.curios.includes(r.id);
                  return (
                    <li key={r.id} className={`cabinet-item ${openItem ? '' : 'is-locked'}`}>
                      {openItem ? (
                        <Tooltip
                          triggerMode="inspect"
                          preferred="top"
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
                            <span className="cabinet-item-name">{r.name}</span>
                          </button>
                        </Tooltip>
                      ) : (
                        <>
                          <span className="cabinet-curio-art is-silhouette" aria-hidden="true"><CurioArt relic={r} /></span>
                          <span className="cabinet-item-note">{curioCondition(r.id)}</span>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {tab === 'apothecary' && (
            <>
              {!profile.mechanics.includes('apothecary') ? (
                <p className="deck-empty-note">
                  Defeat your first Elite enemy to open the Apothecary in shops and discover Reagents, card Treatments, and Pins.
                </p>
              ) : (
                <>
                  <section className="cabinet-shelf" aria-labelledby="shelf-reagents">
                    <h2 className="cabinet-shelf-title" id="shelf-reagents">
                      Reagents <span className="cabinet-count">{profile.reagents.length} of {REAGENT_LIST.length}</span>
                    </h2>
                    <ul className="cabinet-grid is-curios is-reagents">
                      {REAGENT_LIST.map((r) => (
                        <li key={r.id} className={`cabinet-item ${profile.reagents.includes(r.id) ? '' : 'is-locked'}`}>
                          {profile.reagents.includes(r.id) ? (
                            <Tooltip
                              triggerMode="inspect"
                              preferred="top"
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
                                <span className="cabinet-item-name">{r.name}</span>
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

                  <section className="cabinet-shelf" aria-labelledby="shelf-treatments">
                    <h2 className="cabinet-shelf-title" id="shelf-treatments">Treatments &amp; Pins</h2>
                    <dl className="cabinet-glossary">
                      {[...Object.values(TREATMENTS), ...Object.values(PINS)].map((item) => (
                        <div key={item.id} className="cabinet-glossary-row">
                          <dt className="cabinet-item-name">{item.name}</dt>
                          <dd className="cabinet-item-note"><RichEffectText text={item.rule} /></dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                </>
              )}
            </>
          )}

          {tab === 'bestiary' && (
            <>
              <section className="cabinet-shelf" aria-labelledby="shelf-bestiary">
                <div className="cabinet-filter-bar">
                  <h2 className="sr-only" id="shelf-bestiary">Bestiary</h2>
                  <div className="option-segmented" role="group" aria-label="Filter enemies by tier">
                    {(['all', 'normal', 'elite', 'boss'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        className={`opt-seg-btn ${tierFilter === t ? 'is-active' : ''}`}
                        aria-pressed={tierFilter === t}
                        onClick={() => setTierFilter(t)}
                      >
                        {t === 'all' ? 'All' : TIER_NAMES[t]}
                      </button>
                    ))}
                  </div>
                </div>
                <ul className="cabinet-grid is-curios is-bestiary">
                  {filteredBestiary.map((e) => {
                    const known = (profile.enemies ?? []).includes(e.id);
                    const weak = ELEMENTS[e.weakness];
                    const resist = ELEMENTS[e.resistance];
                    return (
                      <li key={e.id} className={`cabinet-item ${known ? '' : 'is-locked'}`}>
                        {known ? (
                          <Tooltip
                            triggerMode="inspect"
                            preferred="top"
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
                        ) : (
                          <>
                            <span className="cabinet-curio-art is-silhouette" aria-hidden="true">
                              <img className="card-illustration" src={e.art} alt="" draggable={false} loading="lazy" />
                            </span>
                            <span className="cabinet-item-note">{TIER_NAMES[e.tier]}</span>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>

              {profile.mechanics.includes('traits') && (
                <section className="cabinet-shelf" aria-labelledby="shelf-traits">
                  <h2 className="cabinet-shelf-title" id="shelf-traits">Enemy Traits</h2>
                  <dl className="cabinet-glossary">
                    {TRAIT_LIST.map((t) => (
                      <div key={t.id} className="cabinet-glossary-row">
                        <dt className="cabinet-item-name">
                          {t.name}{' '}
                          <span className="cabinet-tier-pill">
                            {t.tiers.length === 1 ? 'Bosses' : 'Elites and bosses'}
                          </span>
                        </dt>
                        <dd className="cabinet-item-note">{GENERIC_TRAIT_RULES[t.id]}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}
            </>
          )}

          {tab === 'omens' && (
            <>
              <section className="cabinet-shelf" aria-labelledby="shelf-omens">
                <h2 className="sr-only" id="shelf-omens">Omens</h2>
                <ul className="cabinet-list">
                  {OMENS.map((o) => {
                    const openItem = o.level <= profile.omen;
                    return (
                      <li key={o.level} className={`cabinet-omen ${openItem ? '' : 'is-locked'}`}>
                        {openItem && <OmenArt omen={o} />}
                        <span>
                          <span className="cabinet-omen-numeral">{ROMAN[o.level]}</span>{' '}
                          <span className="cabinet-item-name">{openItem ? o.name : 'Unknown Omen'}</span>{' '}
                          <span className="cabinet-item-note">{openItem ? o.rule : omenCondition(o.level)}</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>

              {lockedMechanics.length > 0 && (
                <section className="cabinet-shelf" aria-labelledby="shelf-systems">
                  <h2 className="cabinet-shelf-title" id="shelf-systems">Still to come</h2>
                  <ul className="cabinet-list">
                    {lockedMechanics.map((m) => (
                      <li key={m.id} className="cabinet-omen is-locked">
                        <span>
                          <span className="cabinet-item-name">{m.name}</span>{' '}
                          <span className="cabinet-item-note">{m.condition}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
