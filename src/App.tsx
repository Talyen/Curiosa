import { useEffect, useMemo, useRef, useState } from 'react';
import { Settings, Skull, Trophy } from 'lucide-react';
import { DeckDialog } from './components/DeckDialog';
import { EnemyInspectDialog } from './components/EnemyInspectDialog';
import { EnemyStage } from './components/EnemyStage';
import { GuideDialog } from './components/GuideDialog';
import { AnimSpeed, OptionsDialog } from './components/OptionsDialog';
import {
  CardOriginRect,
  CastingState,
  LiveScoreDisplay,
  PokerTable,
  RelicFlare,
} from './components/PokerTable';
import { RelicsDialog } from './components/RelicsDialog';
import { ShopPanel, ShrineOffer } from './components/ShopPanel';
import {
  ELEMENT_LIST,
  MAX_RELICS,
  TURNS_PER_FIGHT,
  discardsPerFight,
  pickRandomShopRelics,
} from './game/data';
import { createEncounters } from './game/enemies';
import {
  createFantasyDeck,
  evaluatePokerScore,
  getCardBasePower,
  POKER_HAND_ORDER,
  shuffleCards,
} from './game/pokerEngine';
import { ArcanaCard, HandKind, Relic, RunPhase } from './game/types';

const HAND_SIZE = 8;

function sortHand(cards: ArcanaCard[], sortMode: 'rank' | 'element'): ArcanaCard[] {
  const elOrder = new Map(ELEMENT_LIST.map((e, i) => [e, i]));
  return [...cards].sort((a, b) => {
    if (sortMode === 'rank') {
      return b.rank - a.rank || (elOrder.get(a.element) ?? 0) - (elOrder.get(b.element) ?? 0);
    }
    return (elOrder.get(a.element) ?? 0) - (elOrder.get(b.element) ?? 0) || b.rank - a.rank;
  });
}

function createShrineOffers(): ShrineOffer[] {
  const keys = POKER_HAND_ORDER.filter((k) => k !== 'high_card');
  return shuffleCards(keys)
    .slice(0, 2)
    .map((patternKey, i) => ({
      id: `shrine-${patternKey}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      patternKey,
      cost: 4,
      purchased: false,
    }));
}

function getStarterRelics(): Relic[] {
  return [];
}

function readPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem('curiosa.preferences') ?? '{}');
    return { fast: saved?.speed === 'fast', shake: saved?.shake !== false };
  } catch {
    return { fast: false, shake: true };
  }
}

export function App() {
  const [preferences] = useState(readPreferences);
  const [guideOpen, setGuideOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [deckOpen, setDeckOpen] = useState(false);
  const [relicsOpen, setRelicsOpen] = useState(false);
  const [enemyInspectOpen, setEnemyInspectOpen] = useState(false);
  const [animSpeed, setAnimSpeed] = useState<AnimSpeed>(preferences.fast ? 'fast' : 'normal');
  const [screenShake, setScreenShake] = useState(preferences.shake);
  useEffect(() => {
    try {
      localStorage.setItem('curiosa.preferences', JSON.stringify({ speed: animSpeed, shake: screenShake }));
    } catch {
      // Private browsing may disable storage. Keep preferences for this session.
    }
  }, [animSpeed, screenShake]);
  const [phase, setPhase] = useState<RunPhase>('playing');
  const [encounters, setEncounters] = useState(createEncounters);
  const [encounterIndex, setEncounterIndex] = useState(0);
  const [enemyHp, setEnemyHp] = useState(encounters[0].maxHp);
  const [turnsLeft, setTurnsLeft] = useState(TURNS_PER_FIGHT);
  const [discardsLeft, setDiscardsLeft] = useState(discardsPerFight(encounters[0]));
  const [gold, setGold] = useState(4);
  const [relics, setRelics] = useState<Relic[]>(() => getStarterRelics());
  const [pokerLevels, setPokerLevels] = useState<Partial<Record<HandKind, number>>>({});

  const [impactDamage, setImpactDamage] = useState<number | null>(null);
  const [vanquished, setVanquished] = useState(false);
  const [introKey, setIntroKey] = useState(0);
  const [bounty, setBounty] = useState<{ from: number; reward: number; unusedPlays: number } | null>(null);
  const [damageFlashKey, setDamageFlashKey] = useState(0);

  // Shop state
  const [shopRelics, setShopRelics] = useState<(Relic | null)[]>([]);
  const [shrineOffers, setShrineOffers] = useState<ShrineOffer[]>([]);
  const [rerollCost, setRerollCost] = useState(2);

  // Hand & deck state
  const [sortMode, setSortMode] = useState<'rank' | 'element'>('rank');
  const [pokerCards, setPokerCards] = useState<{ hand: ArcanaCard[]; deck: ArcanaCard[] }>(() => {
    const initialDeck = createFantasyDeck();
    return {
      hand: sortHand(initialDeck.slice(0, HAND_SIZE), 'rank'),
      deck: initialDeck.slice(HAND_SIZE),
    };
  });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Sequential scoring & discard animation state
  const [casting, setCasting] = useState<CastingState | null>(null);
  const [discardingIds, setDiscardingIds] = useState<string[]>([]);
  const [relicFlare, setRelicFlare] = useState<RelicFlare | null>(null);
  const [animScore, setAnimScore] = useState<LiveScoreDisplay | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => () => clearTimers(), []);

  const speedScale = animSpeed === 'fast' ? 0.5 : 1.0;
  const enemy = encounters[encounterIndex];
  const { hand, deck } = pokerCards;

  useEffect(() => {
    if (phase === 'shop') {
      const nextArt = new Image();
      nextArt.src = encounters[encounterIndex + 1].art;
    }
  }, [phase, encounters, encounterIndex]);

  const dealFreshHand = (currentSort: 'rank' | 'element') => {
    const fullDeck = createFantasyDeck();
    setPokerCards({
      hand: sortHand(fullDeck.slice(0, HAND_SIZE), currentSort),
      deck: fullDeck.slice(HAND_SIZE),
    });
    setSelectedIds([]);
  };

  const startEncounter = (targetIdx: number, lineup = encounters) => {
    clearTimers();
    setCasting(null);
    setDiscardingIds([]);
    setRelicFlare(null);
    setAnimScore(null);

    const nextEnemy = lineup[targetIdx];
    setEncounterIndex(targetIdx);
    setEnemyHp(nextEnemy.maxHp);
    setTurnsLeft(TURNS_PER_FIGHT);
    setDiscardsLeft(discardsPerFight(nextEnemy));
    setImpactDamage(null);
    setVanquished(false);
    setIntroKey((k) => k + 1);
    setPhase('playing');
    dealFreshHand(sortMode);
  };

  const startNewRun = () => {
    clearTimers();
    setRelics(getStarterRelics());
    setGold(4);
    setPokerLevels({});
    const lineup = createEncounters();
    setEncounters(lineup);
    startEncounter(0, lineup);
  };

  const selectedCards = useMemo(
    () => hand.filter((c) => selectedIds.includes(c.id)),
    [hand, selectedIds]
  );

  const preview = useMemo(() => {
    if (phase !== 'playing') return null;
    return evaluatePokerScore({
      selectedCards,
      relics,
      patternLevels: pokerLevels,
      enemy,
      discardsLeft,
      turnsLeft,
      gold,
    });
  }, [phase, selectedCards, relics, pokerLevels, enemy, discardsLeft, turnsLeft, gold]);

  const drawReplacements = (remainingHand: ArcanaCard[], currentDeck: ArcanaCard[]) => {
    const needed = HAND_SIZE - remainingHand.length;
    let nextDeck = [...currentDeck];
    if (nextDeck.length < needed) {
      nextDeck = [...nextDeck, ...createFantasyDeck()];
    }
    const drawn = nextDeck.slice(0, needed);
    setPokerCards({
      hand: sortHand([...remainingHand, ...drawn], sortMode),
      deck: nextDeck.slice(needed),
    });
  };

  const handleToggleCard = (id: string) => {
    if (casting) return;
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 5) return prev;
      return [...prev, id];
    });
  };

  const handlePlayHand = (origins: Record<string, CardOriginRect>) => {
    if (!preview || selectedIds.length === 0 || casting) return;

    const playedCards = [...selectedCards];
    const remainingHand = hand.filter((c) => !selectedIds.includes(c.id));
    const currentDeck = [...deck];
    const scoreSnap = preview;
    const scoringCards = playedCards.filter((c) => scoreSnap.scoringIds.includes(c.id));
    const isLethal = scoreSnap.finalDamage >= enemyHp;

    // Keep played cards in hand DOM (as invisible spacers via casting.playedCards)
    // so remaining cards NEVER snap sideways while the hand tucks down!
    setSelectedIds([]);

    let runningPower = scoreSnap.basePower;
    let runningMult = scoreSnap.baseMult;
    let pulse = 1;

    setCasting({
      playedCards,
      origins,
      scoringIds: scoreSnap.scoringIds,
      activeCardId: null,
      phase: 'enter',
      burstDamage: null,
    });

    setAnimScore({
      handName: scoreSnap.patternName,
      handLevel: scoreSnap.patternLevel,
      power: runningPower,
      mult: runningMult,
      elementalMult: scoreSnap.elementalMult,
      totalDamage: null,
      isAnimating: true,
      pulseKey: pulse,
    });

    const speedMult = animSpeed === 'fast' ? 0.5 : 1.0;
    const flightTime = 380 + (playedCards.length - 1) * 45;
    let delay = Math.round(flightTime * speedMult);

    // Step 1: Pop each scoring card one-by-one
    for (const card of scoringCards) {
      const cardPwr = getCardBasePower(card.rank);
      runningPower += cardPwr;
      const snapPwr = runningPower;
      const snapMult = runningMult;
      const snapPulse = ++pulse;

      if (speedMult > 0) {
        const t = window.setTimeout(() => {
          setCasting((prev) =>
            prev
              ? {
                  ...prev,
                  phase: 'scoring',
                  activeCardId: card.id,
                }
              : null
          );
          setAnimScore({
            handName: scoreSnap.patternName,
            handLevel: scoreSnap.patternLevel,
            power: snapPwr,
            mult: snapMult,
            elementalMult: scoreSnap.elementalMult,
            totalDamage: null,
            isAnimating: true,
            pulseKey: snapPulse,
          });
        }, delay);
        timersRef.current.push(t);
        delay += Math.round(310 * speedMult);
      }
    }

    // Step 2: Flare each triggered relic briefly out of the bottom-right Relic Bag
    for (const trig of scoreSnap.relicTriggers) {
      if (trig.addPower) runningPower += trig.addPower;
      if (trig.addMult) runningMult += trig.addMult;
      if (trig.xMult) runningMult = Math.round(runningMult * trig.xMult * 100) / 100;
      const snapPwr = runningPower;
      const snapMult = runningMult;
      const snapPulse = ++pulse;
      const relicObj = relics.find((r) => r.id === trig.relicId);

      if (speedMult > 0 && relicObj) {
        const t = window.setTimeout(() => {
          setCasting((prev) => (prev ? { ...prev, activeCardId: null } : null));
          setRelicFlare({
            relic: relicObj,
            badge: trig.badge,
            kind: trig.kind,
            key: snapPulse,
          });
          setAnimScore({
            handName: scoreSnap.patternName,
            handLevel: scoreSnap.patternLevel,
            power: snapPwr,
            mult: snapMult,
            elementalMult: scoreSnap.elementalMult,
            totalDamage: null,
            isAnimating: true,
            pulseKey: snapPulse,
          });
        }, delay);
        timersRef.current.push(t);
        delay += Math.round(370 * speedMult);
      }
    }

    // Step 2.5: Elemental Weakness / Resistance beat
    if (speedMult > 0 && scoreSnap.elementalMult !== 1) {
      const elTimer = window.setTimeout(() => {
        setRelicFlare(null);
        setCasting((prev) => (prev ? { ...prev, phase: 'elemental', activeCardId: null } : null));
      }, delay);
      timersRef.current.push(elTimer);
      delay += Math.round(320 * speedMult);
    }

    // Step 3: Fuse equation into total damage, lunge cards toward enemy, & trigger transient impact
    const burstTimer = window.setTimeout(() => {
      setRelicFlare(null);
      setCasting((prev) =>
        prev
          ? { ...prev, phase: 'strike', activeCardId: null, burstDamage: scoreSnap.finalDamage }
          : null
      );
      setAnimScore({
        handName: scoreSnap.patternName,
        handLevel: scoreSnap.patternLevel,
        power: scoreSnap.totalPower,
        mult: scoreSnap.totalMult,
        elementalMult: scoreSnap.elementalMult,
        totalDamage: scoreSnap.finalDamage,
        isAnimating: true,
        pulseKey: ++pulse,
      });
      setEnemyHp((hp) => Math.max(0, hp - scoreSnap.finalDamage));
      setImpactDamage(scoreSnap.finalDamage);
      setDamageFlashKey((k) => k + 1);
      if (isLethal) setVanquished(true);

      const clearImpact = window.setTimeout(
        () => setImpactDamage(null),
        Math.round(900 * speedScale)
      );
      timersRef.current.push(clearImpact);
    }, delay);
    timersRef.current.push(burstTimer);

    // Step 4: Sweep played cards cleanly off-stage
    const sweepTimer = window.setTimeout(() => {
      setCasting((prev) => (prev ? { ...prev, phase: 'sweep' } : null));
    }, delay + Math.round(480 * speedMult));
    timersRef.current.push(sweepTimer);

    // Step 5: Settle turn & smoothly deal replacement cards
    const settleTimer = window.setTimeout(() => {
      setCasting(null);
      setRelicFlare(null);
      setAnimScore(null);

      const nextHp = Math.max(0, enemyHp - scoreSnap.finalDamage);
      const nextTurns = turnsLeft - 1;

      if (nextHp <= 0) {
        if (encounterIndex >= encounters.length - 1) {
          setPhase('victory');
        } else {
          setBounty({ from: gold, reward: enemy.rewardGold, unusedPlays: nextTurns });
          setGold((g) => g + enemy.rewardGold + nextTurns);
          setShopRelics(pickRandomShopRelics(relics.map((r) => r.id), 3));
          setShrineOffers(createShrineOffers());
          setRerollCost(2);
          setPhase('shop');
        }
        return;
      }

      if (nextTurns <= 0) {
        setTurnsLeft(0);
        setPhase('defeat');
        return;
      }

      setTurnsLeft(nextTurns);
      drawReplacements(remainingHand, currentDeck);
    }, delay + Math.round((isLethal ? 1500 : 860) * speedMult));
    timersRef.current.push(settleTimer);
  };

  const handleDiscard = () => {
    if (selectedIds.length === 0 || discardsLeft <= 0 || casting || discardingIds.length > 0) return;
    const toDiscard = [...selectedIds];
    const remaining = hand.filter((c) => !toDiscard.includes(c.id));
    const currentDeck = [...deck];

    setDiscardingIds(toDiscard);
    setSelectedIds([]);
    setDiscardsLeft((d) => d - 1);

    const t = window.setTimeout(() => {
      setDiscardingIds([]);
      drawReplacements(remaining, currentDeck);
    }, Math.round(370 * speedScale));
    timersRef.current.push(t);
  };

  const handleSetSortMode = (next: 'rank' | 'element') => {
    setSortMode(next);
    setPokerCards((prev) => ({ ...prev, hand: sortHand(prev.hand, next) }));
  };

  // Shop actions
  const handleBuyRelic = (relic: Relic) => {
    if (gold < relic.cost || relics.length >= MAX_RELICS) return;
    setGold((g) => g - relic.cost);
    setRelics((prev) => [...prev, relic]);
    setShopRelics((prev) => prev.map((r) => r?.id === relic.id ? null : r));
  };

  const handleSellRelic = (relicId: string) => {
    const target = relics.find((r) => r.id === relicId);
    if (!target) return;
    setRelics((prev) => prev.filter((r) => r.id !== relicId));
    setGold((g) => g + Math.max(1, Math.floor(target.cost / 2)));
  };

  const handleBuyShrine = (offerId: string) => {
    const offer = shrineOffers.find((o) => o.id === offerId);
    if (!offer || offer.purchased || gold < offer.cost) return;
    setGold((g) => g - offer.cost);
    setShrineOffers((prev) =>
      prev.map((o) => (o.id === offerId ? { ...o, purchased: true } : o))
    );
    setPokerLevels((prev) => ({
      ...prev,
      [offer.patternKey]: (prev[offer.patternKey] ?? 1) + 1,
    }));
  };

  const handleRerollShop = () => {
    if (gold < rerollCost) return;
    setGold((g) => g - rerollCost);
    const excluded = [...relics, ...shopRelics].flatMap(r => r ? [r.id] : []);
    setShopRelics(pickRandomShopRelics(excluded, 3));
    setRerollCost((c) => c + 1);
  };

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

  const activeTriggers = phase === 'playing' ? preview?.relicTriggers ?? [] : [];

  return (
    <div
      className="game-viewport"
      style={{ '--game-speed': speedScale } as React.CSSProperties}
    >
      <main className="felt-table is-proportional">
        <button
          type="button"
          className="table-options-btn"
          onClick={() => setOptionsOpen(true)}
          aria-label="Options"
          title="Options"
        >
          <Settings size={18} />
        </button>

        {phase === 'playing' && (
          <PokerTable
            hand={hand}
            relics={relics}
            selectedIds={selectedIds}
            discardingIds={discardingIds}
            turnsLeft={turnsLeft}
            discardsLeft={discardsLeft}
            enemy={enemy}
            enemyBanner={
              <EnemyStage
                enemy={enemy}
                currentHp={enemyHp}
                casting={Boolean(casting)}
                impactDamage={impactDamage}
                damageFlashKey={damageFlashKey}
                screenShake={screenShake}
                speedScale={speedScale}
                vanquished={vanquished}
                introKey={introKey}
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
            onSetSortMode={handleSetSortMode}
          />
        )}

        {phase === 'shop' && (
          <ShopPanel
            gold={gold}
            relics={relics}
            shopRelics={shopRelics}
            shrineOffers={shrineOffers}
            rerollCost={rerollCost}
            bounty={bounty}
            onBuyRelic={handleBuyRelic}
            onBuyShrine={handleBuyShrine}
            onRerollShop={handleRerollShop}
            onOpenRelics={() => setRelicsOpen(true)}
            onNextEncounter={() => startEncounter(encounterIndex + 1)}
          />
        )}

        {(phase === 'victory' || phase === 'defeat') && (
          <section className={`end-overlay ${phase === 'victory' ? 'is-victory' : 'is-defeat'}`}>
            <div className="end-crest">
              {phase === 'victory' ? <Trophy size={44} /> : <Skull size={44} />}
            </div>
            <h2 className="end-title">
              {phase === 'victory' ? 'Victory' : 'Defeated'}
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
                  {enemy.name} held on with {Math.max(1, Math.round((enemyHp / enemy.maxHp) * 100))}% vitality
                </span>
              </div>
            ) : (
              <div className="end-stat-row">
                <span>{enemy.name}</span>
                <span>·</span>
                <span>{relics.length} Curios</span>
                <span>·</span>
                <span>${gold}</span>
              </div>
            )}
            <button type="button" className="arcade-btn is-next" onClick={startNewRun}>
              Play Again
            </button>
          </section>
        )}
      </main>

      <GuideDialog
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        pokerLevels={pokerLevels}
      />

      <OptionsDialog
        open={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        animSpeed={animSpeed}
        onAnimSpeedChange={setAnimSpeed}
        screenShake={screenShake}
        onScreenShakeChange={setScreenShake}
        deckCount={deck.length}
        onOpenHands={() => setGuideOpen(true)}
        onOpenDeck={() => setDeckOpen(true)}
        onEndRun={startNewRun}
      />

      <DeckDialog
        open={deckOpen}
        onClose={() => setDeckOpen(false)}
        deck={deck}
      />

      <RelicsDialog
        open={relicsOpen}
        onClose={() => setRelicsOpen(false)}
        relics={relics}
        activeTriggers={activeTriggers}
        canSell={phase === 'shop'}
        onSellRelic={handleSellRelic}
      />

      <EnemyInspectDialog
        open={enemyInspectOpen}
        onClose={() => setEnemyInspectOpen(false)}
        enemy={enemy}
        currentHp={enemyHp}
      />
    </div>
  );
}

export default App;
