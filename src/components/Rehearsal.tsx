import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Skull } from 'lucide-react';
import { arriveFrom, pourCoins, sendTo, sweepLater } from '../flight';
import { RELIC_POOL } from '../game/data';
import { completeProfile, newProfile } from '../game/progress';
import { enemyOf, openShop, playCards, rulesOf, scoreCards, startFight, startRun } from '../game/run';
import type { ArcanaCard, FinishId, Pin, Treatment } from '../game/types';
import { CardFace } from './CardFace';
import { DeckPile } from './DeckPile';
import { EndScreen } from './EndScreen';
import { EnemyStage } from './EnemyStage';
import { EventPanel } from './EventPanel';
import { cardName, type CardFx, elementVars, PlayingCard } from './PlayingCard';
import { type CastingState, PokerTable } from './PokerTable';
import { RichEffectText } from './RichEffectText';
import { ShopPanel } from './ShopPanel';
import { SWATCH_PAGES, swatchTime, Swatches } from './Swatches';
import './rehearsal.css';

/** A quick run through, since only the drawing matters. */
const SPEED = 0.4;
const SCENE_MS = 200;
/** A scene that held up the picture has missed some of its own frames, so it plays again, up to this often. */
const TAKES = 4;

const nothing = () => {};
const newcomer = newProfile();
const TREATMENTS: Treatment[] = ['gilded', 'etched', 'runed', 'crystal', 'fossil', 'chimera', 'talisman'];
const PIN_HEADS: (Pin | undefined)[] = ['brass', undefined, 'copper', 'iron'];
const EFFECTS: CardFx['kind'][] = ['infuse', 'whet', 'burn', 'copy', 'treat', 'pin', 'distil', 'source'];

const CALM_LIMIT_MS = 6000;
/** A machine too slow to ever draw on time stops repeating itself after this long. */
const PATIENCE_MS = 30000;

/** One boss fight against a shelf of Curios, and the shop after it. */
function stage() {
  const profile = completeProfile();
  const dealt = startRun({ deck: 'vellum', omen: 0, curios: [], traits: true, seed: 'CURIOSA' });
  const fight = startFight({ ...dealt, relics: RELIC_POOL.slice(0, 3), satchel: ['ember-salts'] }, 2);
  const run = { ...fight, enemyHp: 1 };
  const changed = { ...run, hand: fight.hand.map((card, i) => ({ ...card, rank: i % 2 ? 12 as const : card.rank, treatment: TREATMENTS[i], pin: PIN_HEADS[i % PIN_HEADS.length] })) };
  const shop = openShop({ ...playCards(run, [run.hand[0].id])!.run, phase: 'playing' }, profile).run;
  // Every finish is on a shelf at once.
  const finishes: FinishId[] = ['lustrous', 'radiant', 'weightless'];
  shop.shopRelics = shop.shopRelics.map((relic, i) => relic && { ...relic, finish: finishes[i % 3] });
  const ids = run.hand.slice(0, 5).map((c) => c.id);
  const play = playCards(run, ids)!;
  return {
    run, changed, library: run.template.map((card, i) => ({ ...card, id: card.uid, treatment: TREATMENTS[i % 9], pin: PIN_HEADS[i % 5] })), ids, play, changedPlay: playCards(changed, ids)!, shop,
    emptied: {
      ...shop, shrineOffers: shop.shrineOffers.map((o) => ({ ...o, purchased: true })), apothecary: shop.apothecary.map((o) => ({ ...o, purchased: true })),
      specimen: shop.specimen && { ...shop.specimen, purchased: true },
    },
    won: {
      ...shop, phase: 'victory' as const, winningHand: { kind: 'pair' as const, damage: 100, cards: changed.hand.slice(0, 5) },
      unlocks: RELIC_POOL.slice(3, 6).map(({ id, name }) => ({ kind: 'curio' as const, id, name })),
    },
  };
}

type Scene = 'swatches' | 'deal' | 'flip' | 'score' | 'element' | 'strike' | 'sweep' | 'reveal' | 'gather' | 'shop' | 'pick' | 'buy' | 'open' | 'close' | 'meet' | 'end' | 'apply' | 'choose';
interface Beat { scene: Scene; /** Played with treated cards. */ treated?: boolean; /** Which card is scoring. */ card?: number }

// A plain fight comes first, since that is what a new player meets first.
const HAND: Scene[] = ['deal', 'flip', 'score', 'element', 'strike', 'sweep', 'reveal', 'gather'];
const BEATS: Beat[] = [
  ...Array.from({ length: SWATCH_PAGES }, (_, card): Beat => ({ scene: 'swatches', card })),
  ...HAND.map((scene) => ({ scene })),
  { scene: 'shop' }, { scene: 'pick' }, { scene: 'buy' }, { scene: 'open' }, { scene: 'close' }, { scene: 'meet' }, { scene: 'end' }, { scene: 'end', card: 1 },
  // Cards are picked one by one, twice over, since each pick patches the table around it.
  ...[1, 2, 3, 0, 5, 0, -1, -2, -3, -5].map((card): Beat => ({ scene: 'choose', treated: true, card })),
  ...(['flip', 'gather', 'deal', 'flip'] as Scene[]).map((scene): Beat => ({ scene, treated: true })),
  ...Array.from({ length: 8 }, (_, card): Beat => ({ scene: 'score', treated: true, card })),
  { scene: 'strike', treated: true }, { scene: 'reveal', treated: true },
  ...[0, 1, 2].map((card): Beat => ({ scene: 'apply', treated: true, card })),
];

/** Long enough for what the scene sets off to finish, since things settle into place with a last redraw. */
const lengthOf = ({ scene, treated, card = 0 }: Beat) => (
  scene === 'swatches' ? swatchTime(card) : ['apply', 'end', 'open', 'choose'].includes(scene) || (treated && (scene === 'score' || scene === 'strike')) ? SCENE_MS * 2 : SCENE_MS
);

const frame = () => new Promise<number>((r) => requestAnimationFrame(r));

/** How much of the loading line a beat fills. The swatches do most of the building, so they take the longest. */
const shareOf = (beat: Beat) => (beat.scene === 'swatches' ? 3 : 1);
const ALL_SHARES = BEATS.reduce((sum, beat) => sum + shareOf(beat), 0);

/**
 * Lets a scene play, and says whether every frame of it was drawn on time. `calm` waits for the length to pass
 * without a hitch, for a scene that keeps moving. Time in a hidden tab hardly counts.
 */
async function watch(length: number, calm = false) {
  const start = await frame();
  let last = start;
  let smooth = true;
  let took = 0;
  let since = start;
  while (last - (calm ? since : start) < length && took < CALM_LIMIT_MS) {
    const now = await frame();
    if (now - last > 60) {
      smooth = false;
      since = now;
    }
    took += Math.min(now - last, 2000);
    last = now;
  }
  return { smooth, took };
}

/**
 * The first time an effect is drawn, the graphics driver has to build a program for it, which can hold
 * the picture for a tenth of a second or more. This plays each effect once, unseen beneath the loading screen,
 * so that never happens in the middle of a hand. It uses the real table and shop, so it can't fall behind.
 */
export function Rehearsal({ onProgress, onDone }: { /** From 0 to 1. */ onProgress: (done: number) => void; onDone: () => void }) {
  const { run, changed, library, ids, play, changedPlay, shop: opened, emptied, won } = useMemo(stage, []);
  const [{ scene, treated = false, card: scoring = 0, take }, setShown] = useState<Beat & { take: number }>({ ...BEATS[0], take: 0 });
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let stopped = false;
    void (async () => {
      await document.fonts.ready;
      let spent = 0;
      let done = 0;
      for (const beat of BEATS) {
        for (let take = 0; take < TAKES; take++) {
          setShown({ ...beat, take });
          const { smooth, took } = await watch(lengthOf(beat), beat.scene === 'swatches');
          if (stopped) return;
          spent += took;
          if (smooth || beat.scene === 'swatches' || spent > PATIENCE_MS) break;
        }
        done += shareOf(beat);
        onProgress(done / ALL_SHARES);
      }
      onDone();
    })();
    return () => { stopped = true; };
  }, [onProgress, onDone]);

  useEffect(() => {
    // Something is picked up, which dims the rest, and then bought.
    root.current?.querySelector('.shop-offer.tome')?.setAttribute('aria-pressed', String(scene === 'pick'));
    if (scene !== 'buy') return;
    const find = (what: string) => root.current?.querySelector(what);
    const [purse, relic, seat, jar, slot] = ['.shop-gold', '.shop-offer.curio', '.curio-seat', '.reagent-offer', '.satchel-slot'].map(find);
    for (const goods of ['.tome-cover', '.specimen-card', '.curio-seat-face', '.satchel-slot > *'].map(find)) if (goods && purse) sendTo(goods, purse, SPEED);
    pourCoins(purse ?? null, 16);
    if (relic && root.current) sweepLater([relic], root.current.querySelector('main'), SPEED);
    if (relic && seat) arriveFrom(seat, relic.getBoundingClientRect(), SPEED);
    if (jar && slot) arriveFrom(slot, jar.getBoundingClientRect(), SPEED);
  }, [scene, take]);

  const shop = scene === 'buy' ? emptied : opened;
  const enemy = enemyOf(run);
  const rules = rulesOf(run);
  const { score, cards } = treated ? changedPlay : play;
  const hand = treated ? changed.hand : run.hand;
  const step = score.cardSteps[0];
  const acting = (card: ArcanaCard) => ({ ...step, id: card.id, addMult: 1, gold: 1, held: card.treatment === 'talisman' });
  // Every treated card scores in turn, the first five from the middle and the rest from the hand.
  const onStage = ['flip', 'score', 'element', 'strike', 'sweep'].includes(scene);
  const origins = Object.fromEntries(ids.map((id, i) => [id, { left: 200 + 90 * i, top: window.innerHeight * 0.72, rot: 3 * i - 9 }]));
  // The preview comes and goes as cards are chosen.
  const chosen = scene !== 'choose' ? cards : scoring < 0 ? hand.slice(scoring) : hand.slice(0, scoring);
  const preview = useMemo(() => (chosen.length ? scoreCards(treated ? changed : run, chosen) : null), [scene, scoring, treated, changed, run]); // eslint-disable-line react-hooks/exhaustive-deps
  const hit = scene === 'strike' || scene === 'sweep';
  const casting: CastingState | null = !onStage ? null : {
    playedCards: cards, origins, scoringIds: ids, held: hand.slice(5),
    broken: treated && scene === 'score' && scoring >= 3 ? { [hand[3].id]: 'crack' } : treated && hit ? { [hand[3].id]: 'shatter' } : {},
    active: scene === 'score' ? acting(hand[scoring]) : null,
    phase: scene === 'strike' || scene === 'sweep' ? scene : scene === 'flip' ? 'enter' : scene === 'score' ? 'scoring' : scene === 'element' ? 'total' : 'elemental',
    burstDamage: hit || scene === 'element' ? score.finalDamage : null,
  };

  return (
    <div ref={root} className="game-viewport rehearsal" style={{ '--game-speed': SPEED } as React.CSSProperties} aria-hidden="true" inert>
      {scene === 'swatches' && <Swatches key={scoring} page={scoring} />}
      <main className={`felt-table is-proportional ${scene === 'close' ? 'is-leaving' : ''}`}>
        <div className="felt-cloth">
          <div className="felt-fold"><div className="felt-layer" /></div>
          <div className="felt-fold" data-drawn={scene === 'meet' || undefined} key={`${scene === 'meet'}-${take}`}><div className={`felt-layer ${scene === 'meet' ? '' : 'is-boss'}`} data-cloth="2">{scene !== 'meet' && <img className="felt-glow" src={enemy.art} alt="" />}</div></div>
          <div className="felt-dread" style={{ opacity: hit ? 1 : 0.4 }} />
        </div>
        <button type="button" className="run-progress-pill" key={`pill-${scene === 'deal' ? take : ''}`}>
          <span className="run-progress-act">{enemy.name}</span>
          <span className="run-progress-pips"><span className="run-pip is-cleared" /><span className="run-pip is-current" /><span className="run-pip is-boss"><Skull size={13} /></span></span>
          <span className="run-progress-gold">$8</span>
        </button>
        <div className="table-utility-cluster"><span className="table-util-btn"><BookOpen size={23} /></span></div>
        <DeckPile key={`pile-${scene === 'deal' ? take : ''}`} deckId={run.deck} count={42} of={52} onOpen={nothing} />
        {scene === 'shop' || scene === 'pick' || scene === 'buy' ? (
          <ShopPanel
            purseSeat={null} speedScale={SPEED} deck={shop.deck} firstRun={false} newShelf={null} gold={shop.gold} relics={shop.relics} shopRelics={shop.shopRelics}
            shrineOffers={shop.shrineOffers} apothecary={shop.apothecary} specimen={shop.specimen} shopCharter={shop.shopCharter ?? 'extra-hand'}
            crate={scene === 'shop' ? { cost: 6, items: null } : null} skipFor={null} skipped={null} boundCurios={[]} shopBoundCurios={[]}
            shopSample={shop.shopSample ?? []} satchel={shop.satchel}
            rerollCost={shop.rerollCost} freeRerollAvailable={false} pokerLevels={{}} handsPlayed={{}} multScale={rules.multScale} standing={() => null} sellPrice={() => 2}
            maxCurios={rules.maxCurios} maxSatchel={rules.satchelSize} nextTier="normal" opponents={null} rivalChosen={false} actBoss={null} bounty={null}
            onBuyRelic={nothing} onBuyShrine={nothing} onBuyReagent={nothing} onBuyCharter={nothing} onOpenCrate={nothing} onLeaveCrate={nothing} onSkip={nothing} onUseShopReagent={nothing} onBuySpecimen={nothing} onRerollShop={nothing}
            onChooseRival={nothing} onMoveCurio={nothing} onSellCurio={nothing} onSellReagent={nothing} onTradeCurio={nothing} onTradeReagent={nothing} onNextEncounter={nothing}
          />
        ) : scene === 'meet' ? (
          <EventPanel key={take} id="crucible" before={opened} run={opened} outcome={null} purseSeat={null} onAnswer={nothing} onLeave={nothing} />
        ) : scene === 'end' ? (
          <EndScreen key={`${scoring}-${take}`} rehearsing run={scoring ? { ...won, unlocks: [] } : won} profile={newcomer} enemy={enemy} enemyHp={0}
            onToggleGoal={nothing} onMenu={nothing} onEndless={nothing} onReplay={nothing} onNewRun={nothing} />
        ) : (
          <PokerTable
            rehearsing
            key={`${treated}-${scene === 'deal' ? take : 0}`}
            hand={hand} relics={run.relics} selectedIds={scene === 'deal' ? ids : scene === 'choose' ? chosen.map((c) => c.id) : []}
            discardingIds={scene === 'gather' ? ids : []} turnsLeft={2} discardsLeft={2} enemy={enemy}
            enemyBanner={
              <EnemyStage
                enemy={enemy} currentHp={hit ? (treated ? enemy.maxHp * 0.613 : 0) : enemy.maxHp} casting={onStage} impactDamage={hit ? score.finalDamage : null}
                damageFlashKey={hit ? 1 : 0} screenShake rehearsing speedScale={SPEED} hitScale={SPEED} vanquished={hit && !treated} introKey={0}
                menace={0.5} answer={scene === 'gather' ? { healed: 1, deed: 'steal', key: 1 } : null} threat="steal" braced onInspect={nothing}
                meets={scene === 'choose' ? { weakness: scoring === 2 || scoring === 5, resistance: scoring > 2 } : undefined}
              />
            }
            relicFlare={scene === 'score' ? { relicId: run.relics[0].id, badge: '+1', kind: 'mult', key: 1 } : null}
            curioStanding={() => null}
            scoreDisplay={onStage && preview ? {
              handName: preview.patternName, handLevel: 2, power: hit ? score.totalPower : preview.basePower, mult: preview.baseMult,
              elementalMult: 1.25, affinities: [enemy.weakness], totalDamage: null, isAnimating: true, pulseKey: 0,
            } : null}
            preview={preview} casting={casting} sortMode="rank" speedScale={SPEED} deckId={run.deck} satchel={run.satchel}
            applying={null}
            cardFx={scene === 'apply' ? Object.fromEntries(hand.map((c, i) => [c.id, {
              kind: scoring ? EFFECTS[(i * scoring + scoring) % EFFECTS.length] : 'treat', before: hand[(i + 1) % hand.length],
            }])) : null} hint={null}
            onClear={nothing} onToggleCard={nothing} onMoveCurio={nothing} onPlayHand={nothing} onDiscard={nothing}
            onSetSortMode={nothing} onPickReagent={nothing} onCancelReagent={nothing} onApplyReagent={nothing} onHurry={nothing}
          />
        )}
        {/* Everything one card can do, all at once. */}
        {!treated && scene !== 'end' && scene !== 'meet' && scene !== 'deal' && scene !== 'flip' && scene !== 'shop' && scene !== 'pick' && scene !== 'buy' && (
          <div className={`rehearsal-cards card-fan ${scene === 'element' ? 'is-applying' : ''}`} key={`${scene}-${take}`}>
            {changed.hand.map((card, i) => {
              const crystal = card.treatment === 'crystal';
              return scene === 'score' ? <PlayingCard key={card.id} card={card} isScoring isPopping step={acting(card)} crystal={crystal ? 'crack' : undefined} />
                : scene === 'element' ? <PlayingCard key={card.id} card={card} isScoring affinity={i % 2 ? 'strikes' : 'resisted'} isIneligible={i % 3 === 0} />
                : scene === 'strike' ? <PlayingCard key={card.id} card={card} isScoring isDimmed={i % 2 === 0} isRefused={i % 2 === 1} crystal={crystal ? 'shatter' : undefined} />
                : scene === 'gather' ? <PlayingCard key={card.id} card={card} isDiscarding />
                : scene === 'reveal' ? <PlayingCard key={card.id} card={card} fx={{ kind: EFFECTS[i % EFFECTS.length], before: changed.hand[(i + 1) % 8] }} />
                : <PlayingCard key={card.id} card={card} isSelected={i % 2 === 0} />;
            })}
          </div>
        )}
        {scene === 'choose' && scoring !== 0 && (
          <div className="curiosa-tooltip is-rich" key={`about-${scoring}`} style={{ inset: `auto auto 30% ${Math.abs(scoring) * 11}%` }}>
            <div className="curiosa-tooltip-head"><strong className="curiosa-tooltip-title">{cardName(chosen[0])}</strong></div>
            <p><RichEffectText text={RELIC_POOL[Math.abs(scoring)].description} /></p>
          </div>
        )}
        {(scene === 'open' || scene === 'close') && <>
          <dialog open className="guide-dialog deck-cards-dialog is-felt" key={take}>
            <div className="guide-dialog-inner"><div className="guide-body">{[0, 1, 2, 3].map((row) => <div className="deck-row" key={row}><span /><div className="deck-row-cards">
              {library.slice(row * 13, row * 13 + 13).map((card, i) => (
                <span key={card.id} className={`deck-row-seat ${i % 2 ? 'is-spent' : ''}`}>
                  <span className="p-card is-deck-preview" style={{ ...elementVars(card), '--i': i } as React.CSSProperties}><CardFace card={card} preview /></span>
                </span>
              ))}
            </div></div>)}</div></div>
          </dialog>
          <dialog open className="guide-dialog" key={`paper-${take}`}><div className="guide-header"><span className="guide-title">{enemy.name}</span></div></dialog>
          <div className="curiosa-tooltip is-rich" key={`tip-${take}`}><p>{enemy.name}</p></div>
        </>}
      </main>
    </div>
  );
}
