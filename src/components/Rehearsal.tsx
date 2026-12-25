import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { BookOpen, Skull } from 'lucide-react';
import { arriveFrom, sendTo } from '../flight';
import { RELIC_POOL } from '../game/data';
import { completeProfile, newProfile } from '../game/progress';
import { enemyOf, openShop, playCards, rulesOf, scoreCards, startFight, startRun } from '../game/run';
import type { ArcanaCard, Pin, Treatment } from '../game/types';
import { endRehearsal, isRehearsing, isWanted, onRehearsalChange, sceneOver } from '../rehearsal';
import { CardFace } from './CardFace';
import { DeckPile } from './DeckPile';
import { EndScreen } from './EndScreen';
import { EnemyStage } from './EnemyStage';
import { type CardFx, elementVars, PlayingCard } from './PlayingCard';
import { type CastingState, PokerTable } from './PokerTable';
import { ShopPanel } from './ShopPanel';
import './rehearsal.css';

/** A quick run through, since only the drawing matters. */
const SPEED = 0.4;
const SCENE_MS = 240;
/** The title is dealt before this begins, so its cards land smoothly. */
const CURTAIN_UP = 1300;
/** A scene that held up the picture has missed some of its own frames, so it plays again, up to this often. */
const TAKES = 4;

const nothing = () => {};
const newcomer = newProfile();
const TREATMENTS: Treatment[] = ['gilded', 'etched', 'runed', 'crystal', 'fossil', 'chimera', 'talisman'];
const PIN_HEADS: (Pin | undefined)[] = ['brass', undefined, 'copper', 'iron'];
const EFFECTS: CardFx['kind'][] = ['infuse', 'whet', 'burn', 'copy', 'treat', 'pin', 'distil', 'source'];

/** Passes over the whole show. Each moves the pins along, and one without a hitch is the last. */
const PASSES = 3;

/** One boss fight against a shelf of Curios, and the shop after it. */
function stage(pass: number) {
  const profile = completeProfile();
  const dealt = startRun({ deck: 'vellum', omen: 0, curios: [], traits: true, seed: 'CURIOSA' });
  const fight = startFight({ ...dealt, relics: RELIC_POOL.slice(0, 3), satchel: ['ember-salts'] }, 2);
  const run = { ...fight, enemyHp: 1 };
  const changed = { ...run, hand: fight.hand.map((card, i) => ({ ...card, rank: i % 2 ? 12 as const : card.rank, treatment: TREATMENTS[i], pin: PIN_HEADS[(i + pass) % PIN_HEADS.length] })) };
  const shop = openShop({ ...playCards(run, [run.hand[0].id])!.run, phase: 'playing' }, profile).run;
  const ids = run.hand.slice(0, 5).map((c) => c.id);
  const play = playCards(run, ids)!;
  return {
    run, changed, ids, play, changedPlay: playCards(changed, ids)!, preview: scoreCards(run, play.cards), shop,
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

type Scene = 'deal' | 'flip' | 'score' | 'element' | 'strike' | 'sweep' | 'reveal' | 'gather' | 'shop' | 'pick' | 'buy' | 'open' | 'close' | 'end' | 'apply';
interface Beat { scene: Scene; /** Played with treated cards. */ treated?: boolean; /** Which card is scoring. */ card?: number }

// A plain fight comes first, since that is what a new player meets first.
const HAND: Scene[] = ['deal', 'flip', 'score', 'element', 'strike', 'sweep', 'reveal', 'gather'];
const BEATS: Beat[] = [
  ...HAND.map((scene) => ({ scene })),
  { scene: 'shop' }, { scene: 'pick' }, { scene: 'buy' }, { scene: 'open' }, { scene: 'close' }, { scene: 'end' }, { scene: 'end', card: 1 },
  ...HAND.flatMap((scene): Beat[] => (scene === 'score' ? Array.from({ length: 8 }, (_, card) => ({ scene, treated: true, card })) : [{ scene, treated: true }])),
  ...[0, 1, 2].map((card): Beat => ({ scene: 'apply', treated: true, card })),
];

const frame = () => new Promise<number>((r) => requestAnimationFrame(r));

/** Lets a scene play, and says whether every frame of it was drawn on time. */
async function watch(length: number) {
  const start = await frame();
  let last = start;
  let smooth = true;
  while (last - start < length) {
    const now = await frame();
    if (now - last > 60) smooth = false;
    last = now;
  }
  return smooth;
}

/**
 * The first time an effect is drawn, the graphics driver has to build a program for it, which can hold
 * the picture for a tenth of a second or more. This plays each effect once, unseen, while the title is up,
 * so that never happens in the middle of a hand. It uses the real table and shop, so it can't fall behind.
 */
export function Rehearsal() {
  const running = useSyncExternalStore(onRehearsalChange, isRehearsing);
  const wanted = useSyncExternalStore(onRehearsalChange, isWanted);
  const [begun, setBegun] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setBegun(true), CURTAIN_UP);
    return () => window.clearTimeout(t);
  }, []);
  return running && (begun || wanted) ? <Performance /> : null;
}

function Performance() {
  const [pass, setPass] = useState(0);
  const { run, changed, ids, play, changedPlay, preview, shop: opened, emptied, won } = useMemo(() => stage(pass), [pass]);
  const [{ scene, treated = false, card: scoring = 0, take }, setShown] = useState<Beat & { take: number }>({ ...BEATS[0], take: 0 });
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let stopped = false;
    void (async () => {
      await document.fonts.ready;
      for (let pass = 0; pass < PASSES; pass++) {
        let clean = true;
        setPass(pass);
        for (const beat of BEATS) {
          for (let take = 0; take < TAKES; take++) {
            setShown({ ...beat, take });
            const smooth = await watch(beat.scene === 'apply' || beat.scene === 'end' ? SCENE_MS * 2 : SCENE_MS);
            if (stopped) return;
            sceneOver(smooth);
            if (!isRehearsing()) return;
            if (smooth) break;
            clean = false;
          }
        }
        if (clean) break;
      }
      endRehearsal(true);
    })();
    return () => { stopped = true; };
  }, []);

  useEffect(() => {
    // Something is picked up, which dims the rest, and then bought.
    root.current?.querySelector('.shop-offer.tome')?.setAttribute('aria-pressed', String(scene === 'pick'));
    if (scene !== 'buy') return;
    const find = (what: string) => root.current?.querySelector(what);
    const [purse, relic, seat, jar, slot] = ['.shop-gold', '.shop-offer.curio', '.curio-seat', '.reagent-offer', '.satchel-slot'].map(find);
    for (const goods of ['.tome-cover', '.specimen-card', '.curio-seat-face', '.satchel-slot > *'].map(find)) if (goods && purse) sendTo(goods, purse, SPEED);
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
  const hit = scene === 'strike' || scene === 'sweep';
  const casting: CastingState | null = !onStage ? null : {
    playedCards: cards, origins: {}, scoringIds: ids, held: hand.slice(5),
    broken: treated && scene === 'score' && scoring >= 3 ? { [hand[3].id]: 'crack' } : treated && hit ? { [hand[3].id]: 'shatter' } : {},
    active: scene === 'score' ? acting(hand[scoring]) : null,
    phase: scene === 'strike' || scene === 'sweep' ? scene : scene === 'flip' ? 'enter' : scene === 'score' ? 'scoring' : 'elemental',
    burstDamage: hit ? score.finalDamage : null,
  };

  return (
    <div ref={root} className="game-viewport rehearsal" style={{ '--game-speed': SPEED } as React.CSSProperties} aria-hidden="true" inert>
      <main className={`felt-table is-proportional ${scene === 'close' ? 'is-leaving' : ''}`}>
        <div className="felt-cloth">
          <div className="felt-layer" />
          <div className="felt-layer is-boss" data-cloth="2" key={take}><img className="felt-glow" src={enemy.art} alt="" /></div>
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
            speedScale={SPEED} firstRun={false} newShelf={null} gold={shop.gold} relics={shop.relics} shopRelics={shop.shopRelics}
            shrineOffers={shop.shrineOffers} apothecary={shop.apothecary} specimen={shop.specimen} satchel={shop.satchel}
            rerollCost={shop.rerollCost} pokerLevels={{}} handsPlayed={{}} multScale={rules.multScale} standing={() => null}
            maxCurios={rules.maxCurios} maxSatchel={rules.satchelSize} nextIsBoss={false} bounty={null}
            onBuyRelic={nothing} onBuyShrine={nothing} onBuyReagent={nothing} onBuySpecimen={nothing} onRerollShop={nothing}
            onMoveCurio={nothing} onSellCurio={nothing} onSellReagent={nothing} onNextEncounter={nothing}
          />
        ) : scene === 'end' ? (
          <EndScreen key={`${scoring}-${take}`} rehearsing run={scoring ? { ...won, unlocks: [] } : won} profile={newcomer} enemy={enemy} enemyHp={0}
            onToggleGoal={nothing} onMenu={nothing} onEndless={nothing} onReplay={nothing} onNewRun={nothing} />
        ) : (
          <PokerTable
            rehearsing
            key={`${pass}-${treated}-${scene === 'deal' ? take : 0}`}
            hand={hand} relics={run.relics} selectedIds={scene === 'deal' ? ids : []}
            discardingIds={scene === 'gather' ? ids : []} turnsLeft={2} discardsLeft={2} enemy={enemy}
            enemyBanner={
              <EnemyStage
                enemy={enemy} currentHp={hit ? 0 : enemy.maxHp} casting={onStage} impactDamage={hit ? score.finalDamage : null}
                damageFlashKey={hit ? 1 : 0} screenShake rehearsing speedScale={SPEED} hitScale={SPEED} vanquished={hit} introKey={0}
                menace={0.5} heal={scene === 'gather' ? { amount: 1, key: 1 } : null} onInspect={nothing}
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
        {!treated && scene !== 'end' && scene !== 'deal' && scene !== 'flip' && scene !== 'shop' && scene !== 'pick' && scene !== 'buy' && (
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
        {(scene === 'open' || scene === 'close') && <>
          <dialog open className="guide-dialog deck-cards-dialog is-felt" key={take}>
            <div className="guide-dialog-inner"><div className="guide-body"><div className="deck-row"><span /><div className="deck-row-cards">
              {changed.hand.map((card, i) => (
                <span key={card.id} className={`deck-row-seat ${i % 2 ? 'is-spent' : ''}`}>
                  <span className="p-card is-deck-preview" style={{ ...elementVars(card), '--i': i } as React.CSSProperties}><CardFace card={card} preview /></span>
                </span>
              ))}
            </div></div></div></div>
          </dialog>
          <dialog open className="guide-dialog" key={`paper-${take}`}><div className="guide-header"><span className="guide-title">{enemy.name}</span></div></dialog>
          <div className="curiosa-tooltip is-rich" key={`tip-${take}`}><p>{enemy.name}</p></div>
        </>}
      </main>
    </div>
  );
}
