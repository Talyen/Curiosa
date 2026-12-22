import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Copy, RotateCcw, Settings } from 'lucide-react';
import { setAmbienceEnabled, setSoundVolume, sfx, type SoundVolume } from './audio';
import victoryArt from './assets/endings/victory.webp';
import defeatArt from './assets/endings/defeat.webp';
import { CabinetDialog } from './components/CabinetDialog';
import { DeckDialog } from './components/DeckDialog';
import { EnemyInspectDialog } from './components/EnemyInspectDialog';
import { EnemyStage } from './components/EnemyStage';
import { GuideDialog } from './components/GuideDialog';
import { AnimSpeed, OptionsDialog } from './components/OptionsDialog';
import { type CardFx, FX_MS } from './components/PlayingCard';
import { CardOriginRect, CastingState, LiveScoreDisplay, PokerTable, RelicFlare } from './components/PokerTable';
import { RelicsDialog } from './components/RelicsDialog';
import { Tooltip } from './components/Tooltip';
import { RunSetup } from './components/RunSetup';
import { ShopPanel } from './components/ShopPanel';
import { DECK_BY_ID } from './game/decks';
import { applyEvent, type Profile } from './game/progress';
import { canApply, REAGENTS } from './game/reagents';
import { actName, ROMAN } from './game/rules';
import {
  applyFromSatchel, type Bounty, buyCurio, buyReagent, buySpecimen, continueEndless, discardCards, enemyOf, fightRulesOf, formatRunSummary, type Move, openShop,
  playCards, rerollShop, rulesOf, type RunState, scoreCards, sellCurio, sortHand, startFight, startRun, studyTome,
} from './game/run';
import type { ArcanaCard, DeckId, ElementType } from './game/types';
import { preloadImage, warmGameAssets } from './preload';
import { clearRun, loadProfile, loadRun, saveProfile, saveRun } from './storage';

function readPreferences(): { fast: boolean; shake: boolean; volume: SoundVolume; ambience: boolean } {
  try {
    const saved = JSON.parse(localStorage.getItem('curiosa.preferences') ?? '{}');
    const validVols: SoundVolume[] = ['off', 'low', 'med', 'high'];
    const volume: SoundVolume = validVols.includes(saved?.volume)
      ? saved.volume
      : saved?.sound === false
        ? 'off'
        : 'med';
    return {
      fast: saved?.speed === 'fast',
      shake: saved?.shake !== false,
      volume,
      ambience: saved?.ambience !== false,
    };
  } catch {
    return { fast: false, shake: true, volume: 'med', ambience: true };
  }
}

/**
 * Presents a run. The rules live in game/run.ts: each move returns its settled result, which is
 * saved at once, and this component animates from the run on screen to that result.
 */
export function App() {
  const [preferences] = useState(readPreferences);
  const [guideOpen, setGuideOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [deckOpen, setDeckOpen] = useState(false);
  const [relicsOpen, setRelicsOpen] = useState(false);
  const [enemyInspectOpen, setEnemyInspectOpen] = useState(false);
  const [cabinetOpen, setCabinetOpen] = useState(false);
  const [copiedEndSeed, setCopiedEndSeed] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const returnToOptionsRef = useRef(false);
  const [animSpeed, setAnimSpeed] = useState<AnimSpeed>(preferences.fast ? 'fast' : 'normal');
  const [screenShake, setScreenShake] = useState(preferences.shake);
  const [volume, setVolume] = useState<SoundVolume>(preferences.volume);
  const [ambience, setAmbience] = useState(preferences.ambience);
  useEffect(() => {
    setSoundVolume(volume);
    setAmbienceEnabled(ambience);
    try {
      localStorage.setItem(
        'curiosa.preferences',
        JSON.stringify({ speed: animSpeed, shake: screenShake, volume, ambience })
      );
    } catch {
      // Private browsing may disable storage. Keep preferences for this session.
    }
  }, [animSpeed, screenShake, volume, ambience]);

  // Progress between runs, and the run on screen. No run means the deck table.
  const [profile, setProfile] = useState(loadProfile);
  const profileRef = useRef(profile);
  const [run, setRun] = useState<RunState | null>(() => loadRun());
  const [lastChoice, setLastChoice] = useState<{ deck: DeckId; omen: number }>({
    deck: run?.deck ?? 'vellum', omen: run?.omen ?? 0,
  });

  // Choices that haven't changed the run yet.
  const [sortMode, setSortMode] = useState<'rank' | 'element'>('rank');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [applying, setApplying] = useState<number | null>(null);

  // What the table is in the middle of showing.
  const [casting, setCasting] = useState<CastingState | null>(null);
  const [animScore, setAnimScore] = useState<LiveScoreDisplay | null>(null);
  const [relicFlare, setRelicFlare] = useState<RelicFlare | null>(null);
  const [discardingIds, setDiscardingIds] = useState<string[]>([]);
  /** Cards a reagent is acting on, and the hand as it lies until that finishes. */
  const [reagentAct, setReagentAct] = useState<{ hand: ArcanaCard[]; fx: Record<string, CardFx> } | null>(null);
  /** Enemy health while a hit lands, before the run catches up. */
  const [shownHp, setShownHp] = useState<number | null>(null);
  const [impactDamage, setImpactDamage] = useState<number | null>(null);
  const [impactArmored, setImpactArmored] = useState(false);
  const [damageFlashKey, setDamageFlashKey] = useState(0);
  const [vanquished, setVanquished] = useState(false);
  const [heal, setHeal] = useState<{ amount: number; key: number } | null>(null);
  const [introKey, setIntroKey] = useState(0);
  const [bounty, setBounty] = useState<Bounty | null>(null);

  const speedScale = animSpeed === 'fast' ? 0.5 : 1.0;
  const timersRef = useRef<number[]>([]);
  /** Runs after `ms` at normal speed, unless the table is cleared first. */
  const after = (ms: number, act: () => void) => {
    timersRef.current.push(window.setTimeout(act, Math.round(ms * speedScale)));
  };
  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };
  useEffect(() => clearTimers, []);

  const settleTable = () => {
    clearTimers();
    setSelectedIds([]);
    setApplying(null);
    setCasting(null);
    setAnimScore(null);
    setRelicFlare(null);
    setDiscardingIds([]);
    setReagentAct(null);
    setShownHp(null);
    setImpactDamage(null);
    setImpactArmored(false);
    setVanquished(false);
    setHeal(null);
  };

  const isBusy = Boolean(casting || reagentAct || discardingIds.length);

  /** Records a move's progress and saves the run it led to. Refreshing can't take it back. */
  const commit = ({ run: next, events }: Move): RunState => {
    const unlocks = events.flatMap((event) => {
      const result = applyEvent(profileRef.current, event);
      profileRef.current = result.profile;
      return result.unlocked;
    });
    if (events.length) {
      setProfile(profileRef.current);
      saveProfile(profileRef.current);
    }
    const settled = unlocks.length ? { ...next, unlocks: [...next.unlocks, ...unlocks] } : next;
    saveRun(settled);
    return settled;
  };

  // A save from before plays settled in one step can stop between the win and its shop.
  useEffect(() => {
    if (run?.phase === 'playing' && run.enemyHp <= 0) {
      const shop = openShop(run, profileRef.current);
      setBounty(shop.bounty);
      setRun(commit(shop));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleBegin = (deck: DeckId, omen: number, attunement?: ElementType, seed?: string, dailyDate?: string) => {
    const { stats, curios, mechanics } = profileRef.current;
    profileRef.current = { ...profileRef.current, stats: { ...stats, runs: stats.runs + 1 } };
    setProfile(profileRef.current);
    saveProfile(profileRef.current);
    settleTable();
    setLastChoice({ deck, omen });
    setBounty(null);
    setCopiedEndSeed(false);
    setCopiedSummary(false);
    setIntroKey((k) => k + 1);
    sfx.cardDeal();
    setRun(commit({
      run: startRun({
        deck,
        omen,
        attunement,
        seed,
        dailyDate,
        curios,
        traits: dailyDate ? true : mechanics.includes('traits'),
      }),
      events: [],
    }));
  };

  const handleReplaySeed = () => {
    if (!run) return;
    handleBegin(run.deck, run.omen, undefined, run.seed, run.dailyDate);
  };

  const handleCopyEndSeed = () => {
    if (!run?.seed) return;
    navigator.clipboard?.writeText(run.seed).catch(() => {});
    setCopiedEndSeed(true);
    window.setTimeout(() => setCopiedEndSeed(false), 1600);
  };

  const handleCopySummary = () => {
    if (!run) return;
    navigator.clipboard?.writeText(formatRunSummary(run)).catch(() => {});
    setCopiedSummary(true);
    window.setTimeout(() => setCopiedSummary(false), 1800);
  };

  const handleImportProfile = (next: Profile) => {
    profileRef.current = next;
    setProfile(next);
    saveProfile(next);
  };

  const handleContinueEndless = () => {
    if (!run || run.phase !== 'victory') return;
    const next = continueEndless(run, profileRef.current);
    if (!next) return;
    settleTable();
    setBounty(next.bounty);
    sfx.coin();
    setRun(commit(next));
  };

  const returnToMenu = () => {
    settleTable();
    clearRun();
    setRun(null);
  };

  const hand = useMemo(
    () => reagentAct?.hand ?? (run ? sortHand(run.hand, sortMode) : []),
    [reagentAct, run, sortMode]
  );
  const selectedCards = useMemo(() => hand.filter((c) => selectedIds.includes(c.id)), [hand, selectedIds]);
  const preview = useMemo(
    () => (run?.phase === 'playing' ? scoreCards(run, selectedCards) : null),
    [run, selectedCards]
  );

  useEffect(() => {
    warmGameAssets();
  }, []);

  useEffect(() => {
    const next = run?.phase === 'shop' && run.encounters[run.encounterIndex + 1];
    if (next) preloadImage(next.art);
  }, [run]);

  const handleToggleCard = (id: string) => {
    if (!run || isBusy) return;
    const limit = applying === null ? 5 : REAGENTS[run.satchel[applying]].targets;
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        sfx.cardSelect(false);
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= limit) return prev;
      sfx.cardSelect(true);
      return [...prev, id];
    });
  };

  const handlePlayHand = (origins: Record<string, CardOriginRect>) => {
    if (!run || isBusy || applying !== null) return;
    // Play from the hand as it is sorted on screen, so the cards land and score in that order.
    const play = playCards({ ...run, hand }, selectedIds);
    if (!play) return;
    const { cards, score, dealt, healed, isLethal } = play;
    let settled = commit(play);
    let payout: Bounty | null = null;
    if (isLethal && settled.phase === 'playing') {
      const shop = openShop(settled, profileRef.current);
      payout = shop.bounty;
      settled = commit(shop);
    }

    // Played cards stay in the hand row so Bookend Stacks can center them while unplayed cards flip & flank.
    setSelectedIds([]);
    sfx.cardBookendFold(Math.max(0, hand.length - cards.length), speedScale);
    setCasting({
      playedCards: cards, origins, scoringIds: score.scoringIds,
      held: hand.filter((c) => score.heldSteps.some((s) => s.id === c.id)),
      active: null, broken: {}, phase: 'enter', burstDamage: null,
    });

    let power = score.basePower;
    let mult = score.baseMult;
    let pulseKey = 0;
    const showScore = (shown: { power: number; mult: number }, totalDamage: number | null = null) =>
      setAnimScore({
        handName: score.patternName,
        handLevel: score.patternLevel,
        ...shown,
        elementalMult: score.elementalMult,
        totalDamage,
        isAnimating: true,
        pulseKey: ++pulseKey,
      });
    const changeCasting = (change: (prev: CastingState) => Partial<CastingState>) =>
      setCasting((prev) => (prev ? { ...prev, ...change(prev) } : null));
    showScore({ power, mult });
    let delay = 380 + (cards.length - 1) * 45;

    // Each scoring card pops in turn, then the Talismans still in hand. A card with an Echo Pin
    // settles before it pops again.
    let previous: string | null = null;
    let stepIndex = 0;
    const cardById = new Map([...cards, ...hand].map((c) => [c.id, c]));
    for (const step of [...score.cardSteps, ...score.heldSteps]) {
      if (step.id === previous) {
        after(delay, () => changeCasting(() => ({ active: null })));
        delay += 110;
      }
      previous = step.id;
      power += step.power;
      mult = Math.round((mult + step.addMult) * step.xMult * 100) / 100;
      const shown = { power, mult };
      const idx = stepIndex++;
      const card = cardById.get(step.id);
      after(delay, () => {
        sfx.cardScore(idx, {
          crystal: step.crystal,
          gilded: step.gold > 0,
          fossil: card?.treatment === 'fossil',
          etched: card?.treatment === 'etched',
          runed: card?.treatment === 'runed',
          chimera: card?.treatment === 'chimera',
          talisman: step.held,
          muted: !step.held && step.power === 0 && step.addMult === 0 && step.xMult === 1,
          brass: card?.pin === 'brass',
        });
        changeCasting((prev) => ({
          phase: 'scoring',
          active: step,
          broken: step.crystal ? { ...prev.broken, [step.id]: step.crystal } : prev.broken,
        }));
        showScore(shown);
      });
      delay += 310;
    }

    // Each Curio that triggered flares in turn.
    let flareIndex = 0;
    for (const trigger of score.relicTriggers) {
      power += trigger.addPower ?? 0;
      mult = Math.round((mult + (trigger.addMult ?? 0)) * (trigger.xMult ?? 1) * 100) / 100;
      const relic = run.relics.find((r) => r.id === trigger.relicId);
      if (!relic) continue;
      const shown = { power, mult };
      const idx = flareIndex++;
      after(delay, () => {
        sfx.curioFlare(idx);
        changeCasting(() => ({ active: null }));
        setRelicFlare({ relic, badge: trigger.badge, kind: trigger.kind, key: pulseKey });
        showScore(shown);
      });
      delay += 370;
    }

    // The enemy's weakness or resistance.
    if (score.elementalMult !== 1) {
      after(delay, () => {
        setRelicFlare(null);
        changeCasting(() => ({ phase: 'elemental', active: null }));
      });
      delay += 320;
    }

    // The cards strike, then leave, then the run catches up.
    after(delay, () => {
      sfx.enemyHit({
        armored: dealt < score.finalDamage,
        weakness: score.elementalMult > 1,
        resisted: score.elementalMult < 1,
      });
      setRelicFlare(null);
      changeCasting(() => ({ phase: 'strike', active: null, burstDamage: score.finalDamage }));
      showScore({ power: score.totalPower, mult: score.totalMult }, score.finalDamage);
      setShownHp(Math.max(0, run.enemyHp - dealt));
      setImpactDamage(dealt);
      setImpactArmored(dealt < score.finalDamage);
      setDamageFlashKey((k) => k + 1);
      setVanquished(isLethal);
    });
    const healing = healed > 0 ? { amount: healed, key: run.turnsLeft } : null;
    after(delay + 480, () => {
      changeCasting(() => ({ phase: 'sweep' }));
      if (healing) {
        sfx.enemyHeal();
        setShownHp(run.enemyHp - dealt + healed);
        setHeal(healing);
      }
    });
    after(delay + (isLethal ? 1500 : 860), () => {
      const impactLeft = isLethal ? null : dealt;
      const armoredLeft = !isLethal && dealt < score.finalDamage;
      settleTable();
      if (settled.phase === 'victory') sfx.victory();
      else if (settled.phase === 'defeat') sfx.defeat();
      else if (isLethal) sfx.coin();
      else sfx.cardBookendUnfold(speedScale);
      setRun(settled);
      setBounty(payout);
      // The damage number outlasts the sweep by a moment, and healing, which starts later, by longer.
      setImpactDamage(impactLeft);
      setImpactArmored(armoredLeft);
      setHeal(healing);
      after(40, () => {
        setImpactDamage(null);
        setImpactArmored(false);
      });
      after(520, () => setHeal(null));
    });
  };

  const handleDiscard = () => {
    if (!run || isBusy || applying !== null) return;
    const move = discardCards(run, selectedIds);
    if (move.run === run) return;
    const settled = commit(move);
    sfx.cardDeal();
    if (settled.gold > run.gold) sfx.coin();
    setDiscardingIds(selectedIds);
    setSelectedIds([]);
    after(370, () => {
      setDiscardingIds([]);
      setRun(settled);
    });
  };

  /** Take a reagent in hand, or put it back. Cards already chosen stay chosen if it can use them. */
  const handlePickReagent = (slot: number) => {
    if (!run || isBusy) return;
    if (applying === slot) return setApplying(null);
    const reagent = REAGENTS[run.satchel[slot]];
    const usable = selectedCards.filter((c) => canApply(reagent, c, run.deck)).map((c) => c.id);
    setSelectedIds(usable.length <= reagent.targets ? usable : []);
    setApplying(slot);
  };

  const handleApplyReagent = () => {
    if (!run || applying === null || isBusy) return;
    const { kind } = REAGENTS[run.satchel[applying]].effect;
    const move = applyFromSatchel(run, applying, selectedIds);
    if (move.run === run) return;
    const settled = commit(move);
    sfx.reagentApply(kind);
    const changed = new Map(settled.hand.map((c) => [c.id, c]));
    setReagentAct({
      // Cards change where they lie and are sorted afterwards. Burned ones stay until they crumble.
      hand: hand.map((c) => changed.get(c.id) ?? c),
      fx: Object.fromEntries(selectedCards.map((c) => [
        c.id, { kind: kind === 'distil' && c.id !== selectedIds[0] ? 'source' : kind, before: c },
      ])),
    });
    setApplying(null);
    setSelectedIds([]);
    after(FX_MS, () => {
      setReagentAct(null);
      setRun(settled);
    });
  };

  const handleNextFight = () => {
    if (!run) return;
    settleTable();
    setIntroKey((k) => k + 1);
    sfx.cardDeal();
    setRun(commit({ run: startFight(run), events: [] }));
  };

  /** Shop moves settle at once: the shelves are their own feedback. */
  const shopMove = (move: Move, soundEffect?: 'coin' | 'page' | 'deal') => {
    if (move.run === run) return;
    if (soundEffect === 'coin') sfx.coin();
    else if (soundEffect === 'page') sfx.pageTurn();
    else if (soundEffect === 'deal') sfx.cardDeal();
    setRun(commit(move));
  };

  const phase = run?.phase ?? 'menu';
  const enemy = run ? enemyOf(run) : null;
  const rules = run ? rulesOf(run) : null;
  const fight = run ? fightRulesOf(run) : null;
  const inRun = phase === 'playing' || phase === 'shop';
  const enemyHp = shownHp ?? run?.enemyHp ?? 0;

  const scoreDisplay: LiveScoreDisplay | null =
    animScore ??
    (preview
      ? {
          handName: preview.patternName,
          handLevel: preview.patternLevel,
          power: preview.basePower,
          mult: preview.baseMult,
          elementalMult: preview.elementalMult,
          totalDamage: null,
          isAnimating: false,
          pulseKey: 0,
        }
      : null);

  return (
    <div
      className="game-viewport"
      style={{ '--game-speed': speedScale } as React.CSSProperties}
    >
      <main className="felt-table is-proportional">
        <Tooltip variant="compact" preferred="left" omitAriaDescription content="Options">
          <button
            type="button"
            className="table-options-btn"
            onClick={() => setOptionsOpen(true)}
            aria-label="Options"
          >
            <Settings size={18} />
          </button>
        </Tooltip>

        {!run && (
          <RunSetup
            profile={profile}
            initialDeck={lastChoice.deck}
            initialOmen={Math.min(lastChoice.omen, profile.omen)}
            onBegin={handleBegin}
            onOpenCabinet={() => setCabinetOpen(true)}
          />
        )}

        {run?.phase === 'playing' && enemy && fight && (
          <PokerTable
            hand={hand}
            relics={run.relics}
            selectedIds={selectedIds}
            discardingIds={discardingIds}
            turnsLeft={run.turnsLeft}
            discardsLeft={run.discardsLeft}
            playsTotal={fight.plays}
            discardsTotal={fight.discards}
            enemy={enemy}
            enemyBanner={
              <EnemyStage
                enemy={enemy}
                currentHp={enemyHp}
                casting={Boolean(casting)}
                impactDamage={impactDamage}
                impactArmored={impactArmored}
                damageFlashKey={damageFlashKey}
                screenShake={screenShake}
                speedScale={speedScale}
                vanquished={vanquished}
                introKey={introKey}
                heal={heal}
                bitterResistance={rules?.bitterResistance ?? false}
                onInspect={() => setEnemyInspectOpen(true)}
              />
            }
            relicFlare={relicFlare}
            scoreDisplay={scoreDisplay}
            preview={preview}
            casting={casting}
            sortMode={sortMode}
            speedScale={speedScale}
            onClear={() => setSelectedIds([])}
            onToggleCard={handleToggleCard}
            onPlayHand={handlePlayHand}
            onDiscard={handleDiscard}
            onSetSortMode={setSortMode}
            deckId={run.deck}
            satchel={run.satchel}
            applying={applying}
            cardFx={reagentAct?.fx ?? null}
            onPickReagent={handlePickReagent}
            onCancelReagent={() => setApplying(null)}
            onApplyReagent={handleApplyReagent}
          />
        )}

        {run?.phase === 'shop' && rules && (
          <ShopPanel
            gold={run.gold}
            relics={run.relics}
            shopRelics={run.shopRelics}
            shrineOffers={run.shrineOffers}
            apothecary={run.apothecary}
            specimen={run.specimen}
            satchel={run.satchel}
            rerollCost={run.rerollCost}
            maxCurios={rules.maxCurios}
            maxSatchel={rules.satchelSize}
            nextIsBoss={run.encounters[run.encounterIndex + 1]?.isBoss ?? false}
            bounty={bounty}
            onBuyRelic={(id) => shopMove(buyCurio(run, id), 'coin')}
            onBuyShrine={(id) => shopMove(studyTome(run, id), 'page')}
            onBuyReagent={(id) => shopMove(buyReagent(run, id), 'coin')}
            onBuySpecimen={() => shopMove(buySpecimen(run), 'coin')}
            onRerollShop={() => shopMove(rerollShop(run, profileRef.current), 'deal')}
            onOpenRelics={() => setRelicsOpen(true)}
            onNextEncounter={handleNextFight}
          />
        )}

        {run && enemy && (phase === 'victory' || phase === 'defeat') && (
          <section className={`end-overlay ${phase === 'victory' ? 'is-victory' : 'is-defeat'}`}>
            <img className="end-art" src={phase === 'victory' ? victoryArt : defeatArt} alt="" draggable={false} />
            <h2 className="end-title">
              {phase === 'victory' ? 'Victory' : run.endless ? `Fell in ${actName(enemy.act)}` : 'Defeated'}
            </h2>
            {phase === 'defeat' ? (
              <div className="end-survivor">
                <div className="end-survivor-card" aria-hidden="true">
                  <img className="monster-full-art" src={enemy.art} alt="" />
                  <div className="end-survivor-hp">
                    <div className="hud-hp-fill" style={{ width: `${Math.max(2, (enemyHp / enemy.maxHp) * 100)}%` }} />
                  </div>
                </div>
                <span className="end-stat-row">
                  {actName(enemy.act)} · {enemy.name} held on with {Math.max(1, Math.round((enemyHp / enemy.maxHp) * 100))}% vitality
                </span>
              </div>
            ) : (
              <div className="end-stat-row">
                <span>{DECK_BY_ID[run.deck].name}</span>
                <span>·</span>
                {run.omen > 0 && <><span>Omen {ROMAN[run.omen]}</span><span>·</span></>}
                <span>{run.relics.length} Curios</span>
                <span>·</span>
                <span>${run.gold}</span>
              </div>
            )}
            {(run.seed || Boolean(run.runStats.bestDamage)) && (
              <div className="end-seed-row">
                {run.seed && (
                  <button
                    type="button"
                    className="end-seed-copy"
                    onClick={handleCopyEndSeed}
                    aria-label={copiedEndSeed ? 'Seed copied' : `Copy seed ${run.seed}`}
                  >
                    <span>Seed {run.seed}</span>
                    {copiedEndSeed ? <Check size={13} /> : <Copy size={13} />}
                  </button>
                )}
                {Boolean(run.runStats.bestDamage) && (
                  <>
                    {run.seed && <span>·</span>}
                    <span>Best hand {run.runStats.bestDamage}</span>
                  </>
                )}
                <span>·</span>
                <button
                  type="button"
                  className="end-seed-copy"
                  onClick={handleCopySummary}
                  aria-label={copiedSummary ? 'Result copied' : 'Copy run summary'}
                >
                  <span>{copiedSummary ? 'Result copied' : 'Copy result'}</span>
                  {copiedSummary ? <Check size={13} /> : <Copy size={13} />}
                </button>
              </div>
            )}
            {run.unlocks.length > 0 && (
              <div className="end-unlocks">
                <span className="end-unlocks-label">Added to your cabinet</span>
                <ul className="end-unlocks-list">
                  {run.unlocks.map((u) => (
                    <li key={`${u.kind}-${u.id}`} className={`end-unlock is-${u.kind}`}>{u.name}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="end-actions">
              {phase === 'victory' && (
                <button type="button" className="arcade-btn is-reroll" onClick={handleContinueEndless}>
                  Continue ({actName(enemy.act + 1)}) <ArrowRight size={16} />
                </button>
              )}
              {run.seed && (
                <button type="button" className="arcade-btn is-reroll" onClick={handleReplaySeed}>
                  <RotateCcw size={15} /> Replay Seed
                </button>
              )}
              <button type="button" className="arcade-btn is-next" onClick={returnToMenu}>
                New Run
              </button>
            </div>
          </section>
        )}
      </main>

      <GuideDialog
        open={guideOpen}
        onClose={() => {
          setGuideOpen(false);
          if (returnToOptionsRef.current) {
            returnToOptionsRef.current = false;
            setOptionsOpen(true);
          }
        }}
        pokerLevels={run?.pokerLevels ?? {}}
        multScale={inRun && rules ? rules.multScale : 1}
      />

      <OptionsDialog
        open={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        animSpeed={animSpeed}
        onAnimSpeedChange={setAnimSpeed}
        screenShake={screenShake}
        onScreenShakeChange={setScreenShake}
        volume={volume}
        onVolumeChange={setVolume}
        ambience={ambience}
        onAmbienceChange={setAmbience}
        seed={inRun ? run?.seed : undefined}
        deckCount={(phase === 'shop' ? run?.template : run?.drawPile)?.length ?? 0}
        deckSize={(phase === 'shop' ? run?.template.length : run?.deckSize) ?? 0}
        wholeDeck={phase === 'shop'}
        inRun={inRun}
        onOpenHands={() => {
          returnToOptionsRef.current = true;
          setGuideOpen(true);
        }}
        onOpenDeck={() => {
          returnToOptionsRef.current = true;
          setDeckOpen(true);
        }}
        onEndRun={returnToMenu}
        profile={profile}
        onImportProfile={handleImportProfile}
      />

      <DeckDialog
        open={deckOpen}
        onClose={() => {
          setDeckOpen(false);
          if (returnToOptionsRef.current) {
            returnToOptionsRef.current = false;
            setOptionsOpen(true);
          }
        }}
        deck={(phase === 'shop' ? run?.template : run?.drawPile) ?? []}
        deckId={run?.deck}
        whole={phase === 'shop'}
        hasKiln={run?.relics.some((r) => r.id === 'glaziers-kiln') ?? false}
      />

      <RelicsDialog
        open={relicsOpen}
        onClose={() => setRelicsOpen(false)}
        relics={run?.relics ?? []}
        maxCurios={rules?.maxCurios ?? 0}
        canSell={phase === 'shop'}
        onSellRelic={(id) => run && shopMove(sellCurio(run, id), 'coin')}
      />

      {enemy && fight && <EnemyInspectDialog
        open={enemyInspectOpen}
        onClose={() => setEnemyInspectOpen(false)}
        enemy={enemy}
        currentHp={enemyHp}
        plays={fight.plays}
        discards={fight.discards}
        bitterResistance={rules?.bitterResistance ?? false}
      />}

      <CabinetDialog
        open={cabinetOpen}
        onClose={() => setCabinetOpen(false)}
        profile={profile}
      />
    </div>
  );
}

export default App;
