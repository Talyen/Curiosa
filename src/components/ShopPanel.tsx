import { createPortal } from 'react-dom';
import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import { topDialog } from '../dialogs';
import { arriveFrom, FLIGHT_MS, pourCoins, sendTo, sweepLater, swell } from '../flight';
import { prefersReducedMotion } from '../motion';
import { CHARTERS } from '../game/charters';
import { ELEMENTS } from '../game/data';
import { curioRule, FINISHES, slotsUsed } from '../game/finishes';
import { handAtLevel, POKER_HAND_DEFS, raisedNames } from '../game/pokerEngine';
import { type ApothecaryOffer, canApply, REAGENTS, type ReagentEffect, type ReagentId, type Specimen } from '../game/reagents';
import { type Bounty, type Crate, stakesGold, isCrateOpen, reagentSellValue, type TomeOffer } from '../game/run';
import { actName } from '../game/rules';
import { affinityRates, TRAITS } from '../game/traits';
import type { CardSpec, CharterId, DeckId, Enemy, EnemyTier, HandKind, Relic } from '../game/types';
import { cardChanges } from '../game/treatments';
import { CardFace } from './CardFace';
import { ElementSvg } from './FantasyArt';
import { cardName, elementVars } from './PlayingCard';
import { CurioShelf } from './CurioShelf';
import { CurioArt } from './CurioArt';
import { OpponentChoice } from './OpponentChoice';
import { ReagentArt } from './ReagentArt';
import { Satchel } from './Satchel';
import { RichEffectText, stripEffectMarkup } from './RichEffectText';
import { Tooltip } from './Tooltip';
import { CharterArt, CrateArt } from './ShopArt';
import { TooltipText } from './TooltipText';
import './shop.css';

const tomeCovers = import.meta.glob<string>('../assets/tomes/*.webp', {
  eager: true, query: '?url', import: 'default',
});
const tomeCoverOf = (kind: HandKind) => tomeCovers[`../assets/tomes/${kind}.webp`];

/** A long word may break at its joint, so it stays on a small paper. */
const breakable = (name: string) => name.replace(/\bTrans(?=[a-z]{6})/g, 'Trans\u00AD');

interface ShopPanelProps {
  /** Where the purse is shown beside the act, as it is in a fight. */
  purseSeat: HTMLElement | null;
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
  /** A sealed crate, or what was in it once it is open. */
  crate: Crate | null;
  /** What missing the next fight would bring, in words, and what the last one missed did. */
  skipFor: string | null;
  skipped: string | null;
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
  /** The two opponents the next fight could be against, and which is chosen. A boss is never a choice. */
  opponents: [Enemy, Enemy] | null;
  rivalChosen: boolean;
  /** The upcoming Boss of the next fight's act, telegraphed for preparation. */
  actBoss: Enemy | null;
  /** The fifth Omen doubles what a resisted card costs in the fights ahead. */
  bitterResistance?: boolean;
  bounty: Bounty | null;
  /** No run has been finished yet, so nothing has said what a Curio is. */
  firstRun: boolean;
  /** What a shelf that has just opened sells. */
  newShelf: string | null;
  /** Whether any pin reagent is unlocked, so Raised Stakes Elites actually stock pinned Specimens. */
  pinsUnlocked?: boolean;
  onBuyRelic: (id: string) => void;
  onBuyShrine: (offerId: string) => void;
  onBuyReagent: (offerId: string) => void;
  onBuyCharter: (id: CharterId) => void;
  onOpenCrate: () => void;
  onLeaveCrate: () => void;
  onSkip: () => void;
  onUseShopReagent: (offerId: string, uids: string[], effect: ReagentEffect) => void;
  onBuySpecimen: () => void;
  onRerollShop: () => void;
  onChooseRival: (chosen: boolean) => void;
  onMoveCurio: (id: string, to: number) => void;
  onSellCurio: (id: string) => void;
  onSellReagent: (slot: number) => void;
  /** Gives up something carried for something on sale, when there is no room for both. */
  onTradeCurio: (giveId: string, id: string) => void;
  onTradeReagent: (slot: number, offerId: string) => void;
  onNextEncounter: () => void;
}

/**
 * Counts the purse up from what you walked in with, so the bounty lands as coins arriving. It writes to its own
 * text, so the shop around it doesn't render again on every frame.
 */
function GoldCount({ gold, bounty, purse }: { gold: number; bounty: Bounty | null; purse: RefObject<HTMLElement | null> }) {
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
    if (paidOut) pourCoins(purse.current, gold - from);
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
  purseSeat,
  speedScale,
  deck,
  gold,
  relics,
  shopRelics: onShelf,
  shrineOffers,
  apothecary,
  specimen,
  shopCharter,
  crate,
  skipFor,
  skipped,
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
  opponents,
  rivalChosen,
  actBoss,
  bitterResistance = false,
  bounty,
  firstRun,
  newShelf,
  pinsUnlocked,
  onBuyRelic,
  onBuyShrine,
  onBuyReagent,
  onBuyCharter,
  onOpenCrate,
  onLeaveCrate,
  onSkip,
  onUseShopReagent,
  onBuySpecimen,
  onRerollShop,
  onChooseRival,
  onMoveCurio,
  onSellCurio,
  onSellReagent,
  onTradeCurio,
  onTradeReagent,
  onNextEncounter,
}: ShopPanelProps) {
  const nextIsBoss = nextTier === 'boss';
  /** An open crate takes the place of the shop's own Curios until one is taken or all are left. */
  const crateOpen = isCrateOpen(crate);
  const unpacked = crate?.items ?? null;
  const unpackedReagents = crate?.reagents ?? null;
  const unpackedTomes = crate?.tomes ?? null;
  const shopRelics: (Relic | null)[] = unpacked ?? onShelf;
  const slotsFull = slotsUsed(relics) >= maxCurios;
  const [ledgerVisible, setLedgerVisible] = useState(Boolean(bounty));
  const purse = useRef<HTMLSpanElement>(null);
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
  // What a missed fight brought is said where the bounty would have been.
  useEffect(() => {
    if (!skipped) return;
    setLedgerVisible(true);
    const t = window.setTimeout(() => setLedgerVisible(false), 4500);
    return () => window.clearTimeout(t);
  }, [skipped]);

  const [selected, setSelected] = useState<string | null>(null);
  /** Applying a shop reagent directly to the 5-card sample instead of packing it in the satchel. */
  const [usingJarId, setUsingJarId] = useState<string | null>(null);
  const [sampleTargets, setSampleTargets] = useState<string[]>([]);
  /** What would be given up for the thing picked up: a Curio's place on the shelf, or a satchel slot. */
  const [giving, setGiving] = useState<number | null>(null);
  const shop = useRef<HTMLElement>(null);
  const mouse = useRef(false);
  const focusNextControl = () => {
    if (!document.documentElement.dataset.keyboard) return;
    requestAnimationFrame(() => {
      const next = shop.current?.querySelector<HTMLButtonElement>('.shop-offer:not(:disabled), .shop-next');
      next?.focus();
    });
  };
  const selectedButton = useRef<HTMLButtonElement | null>(null);
  const relic = shopRelics.find(item => item?.id === selected);
  const crateTomeIdx = unpackedTomes && selected?.startsWith('crate-tome-') ? Number(selected.slice(11)) : -1;
  const crateTomeKey = crateTomeIdx >= 0 ? unpackedTomes?.[crateTomeIdx] : undefined;
  const tome: TomeOffer | undefined = crateTomeKey
    ? { id: selected!, patternKey: crateTomeKey, cost: 0, purchased: false }
    : shrineOffers.find(item => item.id === selected && !item.purchased);
  const hand = tome && POKER_HAND_DEFS[tome.patternKey];
  const crateReagentIdx = unpackedReagents && selected?.startsWith('crate-reagent-') ? Number(selected.slice(14)) : -1;
  const crateReagentId = crateReagentIdx >= 0 ? unpackedReagents?.[crateReagentIdx] : undefined;
  const jar: ApothecaryOffer | undefined = crateReagentId
    ? { id: selected!, reagent: crateReagentId, cost: 0, purchased: false }
    : apothecary.find(item => item.id === selected && !item.purchased);
  // A carried reagent can be looked at here, but it needs a hand of cards to be used.
  const carried = selected?.startsWith('satchel-') ? satchel[Number(selected.slice(8))] : undefined;
  const owned = selected?.startsWith('owned-') ? relics.find((r) => r.id === selected.slice(6)) : undefined;
  const prepared = specimen && specimen.id === selected && !specimen.purchased ? specimen : undefined;
  const charterDef = shopCharter && selected === `charter-${shopCharter}` ? CHARTERS[shopCharter] : undefined;
  const shopCharterDef = shopCharter ? CHARTERS[shopCharter] : null;
  const box = crate && !crateOpen && selected === 'crate' ? crate : undefined;
  const crateKind = crate?.kind ?? 'curio';
  const crateLabel = crateKind === 'apothecary' ? 'Apothecary Crate' : crateKind === 'tome' ? 'Tome Crate' : 'Sealed Crate';
  const crateRule = crateKind === 'apothecary'
    ? '3 Reagents. Pick 1.'
    : crateKind === 'tome'
      ? '3 Tomes. Pick 1.'
      : '3 Curios. Pick 1.';
  const crateNote = crateKind === 'curio' && 'More often rare or finished.';
  const ownedBound = Boolean(owned && boundCurios.includes(owned.id));
  const relicBound = Boolean(relic && shopBoundCurios.includes(relic.id));
  /** The card for sale as the deck would hold it. It has no uid until it is bought. */
  const specimenCard = specimen && { ...specimen.card, uid: '' };
  const specimenName = specimenCard ? cardName(specimenCard) : '';
  const specimenRule = specimenCard ? cardChanges(specimenCard, undefined, relics.some((r) => r.id === 'glaziers-kiln')).map((c) => c.rule).join(' ') : '';
  const effectOf = (item: Relic) => [curioRule(item), standing(item)].filter(Boolean).join(' ');
  const teaches = (kind: HandKind) => {
    const level = pokerLevels[kind] ?? 1;
    const [from, to] = [handAtLevel(kind, level, multScale), handAtLevel(kind, level + 1, multScale)];
    return `{b:+${to.power - from.power} Power} {r:+${to.mult - from.mult} Mult} (${POKER_HAND_DEFS[kind].name}).`;
  };
  /** Studying is a bet on a hand, so it says how the run has treated that hand so far. */
  const studied = (kind: HandKind) => {
    const times = handsPlayed[kind] ?? 0;
    return `To level ${(pokerLevels[kind] ?? 1) + 1}. ${times ? `Played ${times === 1 ? 'once' : `${times} times`}.` : 'Not played yet.'}`;
  };
  const alsoRaised = tome && raisedNames(tome.patternKey, handsPlayed)[1];
  const offer = relic ?? tome ?? jar ?? prepared ?? charterDef ?? box;
  const fullOf = relic && slotsFull && relic.finish !== 'weightless' ? 'Curios' : jar && satchel.length >= maxSatchel ? 'Satchel' : null;

  // What is picked up grows out of its place on the table into the place where it is shown.
  const pickedFrom = useRef<DOMRect | null>(null);
  useLayoutEffect(() => {
    const from = pickedFrom.current;
    pickedFrom.current = null;
    const art = shop.current?.querySelector('.shop-held-art');
    if (from && art) arriveFrom(art, from, speedScale * 0.85);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);
  /** It goes back the same way. */
  const layBack = () => {
    const art = shop.current?.querySelector('.shop-held-art');
    if (art && selectedButton.current?.isConnected) sendTo(art, selectedButton.current, speedScale, true);
  };
  // Old goods are swept off before new ones are dealt.
  const swept = useRef<(() => void) | null>(null);
  const sweepGoods = (which: string) => {
    if (shop.current) swept.current = sweepLater(shop.current.querySelectorAll(which), shop.current.querySelector('.shop-display'), speedScale);
  };
  useLayoutEffect(() => {
    swept.current?.();
    swept.current = null;
  });

  // The browser counts a press on the last screen and one here as a double press, which must not buy anything.
  const pressed = useRef({ id: '', twice: false });
  const inspect = (id: string, button: HTMLButtonElement) => {
    pressed.current = { id, twice: pressed.current.id === id };
    selectedButton.current = button;
    if (selected === id) layBack();
    else pickedFrom.current = button.getBoundingClientRect();
    sfx.goods(selected !== id);
    setSelected(selected === id ? null : id);
    setUsingJarId(null);
    setSampleTargets([]);
    setGiving(null);
    setLedgerVisible(false);
  };
  const clearSelection = () => {
    setSelected(null);
    setUsingJarId(null);
    setSampleTargets([]);
    setGiving(null);
  };
  const putDown = () => {
    if (!selected && !usingJarId) return;
    sfx.goods(false);
    layBack();
    clearSelection();
  };

  const activeJar: ApothecaryOffer | undefined = !usingJarId ? undefined
    : unpackedReagents && usingJarId.startsWith('crate-reagent-')
      ? (() => {
          const r = unpackedReagents[Number(usingJarId.slice(14))];
          return r ? { id: usingJarId, reagent: r, cost: 0, purchased: false } : undefined;
        })()
      : apothecary.find((o) => o.id === usingJarId && !o.purchased);
  const activeReagent = activeJar ? REAGENTS[activeJar.reagent] : undefined;
  const toggleSampleCard = (uid: string) => {
    if (!activeReagent) return;
    if (!sampleTargets.includes(uid) && sampleTargets.length >= activeReagent.targets) return sfx.refuse();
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
    onUseShopReagent(activeJar.id, sampleTargets, REAGENTS[activeJar.reagent].effect);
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
  }, [relics, satchel, gold]);

  /** With no room for it, buying something means giving something up. What that brings goes toward the price. */
  // One that takes no slot leaves none behind.
  const tradeable = relics.filter((r) => r.finish !== 'weightless');
  const trade = !fullOf ? null : jar
    ? satchel.map((id, i) => ({ key: `${i}-${id}`, name: REAGENTS[id].name, rule: REAGENTS[id].rule, value: reagentSellValue(id), bound: false, art: <ReagentArt id={id} /> }))
    : tradeable.map((r) => ({ key: r.id, name: r.name, rule: effectOf(r), value: sellPrice(r), bound: boundCurios.includes(r.id), art: <CurioArt relic={r} /> }));
  const given = trade && giving !== null ? trade[giving] : undefined;
  const due = offer ? (crateOpen && (relic || jar || tome) ? 0 : offer.cost) - (given?.value ?? 0) : 0;
  const canBuy = Boolean(offer && (!trade || given) && gold >= due);

  const purchaseRef = useRef<() => void>(() => {});
  purchaseRef.current = () => {
    if (activeJar && canConfirmSample) {
      confirmSampleReagent();
      return;
    }
    if (canBuy) purchase();
  };

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || topDialog()) return;
      if (e.key === 'Escape') {
        // Spent here, so it doesn't pause the run as well.
        e.preventDefault();
        putDown();
        selectedButton.current?.focus({ preventScroll: true });
      } else if (e.key === 'Enter' && !e.repeat) {
        const focused = e.target as HTMLElement | null;
        if (focused?.closest('.shop-detail button, .shop-reroll, .shop-next')) return;
        if (canBuy || (activeJar && canConfirmSample)) {
          e.preventDefault();
          purchaseRef.current();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, canBuy, activeJar, canConfirmSample]);

  const purchase = () => {
    if (!canBuy) return;
    const goods = shop.current?.querySelector('.shop-offer[aria-pressed=true]');
    const from = goods?.getBoundingClientRect();
    if (from && relic) {
      bought.current = { from, seat: `[data-curio="${relic.id}"]`, land: () => sfx.goods(false) };
    } else if (from && jar) {
      bought.current = { from, seat: `.satchel-slot:nth-child(${satchel.length + (given ? 0 : 1)})`, land: () => sfx.glass() };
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
    if (relic && given) onTradeCurio(tradeable[giving!].id, relic.id);
    else if (relic) onBuyRelic(relic.id);
    if (tome) onBuyShrine(tome.id);
    if (jar && given) onTradeReagent(giving!, jar.id);
    else if (jar) onBuyReagent(jar.id);
    if (prepared) onBuySpecimen();
    if (charterDef) onBuyCharter(charterDef.id);
    if (box) {
      sweepGoods('.curio-row .shop-offer');
      onOpenCrate();
    }
    setSelected(null);
    setGiving(null);
    focusNextControl();
  };

  const sell = (goods: Element | null | undefined, take: () => void) => {
    if (goods) sendTo(goods, purse.current, speedScale);
    take();
    setSelected(null);
    focusNextControl();
  };

  const coins = (
    <span ref={purse} className="shop-gold">
      $<GoldCount gold={gold} bounty={bounty} purse={purse} />
    </span>
  );
  const putDownButton = (
    <button type="button" className="arcade-btn shop-action-btn shop-put-back" onClick={() => {
      putDown();
      selectedButton.current?.focus();
    }}>
      {selected === 'rivals' ? 'Back' : 'Put Back'}
    </button>
  );

  /** The thing in hand: what it is, what it does, and anything else worth knowing before paying. */
  const held: { name: string; rarity?: Relic['rarity']; rule: string; notes: (string | false | undefined)[]; art: ReactNode } | null =
    carried ? { name: REAGENTS[carried].name, rule: REAGENTS[carried].rule, notes: ['Use in a fight.'], art: <span className="held-square"><ReagentArt id={carried} /></span> }
    : owned ? { name: owned.name, rarity: owned.rarity, rule: effectOf(owned), notes: [ownedBound && 'Bound: cannot be sold.'], art: <CurioArt relic={owned} /> }
    : relic ? { name: relic.name, rarity: relic.rarity, rule: effectOf(relic), notes: [relicBound && 'Bound: cannot be sold once bought.'], art: <CurioArt relic={relic} /> }
    : jar ? { name: REAGENTS[jar.reagent].name, rule: REAGENTS[jar.reagent].rule, notes: [], art: <span className="held-square"><ReagentArt id={jar.reagent} /></span> }
    : prepared ? { name: specimenName, rule: `Joins your deck. ${specimenRule}`, notes: [], art: <span className="p-card specimen-card" style={elementVars(prepared.card)}><CardFace card={specimenCard!} preview /></span> }
    : charterDef ? { name: charterDef.name, rule: charterDef.rule, notes: ['Lasts the rest of the run.'], art: <CharterArt id={charterDef.id} /> }
    : box ? { name: crateLabel, rule: crateRule, notes: [crateNote], art: <CrateArt kind={crateKind} /> }
    : hand ? { name: `Tome of ${hand.name}`, rule: teaches(hand.key), notes: [studied(hand.key), alsoRaised && `${alsoRaised} rises with it.`], art: <img className="held-book" src={tomeCoverOf(hand.key)} alt="" decoding="sync" draggable={false} /> }
    : selected === 'rivals' && opponents ? { name: 'Next Fight', rule: '', notes: [], art: null }
    : null;
  const choice = opponents && (
    <OpponentChoice opponents={opponents} chosen={rivalChosen ? 1 : 0} skipFor={skipFor}
      skipDisabled={crateOpen} pinsUnlocked={pinsUnlocked} bitterResistance={bitterResistance}
      onChoose={(i) => onChooseRival(i === 1)} onSkip={() => {
        clearSelection();
        onSkip();
      }} />
  );
  const buyLabel = !offer ? ''
    : trade && !given ? 'Choose One to Trade'
    : gold < due ? `Need $${due - gold} more`
    : trade ? (due > 0 ? `Trade and Pay $${due}` : due < 0 ? `Trade and Get $${-due}` : 'Trade')
    : crateOpen && (relic || jar) ? 'Take'
    : crateOpen && tome ? 'Study'
    : `${tome ? 'Study' : box ? 'Open' : jar ? 'Pack' : 'Buy'}${offer.cost ? ` $${offer.cost}` : ''}`;

  const nextEnemy = opponents ? opponents[rivalChosen ? 1 : 0] : actBoss;
  const bossRates = actBoss && affinityRates(actBoss, bitterResistance);
  const showBossReminder = Boolean(actBoss && nextEnemy && actBoss.id !== nextEnemy.id);

  // Goods are dealt out in turn, once the bounty has had its moment. A reroll deals them all again.
  const heardDeal = useRef(false);
  const [opened] = useState({ rerollCost, pause: bounty ? 380 : 0 });
  const dealt = (order: number) => ({
    '--deal-delay': `${order * 45 + (rerollCost === opened.rerollCost ? opened.pause : 110)}ms`,
  }) as React.CSSProperties;

  return (
    <section ref={shop} className="shop-felt" aria-labelledby="shop-title" data-held={held ? true : undefined}
      onAnimationStart={event => {
        if (!bounty || heardDeal.current || event.animationName !== 'shelfDeal') return;
        heardDeal.current = true;
        sfx.shelfDeal();
      }}
      onPointerDown={event => { mouse.current = event.pointerType === 'mouse'; }}
      onClick={event => {
        if (!(event.target as Element).closest('button, .shop-detail')) putDown();
      }}
      onContextMenu={event => {
        if (!mouse.current) return;
        event.preventDefault();
        putDown();
      }}>
      <header className="shop-header">
        <h1 className="shop-heading" id="shop-title">{crateOpen ? 'Take one' : 'Curio Shop'}</h1>
        {purseSeat ? createPortal(coins, purseSeat) : coins}
        {skipped ? (
          <div className={`shop-bounty meta-strip ${ledgerVisible ? 'is-visible' : ''}`} role="status">{skipped}</div>
        ) : bounty && (
          <div className={`shop-bounty meta-strip ${ledgerVisible ? 'is-visible' : ''}`} aria-hidden={!ledgerVisible}>
            <span>+${bounty.reward} bounty</span>
            {bounty.unusedPlays > 0 && <span>+${bounty.unusedPlays} unused plays</span>}
            {bounty.interest > 0 && <span>+${bounty.interest} interest</span>}
            {bounty.mintingBonus > 0 && <span>+${bounty.mintingBonus} Minting Die</span>}
            {bounty.wagerBonus > 0 && <span>+${bounty.wagerBonus} Stakes</span>}
          </div>
        )}
      </header>
      {crateOpen ? (
        <button type="button" className="arcade-btn is-reroll shop-reroll" onClick={() => {
          clearSelection();
          sweepGoods('.curio-row .shop-offer');
          onLeaveCrate();
        }}>Take Nothing</button>
      ) : (
        <button type="button" className="arcade-btn is-reroll shop-reroll"
          disabled={!freeRerollAvailable && gold < rerollCost} onClick={() => {
            clearSelection();
            sweepGoods('.shop-offer:enabled:not(.charter, .crate)');
            onRerollShop();
          }}>
          {freeRerollAvailable ? 'Reroll Free' : `Reroll $${rerollCost}`}
        </button>
      )}

      <div className="shop-display">
        <div className="curio-row" data-prompt="Take one" data-crate={crateOpen ? true : undefined} role="group" aria-label={crateOpen ? 'From the crate, take one' : 'Curios for sale'}>
          {unpackedReagents ? unpackedReagents.map((reagentId, i) => {
            const id = `crate-reagent-${i}`;
            const info = REAGENTS[reagentId];
            return (
              <Tooltip
                key={id}
                triggerMode="hover"
                preferred="top"
                disabled={selected === id}
                content={<TooltipText title={info.name} rule={info.rule} />}
              >
                <button type="button" className="shop-offer curio crate-choice-card"
                  style={dealt(i)}
                  aria-label={`Inspect ${info.name}, take one`}
                  aria-pressed={selected === id}
                  onClick={event => inspect(id, event.currentTarget)}>
                  <ReagentArt id={reagentId} />
                  <span className="offer-title">{info.name}</span>
                </button>
              </Tooltip>
            );
          }) : unpackedTomes ? unpackedTomes.map((patternKey, i) => {
            const id = `crate-tome-${i}`;
            const def = POKER_HAND_DEFS[patternKey];
            const cover = tomeCoverOf(patternKey);
            return (
              <Tooltip
                key={id}
                triggerMode="hover"
                preferred="top"
                disabled={selected === id}
                content={<TooltipText title={`Tome of ${def.name}`} rule={teaches(patternKey)} />}
              >
                <button type="button" className="shop-offer curio crate-choice-card"
                  style={dealt(i)}
                  aria-label={`Inspect Tome of ${def.name}, study one`}
                  aria-pressed={selected === id}
                  onClick={event => inspect(id, event.currentTarget)}>
                  {cover && <img className="tome-cover" src={cover} alt="" decoding="sync" draggable={false} />}
                  <span className="offer-title">{def.name}</span>
                </button>
              </Tooltip>
            );
          }) : shopRelics.map((item, i) => {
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
                  aria-label={`Inspect ${item.name}${item.finish ? `, ${FINISHES[item.finish].name}` : ''}${unpacked ? '' : `, $${item.cost}`}${isBound ? ', Bound' : ''}`}
                  aria-pressed={selected === item.id}
                  data-short={(!unpacked && gold < item.cost) || undefined}
                  onClick={event => inspect(item.id, event.currentTarget)}
                  onDoubleClick={() => { if (pressed.current.twice && selected === item.id && canBuy && !trade) purchase(); }}>
                  <CurioArt relic={item} />
                  {isBound && <span className="offer-bound">Bound</span>}
                  <span className="offer-title">{item.name}</span>
                  {!unpacked && <span className="offer-price">${item.cost}</span>}
                </button>
              </Tooltip>
            );
          })}
          {!unpackedReagents && !unpackedTomes && shopRelics.every(item => !item) && <span className="shelf-empty">Sold out</span>}
        </div>
        {(shrineOffers.length > 0 || apothecary.length > 0 || specimen || shopCharterDef || crate) && <div className="goods-row">
          {(apothecary.length > 0 || specimen) && (
            <div className="goods-group" role="group" aria-labelledby="goods-apothecary">
              <h2 className="goods-label" id="goods-apothecary">Apothecary</h2>
              <div className="goods-shelf">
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
                  <span className="offer-title">{name}</span>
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
              </div>
            </div>
          )}
          {shrineOffers.length > 0 && (
            <div className="goods-group" role="group" aria-labelledby="goods-tomes">
              <h2 className="goods-label" id="goods-tomes">Tomes</h2>
              <div className="goods-shelf">
          {shrineOffers.map((item, i) => {
            const def = POKER_HAND_DEFS[item.patternKey];
            const name = def.name;
            const cover = tomeCoverOf(item.patternKey);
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
                  <span className="offer-title">{name}</span>
                  <span className="offer-price">{item.purchased ? 'Studied' : `$${item.cost}`}</span>
                </button>
              </Tooltip>
            );
          })}
              </div>
            </div>
          )}
          {shopCharterDef && (
            <div className="goods-group" role="group" aria-labelledby="goods-run">
              <h2 className="goods-label" id="goods-run">Charter</h2>
              <div className="goods-shelf">
          {shopCharterDef && (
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
                <CharterArt id={shopCharterDef.id} />
                <span className="offer-title">{breakable(shopCharterDef.name)}</span>
                <span className="offer-price">${shopCharterDef.cost}</span>
              </button>
            </Tooltip>
          )}
              </div>
            </div>
          )}
          {crate && !crateOpen && (
            <div className="goods-group" role="group" aria-labelledby="goods-crate">
              <h2 className="goods-label" id="goods-crate">Crate</h2>
              <div className="goods-shelf">
                <Tooltip
                  triggerMode="hover"
                  preferred="top"
                  disabled={selected === 'crate'}
                  content={<TooltipText title={crateLabel} rule={crateRule} />}
                >
                  <button type="button" className="shop-offer crate"
                    style={dealt(shopRelics.length + shrineOffers.length + apothecary.length + (shopCharterDef ? 1 : 0))}
                    aria-label={`Inspect ${crateLabel}, ${crate.cost ? `$${crate.cost}` : 'free'}`}
                    aria-pressed={selected === 'crate'}
                    data-short={gold < crate.cost || undefined}
                    onClick={(event) => inspect('crate', event.currentTarget)}
                    onDoubleClick={() => { if (pressed.current.twice && selected === 'crate' && canBuy) purchase(); }}
                  >
                    <CrateArt kind={crateKind} />
                    <span className="offer-price">{crate.cost ? `$${crate.cost}` : 'Free'}</span>
                  </button>
                </Tooltip>
              </div>
            </div>
          )}
        </div>}
        {newShelf ? <p className={`shop-note shop-new-shelf ${shelfTold ? 'is-told' : ''}`}>{newShelf}</p>
          : firstRun && relics.length === 0 && shopRelics.some((item) => item && item.cost <= gold) && (
            <p className="shop-note">Curios work in every fight. Pick one up to see how.</p>
          )}
      </div>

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
            const button = shop.current?.querySelectorAll<HTMLButtonElement>('.shop-carried .satchel-slot')[slot];
            if (button) inspect(`satchel-${slot}`, button);
          }}
        />
      </div>

      {/* One place for whatever matters now: what lies ahead, or the thing in hand. It never moves the goods. */}
      <aside className="shop-side">
        <div className="shop-ahead" data-choice={opponents ? true : undefined} inert={held !== null}>
          {choice && <div className="shop-rivals"><p className="shop-boss-when">Choose your next fight</p>{choice}</div>}
          {actBoss && (
            <Tooltip
              triggerMode="inspect"
              preferred="top"
              disabled={!actBoss.traits.length}
              content={
                <TooltipText
                  title={actBoss.name}
                  rule={actBoss.traits.map((t) => `${TRAITS[t].name}: ${TRAITS[t].rule(actBoss)}`).join(' ')}
                />
              }
            >
              <button type="button" className="shop-boss">
                <span className="shop-boss-when">{nextIsBoss ? 'Next Boss' : `${actName(actBoss.act)} Boss`}</span>
                <img className="shop-boss-art" data-keep={nextIsBoss ? `foe-${actBoss.id}` : undefined} src={actBoss.art} alt="" decoding="sync" draggable={false} />
                <span className="shop-boss-name">{actBoss.name}</span>
                <span className="shop-boss-facts">
                  <span className="shop-boss-affinity" style={{ color: ELEMENTS[actBoss.weakness].color }} aria-label={`Weak to ${ELEMENTS[actBoss.weakness].name}, ${bossRates!.weak}`}>
                    <ElementSvg element={actBoss.weakness} size={14} /> <span>Weak {bossRates!.weak}</span>
                  </span>
                  <span className="shop-boss-affinity" style={{ color: ELEMENTS[actBoss.resistance].color }} aria-label={`Resists ${ELEMENTS[actBoss.resistance].name}, ${bossRates!.resist}`}>
                    <ElementSvg element={actBoss.resistance} size={14} /> <span>Resists {bossRates!.resist}</span>
                  </span>
                </span>
                {actBoss.traits.length > 0 && (
                  <span className="shop-boss-traits">{actBoss.traits.map((t) => <span key={t}>{TRAITS[t].name}</span>)}</span>
                )}
              </button>
            </Tooltip>
          )}
          {/* Where the pair has no room beside the goods, it is shown small and the way forward opens it first. */}
          {opponents && (
            <button type="button" className="shop-peek" disabled={crateOpen} onClick={(event) => inspect('rivals', event.currentTarget)}
              aria-label={`Choose your next fight: ${opponents.map((e) => `${e.name}, weak to ${ELEMENTS[e.weakness].name}${e.raised ? ', Raised Stakes' : ''}`).join(', or ')}`}>
              {opponents.map((enemy, i) => (
                <span key={enemy.id} className="shop-peek-one" data-chosen={(rivalChosen ? 1 : 0) === i || undefined} data-raised={enemy.raised || undefined} aria-hidden="true">
                  <img src={enemy.art} alt="" decoding="sync" draggable={false} data-keep={(rivalChosen ? 1 : 0) === i ? `foe-${enemy.id}` : undefined} />
                  <span style={{ color: ELEMENTS[enemy.weakness].color }}><ElementSvg element={enemy.weakness} size={13} /></span>
                </span>
              ))}
            </button>
          )}
          {opponents && (
            <button type="button" className="arcade-btn is-next shop-next shop-next-open" disabled={crateOpen} onClick={(event) => inspect('rivals', event.currentTarget)}>
              Choose Fight
            </button>
          )}
          <button type="button" className="arcade-btn is-next shop-next" disabled={crateOpen} onClick={onNextEncounter}>
            {nextIsBoss ? 'Face the Boss' : opponents && nextEnemy ? `Fight ${nextEnemy.name}` : 'Next Fight'}
          </button>
        </div>

        <div className="sr-only" role="status" aria-live="polite">
          {held && stripEffectMarkup([held.name, held.rarity, held.rule || null, ...held.notes, fullOf && `${fullOf} full. Trade one in.`].filter(Boolean).join('. '))}
        </div>
        {held && (
          <div className="shop-detail" key={activeJar ? `sample-${activeJar.id}` : selected}>
            {selected !== 'rivals' && nextEnemy && (
              <div className="shop-detail-ahead" aria-label="Upcoming affinities">
                <span className="shop-detail-foe">
                  <span className="shop-detail-foe-label">{opponents ? nextEnemy.name : 'Boss'}</span>
                  <span className="shop-boss-affinity" style={{ color: ELEMENTS[nextEnemy.weakness].color }} title={`Weak to ${ELEMENTS[nextEnemy.weakness].name}`}>
                    <ElementSvg element={nextEnemy.weakness} size={13} />
                    <span>Weak</span>
                  </span>
                  <span className="shop-boss-affinity" style={{ color: ELEMENTS[nextEnemy.resistance].color }} title={`Resists ${ELEMENTS[nextEnemy.resistance].name}`}>
                    <ElementSvg element={nextEnemy.resistance} size={13} />
                    <span>Resists</span>
                  </span>
                </span>
                {opponents && <span className="shop-matchup">${nextEnemy.rewardGold + stakesGold(nextEnemy)} {nextEnemy.traits.map(t => TRAITS[t].name).join(', ')}</span>}
                {showBossReminder && actBoss && (
                  <span className="shop-detail-foe">
                    <span className="shop-detail-foe-label">Boss</span>
                    <span className="shop-boss-affinity" style={{ color: ELEMENTS[actBoss.weakness].color }} title={`Boss weak to ${ELEMENTS[actBoss.weakness].name}`}>
                      <ElementSvg element={actBoss.weakness} size={13} />
                      <span>Weak</span>
                    </span>
                    <span className="shop-boss-affinity is-resist-mark" style={{ color: ELEMENTS[actBoss.resistance].color }} title={`Boss resists ${ELEMENTS[actBoss.resistance].name}`}>
                      <ElementSvg element={actBoss.resistance} size={13} />
                      <span>Resists</span>
                    </span>
                  </span>
                )}
              </div>
            )}
            {held.art && !activeJar && <div className={`shop-held-art ${tome ? 'is-book' : charterDef ? 'is-deed' : box ? 'is-crate' : ''}`} aria-hidden="true">{held.art}</div>}
            <h2 className="shop-detail-name">{held.name} {held.rarity && <span className={`rarity-pill rarity-${held.rarity}`}>{held.rarity}</span>}</h2>
            {held.rule && <p className="shop-detail-rule"><RichEffectText text={held.rule} /></p>}
            {selected === 'rivals' && choice}
            {held.notes.filter(Boolean).map((note) => <p key={String(note)} className="shop-detail-when">{note}</p>)}
            {activeJar && activeReagent ? (
              <>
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
              </>
            ) : trade && (
              <div className="shop-trade" role="group" aria-label="Trade one in">
                <p className="shop-detail-when">{jar ? 'Your satchel is full.' : 'Your shelf is full.'} Trade one in.</p>
                <div className="shop-trade-row" data-square={jar ? true : undefined}>
                  {trade.map((item, i) => (
                    <button key={item.key} type="button" className="shop-trade-item" aria-pressed={giving === i} disabled={item.bound}
                      aria-label={item.bound ? `${item.name}, Bound` : `${item.name}, worth $${item.value}`}
                      onClick={() => {
                        sfx.goods(giving !== i);
                        setGiving(giving === i ? null : i);
                      }}>
                      <span className="shop-trade-art">{item.art}</span>
                      <span className="shop-trade-worth">{item.bound ? 'Bound' : `$${item.value}`}</span>
                    </button>
                  ))}
                </div>
                {given && <p className="shop-trade-name" key={given.key}>{given.name}. <RichEffectText text={given.rule} /></p>}
              </div>
            )}
            <div className="shop-actions">
              {activeJar && activeReagent ? (
                <button type="button" className="arcade-btn is-next" disabled={!canConfirmSample} onClick={confirmSampleReagent}>
                  {activeReagent.verb}{activeJar.cost ? ` $${activeJar.cost}` : ''}
                </button>
              ) : carried ? (
                <button className="shop-action-btn arcade-btn" type="button" onClick={() => {
                  const slot = Number(selected!.slice(8));
                  sell(shop.current?.querySelectorAll('.satchel-slot')[slot]?.firstElementChild, () => onSellReagent(slot));
                }}>Sell ${reagentSellValue(carried)}</button>
              ) : owned ? (
                <button className="shop-action-btn arcade-btn" type="button" disabled={ownedBound} onClick={() => {
                  sell(shop.current?.querySelector(`[data-curio="${owned.id}"] .curio-seat-face`), () => onSellCurio(owned.id));
                }}>{ownedBound ? 'Bound' : `Sell $${sellPrice(owned)}`}</button>
              ) : selected === 'rivals' ? (
                <button className="arcade-btn is-next" type="button" onClick={onNextEncounter}>Fight {nextEnemy?.name}</button>
              ) : (
                <button className="arcade-btn is-next" type="button" disabled={!canBuy} onClick={purchase}>{buyLabel}</button>
              )}
              {jar && !activeJar && shopSample.length > 0 && (
                <button type="button" className="arcade-btn shop-action-btn" disabled={gold < jar.cost} onClick={() => {
                  sfx.jar(true);
                  setUsingJarId(jar.id);
                  setSampleTargets([]);
                }}>
                  {jar.cost ? `Use Now $${jar.cost}` : 'Use Now'}
                </button>
              )}
              {putDownButton}
            </div>
          </div>
        )}
      </aside>
    </section>
  );
}
