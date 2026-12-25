import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { sfx } from '../audio';
import { topDialog } from '../dialogs';
import { arriveFrom, FLIGHT_MS, sendTo, swell } from '../flight';
import { prefersReducedMotion } from '../motion';
import { CHARTERS } from '../game/charters';
import { ELEMENTS } from '../game/data';
import { handAtLevel, POKER_HAND_DEFS } from '../game/pokerEngine';
import { PREPARATIONS } from '../game/preparations';
import { type ApothecaryOffer, canApply, REAGENTS, type ReagentId, type Specimen } from '../game/reagents';
import { type Bounty, reagentSellValue, type TomeOffer, WAGER_ELITE_GOLD_BONUS, WAGER_GOLD_BONUS } from '../game/run';
import { TRAITS } from '../game/traits';
import type { CardSpec, ChallengeId, CharterId, DeckId, ElementType, Enemy, EnemyTier, HandKind, PreparationId, Relic } from '../game/types';
import { cardChanges } from '../game/treatments';
import { CardFace } from './CardFace';
import { ElementSvg } from './FantasyArt';
import { cardName, elementVars } from './PlayingCard';
import { CurioShelf } from './CurioShelf';
import { CurioArt } from './CurioArt';
import { ReagentArt } from './ReagentArt';
import { Satchel } from './Satchel';
import { RichEffectText, stripEffectMarkup } from './RichEffectText';
import { Tooltip } from './Tooltip';
import { TooltipText } from './TooltipText';
import './shop.css';

const tomeCovers = import.meta.glob<string>('../assets/tomes/*.webp', {
  eager: true, query: '?url', import: 'default',
});

/** Carried reagents are used during fights. */
const REAGENT_WHEN = 'Use in a fight.';
const NO_ROOM = 'Sell one to make room.';

interface ShopPanelProps {
  speedScale: number;
  deck: DeckId;
  gold: number;
  relics: Relic[];
  shopRelics: (Relic | null)[];
  shrineOffers: TomeOffer[];
  apothecary: ApothecaryOffer[];
  /** A prepared card for sale, some of the time. */
  specimen: Specimen | null;
  /** Act-level permanent Charter offer, if still available this act. */
  shopCharter: CharterId | null;
  /** Boss Trophy Cache Forbidden Preparation offer, if available in this shop. */
  shopPreparation: PreparationId | null;
  /** Owned Curio IDs that are Bound (Omen VI) and cannot be sold. */
  boundCurios: string[];
  /** Shop Curio IDs that are Bound (Omen VI). */
  shopBoundCurios: string[];
  /** Seeded 5-card deck sample for applying a reagent directly in the shop. */
  shopSample: CardSpec[];
  satchel: ReagentId[];
  rerollCost: number;
  /** House Favor Charter: first reroll in this shop is free. */
  freeRerollAvailable: boolean;
  /** The run's hands: their levels, how often each was played, and the deck's Mult. */
  pokerLevels: Partial<Record<HandKind, number>>;
  handsPlayed: Partial<Record<HandKind, number>>;
  multScale: number;
  /** Where a Curio that keeps count stands now. */
  standing: (relic: Relic) => string | null;
  /** Sell value of an owned Curio (accounts for Gilded Egg growth). */
  sellPrice: (relic: Relic) => number;
  maxCurios: number;
  maxSatchel: number;
  /** The tier of the next fight is known; only normal/elite opponents stay hidden. */
  nextTier: EnemyTier;
  /** Elemental resistance clue for the upcoming normal/elite fight, for Raised Stakes. */
  nextResistance?: ElementType;
  /** The upcoming Boss of the next fight's act, telegraphed for preparation. */
  actBoss: Enemy | null;
  /** Whether the upcoming fight has Raised Stakes toggled. */
  wagerNext: boolean;
  /** Active Curator Challenge, if any. */
  challenge?: ChallengeId;
  traitsActive: boolean;
  bounty: Bounty | null;
  /** No run has been finished yet, so nothing has said what a Curio is. */
  firstRun: boolean;
  /** What a shelf that has just opened sells. */
  newShelf: string | null;
  onBuyRelic: (id: string) => void;
  onBuyShrine: (offerId: string) => void;
  onBuyReagent: (offerId: string) => void;
  onBuyCharter: (id: CharterId) => void;
  onUsePreparation: (id: PreparationId) => void;
  onUseShopReagent: (offerId: string, uids: string[]) => void;
  onBuySpecimen: () => void;
  onRerollShop: () => void;
  onToggleWager: () => void;
  onMoveCurio: (id: string, to: number) => void;
  onSellCurio: (id: string) => void;
  onSellReagent: (slot: number) => void;
  onNextEncounter: () => void;
}

/**
 * Counts the purse up from what you walked in with, so the bounty lands as coins arriving. It writes to its own
 * text, so the shop around it doesn't render again on every frame.
 */
function GoldCount({ gold, bounty, purse }: { gold: number; bounty: Bounty | null; purse: RefObject<HTMLDivElement | null> }) {
  const [initial] = useState(bounty?.from ?? gold);
  const shown = useRef(initial);
  const text = useRef<HTMLSpanElement>(null);
  /** The bounty pours once, even if the purse is spent back down to what it held before. */
  const poured = useRef(false);
  useEffect(() => {
    const from = shown.current;
    if (from === gold) return;
    const show = (value: number) => {
      if (value !== shown.current && text.current) text.current.textContent = String(value);
      shown.current = value;
    };
    const paidOut = bounty && !poured.current && from === bounty.from;
    const pour = paidOut ? window.setTimeout(() => {
      poured.current = true;
      sfx.payout();
    }, 330) : 0;
    swell(purse.current, gold > from ? 1.16 : 0.9, paidOut ? 350 : 0);
    if (prefersReducedMotion()) {
      show(gold);
      return () => window.clearTimeout(pour);
    }
    const start = performance.now() + (paidOut ? 350 : 0);
    const duration = 650;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / duration));
      show(Math.round(from + (gold - from) * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(pour);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gold]);
  return <span ref={text}>{initial}</span>;
}

export function ShopPanel({
  speedScale,
  deck,
  gold,
  relics,
  shopRelics,
  shrineOffers,
  apothecary,
  specimen,
  shopCharter,
  shopPreparation,
  boundCurios,
  shopBoundCurios,
  shopSample,
  satchel,
  rerollCost,
  freeRerollAvailable,
  pokerLevels,
  handsPlayed,
  multScale,
  standing,
  sellPrice,
  maxCurios,
  maxSatchel,
  nextTier,
  nextResistance,
  actBoss,
  wagerNext,
  challenge,
  traitsActive,
  bounty,
  firstRun,
  newShelf,
  onBuyRelic,
  onBuyShrine,
  onBuyReagent,
  onBuyCharter,
  onUsePreparation,
  onUseShopReagent,
  onBuySpecimen,
  onRerollShop,
  onToggleWager,
  onMoveCurio,
  onSellCurio,
  onSellReagent,
  onNextEncounter,
}: ShopPanelProps) {
  const nextIsBoss = nextTier === 'boss';
  const slotsFull = relics.length >= maxCurios;
  const [ledgerVisible, setLedgerVisible] = useState(Boolean(bounty));
  const purse = useRef<HTMLDivElement>(null);
  // A shelf that has just opened speaks once, after the bounty has poured and the goods are dealt.
  const [shelfTold, setShelfTold] = useState(false);
  useEffect(() => {
    if (!newShelf) return;
    const telling = window.setTimeout(() => {
      setShelfTold(true);
      sfx.unlock(2);
    }, 1050);
    return () => window.clearTimeout(telling);
  }, [newShelf]);
  useEffect(() => {
    const t = window.setTimeout(() => setLedgerVisible(false), 3200);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!bounty) return;
    const expected = bounty.from + bounty.reward + bounty.unusedPlays + bounty.interest + bounty.mintingBonus + bounty.wagerBonus;
    if (gold !== expected) setLedgerVisible(false);
  }, [gold, bounty]);

  const [selected, setSelected] = useState<string | null>(null);
  /** Applying a shop reagent directly to the 5-card sample instead of packing it in the satchel. */
  const [usingJarId, setUsingJarId] = useState<string | null>(null);
  const [sampleTargets, setSampleTargets] = useState<string[]>([]);
  const shop = useRef<HTMLElement>(null);
  const mouse = useRef(false);
  const focusNextControl = () => {
    if (!document.documentElement.dataset.keyboard) return;
    requestAnimationFrame(() => {
      const next = shop.current?.querySelector<HTMLButtonElement>('.shop-offer:not(:disabled), .shop-footer .is-next');
      next?.focus();
    });
  };
  const selectedButton = useRef<HTMLButtonElement | null>(null);
  const relic = shopRelics.find(item => item?.id === selected);
  const tome = shrineOffers.find(item => item.id === selected && !item.purchased);
  const hand = tome && POKER_HAND_DEFS[tome.patternKey];
  const jar = apothecary.find(item => item.id === selected && !item.purchased);
  // A carried reagent can be looked at here, but it needs a hand of cards to be used.
  const carried = selected?.startsWith('satchel-') ? satchel[Number(selected.slice(8))] : undefined;
  const owned = selected?.startsWith('owned-') ? relics.find((r) => r.id === selected.slice(6)) : undefined;
  const prepared = specimen && specimen.id === selected && !specimen.purchased ? specimen : undefined;
  const charterDef = shopCharter && selected === `charter-${shopCharter}` ? CHARTERS[shopCharter] : undefined;
  const shopCharterDef = shopCharter ? CHARTERS[shopCharter] : null;
  const prepDef = shopPreparation && selected === `prep-${shopPreparation}` ? PREPARATIONS[shopPreparation] : undefined;
  const shopPrepDef = shopPreparation ? PREPARATIONS[shopPreparation] : null;
  const ownedBound = Boolean(owned && boundCurios.includes(owned.id));
  const relicBound = Boolean(relic && shopBoundCurios.includes(relic.id));
  /** The card for sale as the deck would hold it. It has no uid until it is bought. */
  const specimenCard = specimen && { ...specimen.card, uid: '' };
  const specimenName = specimenCard ? cardName(specimenCard) : '';
  const specimenRule = specimenCard ? cardChanges(specimenCard, undefined, relics.some((r) => r.id === 'glaziers-kiln')).map((c) => c.rule).join(' ') : '';
  const effectOf = (item: Relic) => [item.description, standing(item)].filter(Boolean).join(' ');
  const teaches = (kind: HandKind) => {
    const level = pokerLevels[kind] ?? 1;
    const [from, to] = [handAtLevel(kind, level, multScale), handAtLevel(kind, level + 1, multScale)];
    return `{b:+${to.power - from.power} Dmg} and {r:+${to.mult - from.mult} Mult} for ${POKER_HAND_DEFS[kind].name} this run.`;
  };
  /** Studying is a bet on a hand, so it says how the run has treated that hand so far. */
  const studied = (kind: HandKind) => {
    const times = handsPlayed[kind] ?? 0;
    return `Takes it to level ${(pokerLevels[kind] ?? 1) + 1}. ${times ? `Played ${times === 1 ? 'once' : `${times} times`} so far.` : 'Not played yet.'}`;
  };
  const offer = relic ?? tome ?? jar ?? prepared ?? charterDef ?? prepDef;
  const fullOf = relic && slotsFull ? 'Curios' : jar && satchel.length >= maxSatchel ? 'Satchel' : null;

  const inspect = (id: string, button: HTMLButtonElement) => {
    selectedButton.current = button;
    sfx.goods(selected !== id);
    setSelected(selected === id ? null : id);
    setUsingJarId(null);
    setSampleTargets([]);
    setLedgerVisible(false);
  };
  const putDown = () => {
    if (!selected && !usingJarId) return;
    sfx.goods(false);
    setSelected(null);
    setUsingJarId(null);
    setSampleTargets([]);
  };

  const activeJar = usingJarId ? apothecary.find((o) => o.id === usingJarId && !o.purchased) : undefined;
  const activeReagent = activeJar ? REAGENTS[activeJar.reagent] : undefined;
  const toggleSampleCard = (uid: string) => {
    if (!activeReagent) return;
    sfx.cardSelect(!sampleTargets.includes(uid));
    setSampleTargets((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid)
        : prev.length < activeReagent.targets ? [...prev, uid] : prev
    );
  };
  const canConfirmSample = Boolean(
    activeJar && activeReagent && gold >= activeJar.cost && sampleTargets.length >= (activeReagent.needs ?? 1)
  );
  const confirmSampleReagent = () => {
    if (!activeJar || !canConfirmSample) return;
    onUseShopReagent(activeJar.id, sampleTargets);
    setUsingJarId(null);
    setSampleTargets([]);
    setSelected(null);
    focusNextControl();
  };

  // What you buy travels from the shelf to its place among your things.
  const bought = useRef<{ from: DOMRect; seat: string; land: () => void } | null>(null);
  const landings = useRef<number[]>([]);
  const later = (act: () => void) => { landings.current.push(window.setTimeout(act, FLIGHT_MS * speedScale)); };
  useEffect(() => () => landings.current.forEach((t) => window.clearTimeout(t)), []);
  useLayoutEffect(() => {
    const purchase = bought.current;
    bought.current = null;
    const seat = purchase && shop.current?.querySelector(purchase.seat);
    if (!purchase || !seat) return;
    arriveFrom(seat, purchase.from, speedScale);
    later(purchase.land);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [relics.length, satchel.length]);

  useEffect(() => {
    if (!selected) return;
    const dismiss = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || topDialog()) return;
      // Spent here, so it doesn't pause the run as well.
      e.preventDefault();
      sfx.goods(false);
      setSelected(null);
      selectedButton.current?.focus({ preventScroll: true });
    };
    window.addEventListener('keydown', dismiss);
    return () => window.removeEventListener('keydown', dismiss);
  }, [selected]);

  const purchase = () => {
    const goods = shop.current?.querySelector('.shop-offer[aria-pressed=true]');
    const from = goods?.getBoundingClientRect();
    if (from && relic) {
      bought.current = { from, seat: `[data-curio="${relic.id}"]`, land: () => sfx.goods(false) };
    } else if (from && jar) {
      bought.current = { from, seat: `.satchel-slot:nth-child(${satchel.length + 1})`, land: () => sfx.glass() };
    } else if (goods && prepared) {
      // A specimen joins the deck, and what a Tome teaches is kept in the book of hands.
      const pile = document.querySelector('[data-deck-pile] .deck-pile-stack');
      sendTo(goods.querySelector('.specimen-card') ?? goods, pile, speedScale);
      later(() => {
        sfx.cardSelect(false);
        swell(pile);
      });
    } else if (goods && tome) {
      const book = document.querySelector('[data-hands-book]');
      sendTo(goods.querySelector('.tome-cover') ?? goods, book, speedScale);
      later(() => {
        sfx.bookShut();
        swell(book, 1.3);
      });
    }
    if (relic) onBuyRelic(relic.id);
    if (tome) onBuyShrine(tome.id);
    if (jar) onBuyReagent(jar.id);
    if (prepared) onBuySpecimen();
    if (charterDef) onBuyCharter(charterDef.id);
    if (prepDef) onUsePreparation(prepDef.id);
    setSelected(null);
    focusNextControl();
  };

  const sell = (goods: Element | null | undefined, take: () => void) => {
    if (goods) sendTo(goods, purse.current, speedScale);
    take();
    setSelected(null);
    focusNextControl();
  };

  const putDownButton = (
    <button type="button" className="icon-close-btn" aria-label="Cancel inspection" onClick={() => {
      putDown();
      selectedButton.current?.focus();
    }}>
      <X size={18} />
    </button>
  );

  // Goods are dealt out in turn, once the bounty has had its moment. A reroll deals them all again.
  const [opened] = useState({ rerollCost, pause: bounty ? 380 : 0 });
  const dealt = (order: number) => ({
    '--deal-delay': `${order * 45 + (rerollCost === opened.rerollCost ? opened.pause : 0)}ms`,
  }) as React.CSSProperties;

  return (
    <section ref={shop} className="shop-felt" aria-labelledby="shop-title"
      onPointerDown={event => { mouse.current = event.pointerType === 'mouse'; }}
      onClick={event => {
        if (!(event.target as Element).closest('button, .shop-detail')) putDown();
      }}
      onContextMenu={event => {
        if (!mouse.current) return;
        event.preventDefault();
        putDown();
      }}>
      <div className="shop-carried">
        <CurioShelf
          relics={relics}
          boundIds={boundCurios}
          selectedId={owned?.id}
          standing={standing}
          seats={maxCurios}
          onMove={onMoveCurio}
          onSelect={(id, button) => inspect(`owned-${id}`, button)}
        />
        <Satchel
          reagents={satchel}
          active={carried ? Number(selected!.slice(8)) : null}
          preferredPlacement="top"
          seats={apothecary.length ? maxSatchel : 0}
          onPick={(slot) => {
            selectedButton.current = shop.current?.querySelectorAll<HTMLButtonElement>('.satchel-slot')[slot] ?? null;
            sfx.goods(selected !== `satchel-${slot}`);
            setSelected(selected === `satchel-${slot}` ? null : `satchel-${slot}`);
            setLedgerVisible(false);
          }}
        />
      </div>
      <header className="shop-header">
        <h1 className="shop-heading" id="shop-title">Curio Shop</h1>
        <div ref={purse} className="shop-gold" aria-label={`Gold balance: $${gold}`}>
          $<GoldCount gold={gold} bounty={bounty} purse={purse} />
        </div>
        {bounty && (
          <div className={`shop-bounty meta-strip ${ledgerVisible ? 'is-visible' : ''}`} aria-hidden={!ledgerVisible}>
            <span>+${bounty.reward} bounty</span>
            {bounty.unusedPlays > 0 && (
              <span>
                +${bounty.unusedPlays} for {bounty.unusedPlays === 1 ? 'an unused play' : `${bounty.unusedPlays} unused plays`}
              </span>
            )}
            {bounty.interest > 0 && <span>+${bounty.interest} interest</span>}
            {bounty.mintingBonus > 0 && <span>+${bounty.mintingBonus} Minting Die</span>}
            {bounty.wagerBonus > 0 && <span>+${bounty.wagerBonus} Raised Stakes</span>}
          </div>
        )}
        {actBoss && (
          <div className="shop-boss-forecast" aria-label={`Upcoming boss: ${actBoss.name}`}>
            <span>{nextIsBoss ? 'Next boss' : 'Act boss'}</span>
            <span className="shop-boss-name">{actBoss.name}</span>
            <span className="shop-boss-affinity" style={{ color: ELEMENTS[actBoss.weakness].color }}>
              <ElementSvg element={actBoss.weakness} size={13} /> Weak to {ELEMENTS[actBoss.weakness].name}
            </span>
            <span className="shop-boss-affinity" style={{ color: ELEMENTS[actBoss.resistance].color }}>
              <ElementSvg element={actBoss.resistance} size={13} /> Resists {ELEMENTS[actBoss.resistance].name}
            </span>
            {actBoss.traits.length > 0 && (
              <Tooltip
                triggerMode="hover"
                preferred="bottom"
                content={
                  <TooltipText
                    title={actBoss.name}
                    rule={actBoss.traits.map((t) => `${TRAITS[t].name}: ${TRAITS[t].rule(actBoss)}`).join(' ')}
                  />
                }
              >
                <span className="shop-boss-traits" tabIndex={0}>
                  {actBoss.traits.map((t) => TRAITS[t].name).join(', ')}
                </span>
              </Tooltip>
            )}
          </div>
        )}
      </header>

      <div className="shop-display">
        <div className="curio-row" role="group" aria-label="Curios for sale">
          {shopRelics.map((item, i) => {
            if (!item) return <div key={i} className="curio vacant" aria-hidden="true" />;
            const isBound = shopBoundCurios.includes(item.id);
            return (
              <Tooltip
                key={`${rerollCost}-${item.id}`}
                triggerMode="hover"
                preferred="top"
                disabled={selected === item.id}
                content={
                  <TooltipText
                    title={item.name}
                    rarity={item.rarity}
                    rule={[effectOf(item), isBound ? 'Bound: cannot be sold once bought.' : null].filter(Boolean).join(' ')}
                  />
                }
              >
                <button type="button" className={`shop-offer curio ${isBound ? 'is-bound' : ''}`}
                  style={{ '--accent': item.accent, ...dealt(i) } as React.CSSProperties}
                  aria-label={`Inspect ${item.name}, $${item.cost}${isBound ? ', Bound' : ''}`}
                  aria-pressed={selected === item.id}
                  data-short={gold < item.cost || undefined}
                  onClick={event => inspect(item.id, event.currentTarget)}>
                  <CurioArt relic={item} />
                  {isBound && <span className="offer-bound">Bound</span>}
                  <span className="offer-price">${item.cost}</span>
                </button>
              </Tooltip>
            );
          })}
          {shopRelics.every(item => !item) && <span className="shelf-empty">Sold out</span>}
        </div>
        <div className="goods-row" data-crowded={shrineOffers.length > 2 || apothecary.length > 2 || Boolean(shopCharterDef) || Boolean(shopPrepDef) || undefined}>
        {shrineOffers.length > 0 && <div className="tome-row" role="group" aria-label="Tomes for sale">
          {shrineOffers.map((item, i) => {
            const def = POKER_HAND_DEFS[item.patternKey];
            const name = def.name;
            const cover = tomeCovers[`../assets/tomes/${item.patternKey}.webp`];
            return (
              <Tooltip
                key={`${rerollCost}-${item.id}`}
                triggerMode="hover"
                preferred="top"
                disabled={item.purchased || selected === item.id}
                content={<TooltipText title={`Tome of ${name}`} rule={teaches(item.patternKey)} />}
              >
                <button type="button" className="shop-offer tome" style={dealt(shopRelics.length + i)}
                  aria-label={item.purchased ? `Studied ${name}` : `Inspect Tome of ${name}, $${item.cost}`}
                  disabled={item.purchased} aria-pressed={selected === item.id}
                  data-short={gold < item.cost || undefined}
                  onClick={event => inspect(item.id, event.currentTarget)}>
                  {cover && <img className="tome-cover" src={cover} alt="" decoding="sync" draggable={false} />}
                  <span className="tome-label">Tome of</span>
                  <span className="offer-title">{name}</span>
                  <span className="offer-price">{item.purchased ? 'Studied' : `$${item.cost}`}</span>
                </button>
              </Tooltip>
            );
          })}
        </div>}
        {apothecary.length > 0 && <div className="reagent-row" role="group" aria-label="The Apothecary">
          {apothecary.map((item, i) => {
            const reagentInfo = REAGENTS[item.reagent];
            const { name } = reagentInfo;
            return (
              <Tooltip
                key={`${rerollCost}-${item.id}`}
                triggerMode="hover"
                preferred="top"
                disabled={item.purchased || selected === item.id}
                content={<TooltipText title={name} rule={reagentInfo.rule} />}
              >
                <button type="button" className="shop-offer reagent-offer" style={dealt(shopRelics.length + shrineOffers.length + i)}
                  aria-label={item.purchased ? `${name}, bought` : `Inspect ${name}, $${item.cost}`}
                  disabled={item.purchased} aria-pressed={selected === item.id}
                  data-short={gold < item.cost || undefined}
                  onClick={event => inspect(item.id, event.currentTarget)}>
                  <ReagentArt id={item.reagent} />
                  <span className="offer-price">{item.purchased ? 'Bought' : `$${item.cost}`}</span>
                </button>
              </Tooltip>
            );
          })}
          {specimen && (
            <Tooltip
              key={`${rerollCost}-${specimen.id}`}
              triggerMode="hover"
              preferred="top"
              disabled={specimen.purchased || selected === specimen.id}
              content={<TooltipText title={specimenName} rule={`Joins your deck. ${specimenRule}`} />}
            >
              <button type="button" className="shop-offer reagent-offer is-specimen" style={dealt(shopRelics.length + shrineOffers.length + apothecary.length)}
                aria-label={specimen.purchased ? `${specimenName}, bought` : `Inspect ${specimenName}, $${specimen.cost}`}
                disabled={specimen.purchased} aria-pressed={selected === specimen.id}
                data-short={gold < specimen.cost || undefined}
                onClick={event => inspect(specimen.id, event.currentTarget)}>
                <span className="p-card specimen-card" style={elementVars(specimen.card)} aria-hidden="true"><CardFace card={specimenCard!} preview /></span>
                <span className="offer-price">{specimen.purchased ? 'Bought' : `$${specimen.cost}`}</span>
              </button>
            </Tooltip>
          )}
        </div>}
        {shopCharterDef && (
          <div className="charter-row" role="group" aria-label="Act Charter">
            <Tooltip
              key={shopCharterDef.id}
              triggerMode="hover"
              preferred="top"
              disabled={selected === `charter-${shopCharterDef.id}`}
              content={<TooltipText title={shopCharterDef.name} rule={shopCharterDef.rule} />}
            >
              <button
                type="button"
                className="shop-offer charter"
                style={dealt(shopRelics.length + shrineOffers.length + apothecary.length + (specimen ? 1 : 0))}
                aria-label={`Inspect Charter ${shopCharterDef.name}, $${shopCharterDef.cost}`}
                aria-pressed={selected === `charter-${shopCharterDef.id}`}
                data-short={gold < shopCharterDef.cost || undefined}
                onClick={(event) => inspect(`charter-${shopCharterDef.id}`, event.currentTarget)}
              >
                <span className="charter-label">Charter</span>
                <span className="offer-title">{shopCharterDef.name}</span>
                <span className="offer-price">${shopCharterDef.cost}</span>
              </button>
            </Tooltip>
          </div>
        )}
        {shopPrepDef && (
          <div className="charter-row" role="group" aria-label="Forbidden Preparation">
            <Tooltip
              key={shopPrepDef.id}
              triggerMode="hover"
              preferred="top"
              disabled={selected === `prep-${shopPrepDef.id}`}
              content={<TooltipText title={shopPrepDef.name} rule={shopPrepDef.rule} />}
            >
              <button
                type="button"
                className="shop-offer charter is-forbidden"
                style={dealt(shopRelics.length + shrineOffers.length + apothecary.length + (specimen ? 1 : 0) + (shopCharterDef ? 1 : 0))}
                aria-label={`Inspect Forbidden Preparation ${shopPrepDef.name}`}
                aria-pressed={selected === `prep-${shopPrepDef.id}`}
                onClick={(event) => inspect(`prep-${shopPrepDef.id}`, event.currentTarget)}
              >
                <span className="charter-label">Forbidden</span>
                <span className="offer-title">{shopPrepDef.name}</span>
                <span className="offer-price">Free</span>
              </button>
            </Tooltip>
          </div>
        )}
        </div>
      </div>

      <footer className="shop-footer">
        <div className="sr-only" role="status" aria-live="polite">
          {stripEffectMarkup(
            carried
              ? `${REAGENTS[carried].name}. ${REAGENTS[carried].rule} ${REAGENT_WHEN}`
              : owned ? `${owned.name}, ${owned.rarity}. ${effectOf(owned)}`
              : relic ? `${relic.name}, ${relic.rarity}. ${effectOf(relic)}${slotsFull ? ` ${NO_ROOM}` : ''}`
              : jar ? `${REAGENTS[jar.reagent].name}. ${REAGENTS[jar.reagent].rule}${fullOf ? ` ${NO_ROOM}` : ''}`
              : prepared ? `${specimenName} joins your deck. ${specimenRule}`
              : charterDef ? `Charter: ${charterDef.name}. ${charterDef.rule}`
              : prepDef ? `Forbidden Preparation: ${prepDef.name}. ${prepDef.rule}`
              : hand ? `Tome of ${hand.name}: ${teaches(hand.key)} ${studied(hand.key)}`
              : ''
          )}
        </div>
        {activeJar && activeReagent ? (
          <div className="shop-detail shop-sample-picker" key={`sample-${activeJar.id}`}>
            <div className="shop-sample-cards" role="group" aria-label={`Choose cards for ${activeReagent.name}`}>
              {shopSample.map((card) => {
                const eligible = canApply(activeReagent, card, deck);
                const picked = sampleTargets.includes(card.uid);
                return (
                  <button
                    key={card.uid}
                    type="button"
                    className="shop-sample-btn"
                    disabled={!eligible}
                    aria-pressed={picked}
                    aria-label={cardName(card)}
                    onClick={() => toggleSampleCard(card.uid)}
                  >
                    <span className="p-card shop-sample-card" style={elementVars(card)} aria-hidden="true">
                      <CardFace card={card} preview />
                    </span>
                  </button>
                );
              })}
            </div>
            {activeReagent.effect.kind === 'distil' && sampleTargets.length === 2 && (() => {
              const fromCard = shopSample.find((c) => c.uid === sampleTargets[0]);
              const toCard = shopSample.find((c) => c.uid === sampleTargets[1]);
              return fromCard && toCard ? (
                <span className="shop-detail-when">{cardName(fromCard)} becomes {cardName(toCard)}.</span>
              ) : null;
            })()}
            <div className="shop-actions">
              <button
                type="button"
                className={`arcade-btn ${canConfirmSample ? 'is-next' : 'shop-action-btn'}`}
                disabled={!canConfirmSample}
                onClick={confirmSampleReagent}
              >
                {activeReagent.verb} ${activeJar.cost}
              </button>
              {putDownButton}
            </div>
          </div>
        ) : carried ? (
          <div className="shop-detail" key={selected}>
            <div>
              <strong className="shop-detail-name">{REAGENTS[carried].name}</strong>
              <span className="shop-detail-rule"><RichEffectText text={REAGENTS[carried].rule} /></span>
              <span className="shop-detail-when">{REAGENT_WHEN}</span>
            </div>
            <div className="shop-actions">
              <button className="shop-action-btn arcade-btn" type="button" onClick={() => {
                const slot = Number(selected!.slice(8));
                const jarSold = shop.current?.querySelectorAll('.satchel-slot')[slot]?.firstElementChild;
                sell(jarSold, () => onSellReagent(slot));
              }}>Sell ${reagentSellValue(carried)}</button>
              {putDownButton}
            </div>
          </div>
        ) : owned ? (
          <div className="shop-detail" key={selected}>
            <div>
              <strong className="shop-detail-name">{owned.name}</strong>{' '}
              <span className={`rarity-pill rarity-${owned.rarity}`}>{owned.rarity}</span>
              <span className="shop-detail-rule"><RichEffectText text={effectOf(owned)} /></span>
              {ownedBound && <span className="shop-detail-when">Bound: cannot be sold.</span>}
            </div>
            <div className="shop-actions">
              <button className="shop-action-btn arcade-btn" type="button" disabled={ownedBound} onClick={() => {
                const seat = shop.current?.querySelector(`[data-curio="${owned.id}"] .curio-seat-face`);
                sell(seat, () => onSellCurio(owned.id));
              }}>{ownedBound ? 'Bound' : `Sell $${sellPrice(owned)}`}</button>
              {putDownButton}
            </div>
          </div>
        ) : offer ? (
          <div className="shop-detail" key={selected}>
            <div>
              <strong className="shop-detail-name">
                {relic ? relic.name : jar ? REAGENTS[jar.reagent].name : prepared ? specimenName : charterDef ? charterDef.name : prepDef ? prepDef.name : `Tome of ${hand!.name}`}
              </strong>{' '}
              {relic && <span className={`rarity-pill rarity-${relic.rarity}`}>{relic.rarity}</span>}
              {relic && <span className="shop-detail-rule"><RichEffectText text={effectOf(relic)} /></span>}
              {relic && relicBound && <span className="shop-detail-when">Bound: cannot be sold once bought.</span>}
              {relic && slotsFull && <span className="shop-detail-when">{NO_ROOM}</span>}
              {jar && <span className="shop-detail-rule"><RichEffectText text={REAGENTS[jar.reagent].rule} /></span>}
              {jar && fullOf && <span className="shop-detail-when">{NO_ROOM}</span>}
              {prepared && <span className="shop-detail-rule"><RichEffectText text={`Joins your deck. ${specimenRule}`} /></span>}
              {charterDef && <span className="shop-detail-rule"><RichEffectText text={charterDef.rule} /></span>}
              {charterDef && <span className="shop-detail-when">Lasts the rest of the run.</span>}
              {prepDef && <span className="shop-detail-rule"><RichEffectText text={prepDef.rule} /></span>}
              {prepDef && <span className="shop-detail-when">Boss Trophy Cache bargain. Applied immediately.</span>}
              {hand && <span className="shop-detail-rule"><RichEffectText text={teaches(hand.key)} /></span>}
              {hand && <span className="shop-detail-when">{studied(hand.key)}</span>}
            </div>
            <div className="shop-actions">
              <button className={`arcade-btn ${fullOf || gold < offer.cost ? 'shop-action-btn' : 'is-next'}`} type="button"
                disabled={Boolean(fullOf) || gold < offer.cost} onClick={purchase}>
                {fullOf ? `${fullOf} full` : gold < offer.cost ? `Need $${offer.cost - gold} more` : prepDef ? 'Accept' : `${tome ? 'Study' : charterDef ? 'Claim' : 'Buy'} $${offer.cost}`}
              </button>
              {jar && shopSample.length > 0 && (
                <button
                  type="button"
                  className="arcade-btn shop-action-btn"
                  disabled={gold < jar.cost}
                  onClick={() => {
                    sfx.jar(true);
                    setUsingJarId(jar.id);
                    setSampleTargets([]);
                  }}
                >
                  Use here ${jar.cost}
                </button>
              )}
              {putDownButton}
            </div>
          </div>
        ) : (
          <>
          {newShelf ? <p className={`shop-detail-when shop-new-shelf ${shelfTold ? 'is-told' : ''}`}>{newShelf}</p> : firstRun && relics.length === 0 && shopRelics.some((item) => item && item.cost <= gold) && (
            <p className="shop-detail-when">Select a Curio to inspect.</p>
          )}
          <div className="shop-actions">
            <button type="button" className="arcade-btn is-reroll"
              disabled={!freeRerollAvailable && gold < rerollCost} onClick={onRerollShop}>
              {freeRerollAvailable ? 'Reroll Free' : `Reroll $${rerollCost}`}
            </button>
            {(nextTier === 'normal' || nextTier === 'elite') && (
              <Tooltip
                triggerMode="hover"
                preferred="top"
                content={
                  <TooltipText
                    title="Raise the Stakes"
                    rule={
                      `${nextResistance ? `Next opponent resists ${ELEMENTS[nextResistance].name}. ` : ''}` +
                      (nextTier === 'elite'
                        ? `Gains 35% more health${traitsActive ? ' and an extra trait' : ''}. Win for +$${WAGER_ELITE_GOLD_BONUS} and a pinned Specimen.`
                        : `Gains 40% more health${traitsActive ? ' and an extra trait' : ''}. Win for +$${WAGER_GOLD_BONUS} and a Specimen.`)
                    }
                  />
                }
              >
                <button
                  type="button"
                  className="arcade-btn is-reroll shop-wager-btn"
                  aria-pressed={wagerNext || challenge === 'all-in'}
                  disabled={challenge === 'all-in'}
                  onClick={onToggleWager}
                >
                  {wagerNext || challenge === 'all-in' ? 'Stakes Raised' : 'Raise Stakes'}
                </button>
              </Tooltip>
            )}
            <button type="button" className="arcade-btn is-next" onClick={onNextEncounter}>
              {nextIsBoss ? 'Face the Boss' : 'Next Fight'}
            </button>
          </div>
          </>
        )}
      </footer>
    </section>
  );
}
