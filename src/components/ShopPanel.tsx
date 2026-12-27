import { createPortal } from 'react-dom';
import { type CSSProperties, type MouseEvent, type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { sfx } from '../audio';
import { topDialog } from '../dialogs';
import { arriveFrom, FLIGHT_MS, pourCoins, sendTo, shake, sweepLater, swell } from '../flight';
import { haptic } from '../haptics';
import { prefersReducedMotion } from '../motion';
import { CHARTERS } from '../game/charters';
import { ELEMENTS } from '../game/data';
import { curioRule, FINISHES, slotsUsed } from '../game/finishes';
import { handAtLevel, POKER_HAND_DEFS, raisedNames } from '../game/pokerEngine';
import { type ApothecaryOffer, canApply, REAGENTS, type ReagentEffect, type ReagentId, type Specimen } from '../game/reagents';
import { type Bounty, type Crate, isCrateOpen, reagentSellValue, type TomeOffer } from '../game/run';
import { actName } from '../game/rules';
import { affinityRates, TRAITS } from '../game/traits';
import type { CardSpec, CharterId, DeckId, Enemy, EnemyTier, HandKind, Relic } from '../game/types';
import { cardChanges, treatmentEffects } from '../game/treatments';
import { CardFace } from './CardFace';
import { ElementSvg } from './FantasyArt';
import { cardName, elementVars } from './PlayingCard';
import { Settle } from './Settle';
import { CurioShelf } from './CurioShelf';
import { CurioArt } from './CurioArt';
import { OpponentChoice } from './OpponentChoice';
import { ReagentArt } from './ReagentArt';
import { Satchel } from './Satchel';
import { RichEffectText } from './RichEffectText';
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
  /** A prepared card, won from Raised Stakes or sold to the Porcelain Deck. */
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
  /** On a touch screen, until the player has held something to read it. */
  teachHold: boolean;
  onHold: () => void;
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
  /** Uses a carried reagent on cards laid out from the deck. */
  onUseReagent: (slot: number, uids: string[], effect: ReagentEffect) => void;
  onBuySpecimen: () => void;
  onRerollShop: () => void;
  onChooseRival: (chosen: boolean) => void;
  onMoveCurio: (id: string, to: number) => void;
  onSellCurio: (id: string) => void;
  onSellReagent: (slot: number) => void;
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

/** Whether a table that holds nothing but Curios has room for their rules. */
const ROOMY = '(min-height: 640px)';
const watchRoom = (changed: () => void) => {
  const query = window.matchMedia(ROOMY);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
};

type Press = MouseEvent<HTMLButtonElement>;

/** One thing for sale. A press buys it. Resting on it says what it does, as holding it does on a touch screen. */
function Offer({ title, rule, rarity, label, className, style, price, sold, short, onBuy, onHold, children }: {
  title: string;
  rule: string;
  rarity?: Relic['rarity'];
  label: string;
  className: string;
  style?: CSSProperties;
  price?: string;
  sold?: boolean;
  /** The purse can't reach it. */
  short?: boolean;
  onBuy: (event: Press) => void;
  onHold: () => void;
  children: ReactNode;
}) {
  return (
    <Tooltip triggerMode="long-press" preferred="top" disabled={sold} onLongPressStart={onHold}
      content={<TooltipText title={title} rarity={rarity} rule={rule} />}>
      <button type="button" className={`shop-offer ${className}`} style={style} aria-label={label}
        disabled={sold} aria-disabled={short || undefined} data-short={short || undefined} onClick={onBuy}>
        {children}
        {price && <span className="offer-price">{price}</span>}
      </button>
    </Tooltip>
  );
}

/** Hangs under something carried. A press sells it. */
function SellTag({ name, price, bound, onSell }: { name: string; price: number; bound?: boolean; onSell: (event: Press) => void }) {
  return bound ? <span className="sell-tag is-bound">Bound</span> : (
    <button type="button" className="sell-tag" aria-label={`Sell ${name}, $${price}`} onClick={onSell}>
      <span className="sell-word">Sell </span><span className="sell-gain">+</span>${price}
    </button>
  );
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
  teachHold,
  onHold,
  newShelf,
  pinsUnlocked,
  onBuyRelic,
  onBuyShrine,
  onBuyReagent,
  onBuyCharter,
  onOpenCrate,
  onLeaveCrate,
  onSkip,
  onUseReagent,
  onBuySpecimen,
  onRerollShop,
  onChooseRival,
  onMoveCurio,
  onSellCurio,
  onSellReagent,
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

  /** What the side place holds instead of what lies ahead: a carried reagent in use, or, on a phone, the two opponents. */
  const [open, setOpen] = useState<number | 'rivals' | null>(null);
  const [targets, setTargets] = useState<string[]>([]);
  /** Why the last press bought nothing. */
  const [refusal, setRefusal] = useState<string | null>(null);
  const shop = useRef<HTMLElement>(null);
  const mouse = useRef(false);
  const focusNextControl = () => {
    if (!document.documentElement.dataset.keyboard) return;
    requestAnimationFrame(() => {
      const next = shop.current?.querySelector<HTMLButtonElement>('.shop-offer:not(:disabled), .shop-next');
      next?.focus();
    });
  };
  const opener = useRef<HTMLButtonElement | null>(null);
  const carried = typeof open === 'number' ? satchel[open] : undefined;
  const using = carried && REAGENTS[carried];
  const shopCharterDef = shopCharter ? CHARTERS[shopCharter] : null;
  const crateKind = crate?.kind ?? 'curio';
  const crateLabel = crateKind === 'apothecary' ? 'Apothecary Crate' : crateKind === 'tome' ? 'Tome Crate' : 'Sealed Crate';
  const crateRule = crateKind === 'apothecary'
    ? '3 Reagents. Pick 1.'
    : crateKind === 'tome'
      ? '3 Tomes. Pick 1.'
      : '3 Curios. Pick 1.';
  const crateNote = crateKind === 'curio' && 'More often rare or finished.';
  /** The card for sale as the deck would hold it. It has no uid until it is bought. */
  const specimenCard = specimen && { ...specimen.card, uid: '' };
  const specimenName = specimenCard ? cardName(specimenCard) : '';
  const specimenRule = specimenCard ? cardChanges(specimenCard, undefined, treatmentEffects(relics)).map((c) => c.rule).join(' ') : '';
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
  const tomeRule = (kind: HandKind) => {
    const also = raisedNames(kind, handsPlayed)[1];
    return [teaches(kind), studied(kind), also && `${also} rises with it.`].filter(Boolean).join(' ');
  };
  const satchelFull = satchel.length >= maxSatchel;
  const noRoomFor = (item: Relic) => slotsFull && item.finish !== 'weightless';

  // Where nothing hovers, a first shop would spend a new player's gold on a name and a picture. It sells only Curios,
  // so there is room to say what each does. It stays so until they leave, whatever they learn meanwhile.
  const [firstLook] = useState(firstRun && teachHold);
  const roomy = useSyncExternalStore(watchRoom, () => window.matchMedia(ROOMY).matches);
  const hasGoods = Boolean(shrineOffers.length || apothecary.length || specimen || shopCharterDef || crate);
  const spelled = firstLook && roomy && !hasGoods;

  // Old goods are swept off before new ones are dealt.
  const swept = useRef<(() => void) | null>(null);
  const sweepGoods = (which: string) => {
    if (shop.current) swept.current = sweepLater(shop.current.querySelectorAll(which), shop.current.querySelector('.shop-display'), speedScale);
  };
  useLayoutEffect(() => {
    swept.current?.();
    swept.current = null;
  });

  const shut = () => {
    setOpen(null);
    setTargets([]);
  };
  const putDown = () => {
    if (open === null) return;
    sfx.goods(false);
    shut();
  };
  const show = (what: number | 'rivals', button: HTMLButtonElement) => {
    if (open === what) return putDown();
    opener.current = button;
    if (what === 'rivals') sfx.goods(true);
    else sfx.jar(true);
    setOpen(what);
    setTargets([]);
    setLedgerVisible(false);
  };

  // One press is one deal. A double press, a held key or the end of a press on the last screen must not spend again
  // on whatever has just slid beneath it.
  const pressed = useRef({ x: -1, y: -1, at: 0 });
  const [openedAt] = useState(() => performance.now());
  const again = (event: Press) => {
    const now = performance.now();
    const last = pressed.current;
    pressed.current = { x: event.clientX, y: event.clientY, at: now };
    return now - openedAt < 300 || (now - last.at < 350 && Math.hypot(event.clientX - last.x, event.clientY - last.y) < 24);
  };

  /** Shakes what stands in the way, and says so when it isn't the price. */
  const refusing = useRef(0);
  useEffect(() => () => window.clearTimeout(refusing.current), []);
  const refuse = (what: Element | null | undefined, why: string | null = null) => {
    sfx.refuse();
    haptic.refuse();
    shake(what);
    window.clearTimeout(refusing.current);
    setRefusal(why);
    if (why) refusing.current = window.setTimeout(() => setRefusal(null), 3200);
  };

  const ready = Boolean(using && targets.length >= (using.needs ?? 1));
  const apply = (uids: string[]) => {
    if (typeof open !== 'number' || !using) return;
    // The cards go back to the deck they were laid out from.
    const pile = document.querySelector('[data-deck-pile] .deck-pile-stack');
    shop.current?.querySelectorAll<HTMLElement>('.shop-sample-btn').forEach((card) => {
      if (!uids.includes(card.dataset.uid!)) return;
      sendTo(card, pile, speedScale);
      // It has left the sheet, which fades without it.
      card.style.visibility = 'hidden';
    });
    later(() => swell(pile));
    onUseReagent(open, uids, using.effect);
    shut();
    focusNextControl();
  };
  /** The last card it can take uses it. */
  const chooseCard = (uid: string) => {
    if (!using) return;
    const next = targets.includes(uid) ? targets.filter((id) => id !== uid) : [...targets, uid];
    if (next.length === using.targets) return apply(next);
    sfx.cardSelect(next.length > targets.length);
    setTargets(next);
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

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || topDialog()) return;
      // Spent here, so it doesn't pause the run as well.
      e.preventDefault();
      putDown();
      opener.current?.focus({ preventScroll: true });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  /** Whether a press on something for sale goes through. */
  const pays = (event: Press, cost: number, full: false | 'shelf' | 'satchel' = false) => {
    if (again(event)) return false;
    if (full) {
      refuse(shop.current?.querySelector(full === 'shelf' ? '.curio-shelf' : '.satchel'),
        full === 'shelf' ? 'Your shelf is full. Sell a Curio first.' : 'Your satchel is full. Sell or use a reagent first.');
      return false;
    }
    if (gold < cost) {
      refuse(event.currentTarget.querySelector('.offer-price'));
      return false;
    }
    setRefusal(null);
    setLedgerVisible(false);
    shut();
    focusNextControl();
    return true;
  };
  const buyRelic = (event: Press, item: Relic) => {
    if (!pays(event, unpacked ? 0 : item.cost, noRoomFor(item) && 'shelf')) return;
    bought.current = { from: event.currentTarget.getBoundingClientRect(), seat: `[data-curio="${item.id}"]`, land: () => sfx.goods(false) };
    onBuyRelic(item.id);
  };
  const buyJar = (event: Press, id: string, cost: number) => {
    if (!pays(event, cost, satchelFull && 'satchel')) return;
    bought.current = { from: event.currentTarget.getBoundingClientRect(), seat: `.satchel > :nth-child(${satchel.length + 1}) .satchel-slot`, land: () => sfx.glass() };
    onBuyReagent(id);
  };
  /** What isn't carried goes to where it can be looked up. */
  const buyFor = (event: Press, cost: number, art: string, home: string, land: () => void, take: () => void) => {
    if (!pays(event, cost)) return;
    const to = document.querySelector(home);
    sendTo(event.currentTarget.querySelector(art) ?? event.currentTarget, to, speedScale);
    later(() => {
      land();
      swell(to, 1.2);
    });
    take();
  };
  const study = (event: Press, id: string, cost: number) =>
    buyFor(event, cost, '.tome-cover', '[data-hands-book]', () => sfx.bookShut(), () => onBuyShrine(id));

  const sell = (event: Press, goods: string, take: () => void) => {
    if (again(event)) return;
    const thing = event.currentTarget.parentElement?.querySelector<HTMLElement>(goods);
    if (thing) {
      sendTo(thing, purse.current, speedScale);
      thing.style.visibility = 'hidden';
    }
    setRefusal(null);
    shut();
    take();
    focusNextControl();
  };

  const coins = (
    <span ref={purse} className="shop-gold">
      $<GoldCount gold={gold} bounty={bounty} purse={purse} />
    </span>
  );
  const choice = opponents && (
    <OpponentChoice opponents={opponents} chosen={rivalChosen ? 1 : 0} skipFor={skipFor}
      skipDisabled={crateOpen} pinsUnlocked={pinsUnlocked} bitterResistance={bitterResistance}
      onChoose={(i) => onChooseRival(i === 1)} onSkip={() => {
        shut();
        onSkip();
      }} />
  );
  const nextEnemy = opponents ? opponents[rivalChosen ? 1 : 0] : actBoss;
  const bossRates = actBoss && affinityRates(actBoss, bitterResistance);


  // Goods are dealt out in turn, once the bounty has had its moment. A reroll deals them all again.
  const heardDeal = useRef(false);
  const [opened] = useState({ rerollCost, pause: bounty ? 380 : 0 });
  const dealt = (order: number) => ({
    '--deal-delay': `${order * 45 + (rerollCost === opened.rerollCost ? opened.pause : 110)}ms`,
  }) as CSSProperties;

  return (
    <section ref={shop} className="shop-felt" aria-labelledby="shop-title" data-held={open !== null || undefined}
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
      <Settle host={shop} brought=".satchel-slot:not(.is-free)" things=".goods-group, .curio-rule, .shop-note, .satchel, .satchel-slot, .sell-tag, .shop-refusal, .shop-detail, .shop-actions, .rivals, .rival, .rival-rules > div, .rival-skip, .shop-boss, .shop-next, .shop-reroll" />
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
          shut();
          sweepGoods('.curio-row .shop-offer');
          onLeaveCrate();
        }}>Take Nothing</button>
      ) : (
        <button type="button" className="arcade-btn is-reroll shop-reroll"
          disabled={!freeRerollAvailable && gold < rerollCost} onClick={() => {
            shut();
            sweepGoods('.shop-offer:enabled:not(.charter, .crate)');
            onRerollShop();
          }}>
          {freeRerollAvailable ? 'Reroll Free' : `Reroll $${rerollCost}`}
        </button>
      )}

      <div className="shop-display">
        <div className="curio-row" data-prompt="Take one" data-crate={crateOpen ? true : undefined} role="group" aria-label={crateOpen ? 'From the crate, take one' : 'Curios for sale'}>
          {unpackedReagents ? unpackedReagents.map((reagentId, i) => {
            const { name, rule } = REAGENTS[reagentId];
            return (
              <Offer key={`crate-${i}`} className="curio crate-choice-card" title={name} rule={rule} label={`Take ${name}`}
                style={dealt(i)} onHold={onHold} onBuy={(event) => buyJar(event, `crate-reagent-${i}`, 0)}>
                <ReagentArt id={reagentId} />
                <span className="offer-title">{name}</span>
              </Offer>
            );
          }) : unpackedTomes ? unpackedTomes.map((kind, i) => {
            const { name } = POKER_HAND_DEFS[kind];
            return (
              <Offer key={`crate-${i}`} className="curio crate-choice-card" title={`Tome of ${name}`} rule={tomeRule(kind)} label={`Study Tome of ${name}`}
                style={dealt(i)} onHold={onHold} onBuy={(event) => study(event, `crate-tome-${i}`, 0)}>
                <img className="tome-cover" src={tomeCoverOf(kind)} alt="" decoding="sync" draggable={false} />
                <span className="offer-title">{name}</span>
              </Offer>
            );
          }) : shopRelics.map((item, i) => {
            if (!item) return <div key={i} className="curio vacant" aria-hidden="true" />;
            const isBound = shopBoundCurios.includes(item.id);
            return (
              <Offer key={`${rerollCost}-${item.id}`} className={`curio ${isBound ? 'is-bound' : ''}`}
                title={item.name} rarity={item.rarity}
                rule={[effectOf(item), isBound && 'Bound: cannot be sold once bought.'].filter(Boolean).join(' ')}
                label={`${unpacked ? 'Take' : 'Buy'} ${item.name}${item.finish ? `, ${FINISHES[item.finish].name}` : ''}${unpacked ? '' : `, $${item.cost}`}${isBound ? ', Bound' : ''}`}
                style={{ '--accent': item.accent, ...dealt(i) } as CSSProperties}
                price={unpacked ? undefined : `$${item.cost}`} short={!unpacked && gold < item.cost}
                onHold={onHold} onBuy={(event) => buyRelic(event, item)}>
                <CurioArt relic={item} />
                {isBound && <span className="offer-bound">Bound</span>}
                <span className="offer-title">{item.name}</span>
              </Offer>
            );
          })}
          {!unpackedReagents && !unpackedTomes && shopRelics.every(item => !item) && <span className="shelf-empty">Sold out</span>}
        </div>
        {spelled && <div className="curio-rules">
          {shopRelics.map((item, i) => (
            <p key={item ? `${rerollCost}-${item.id}` : i} className="curio-rule">{item && <RichEffectText text={curioRule(item)} />}</p>
          ))}
        </div>}
        {hasGoods && <div className="goods-row">
          {(apothecary.length > 0 || specimen) && (
            <div className="goods-group" role="group" aria-labelledby="goods-apothecary">
              <h2 className="goods-label" id="goods-apothecary">Apothecary</h2>
              <div className="goods-shelf">
                {apothecary.map((item, i) => {
                  const { name, rule } = REAGENTS[item.reagent];
                  return (
                    <Offer key={`${rerollCost}-${item.id}`} className="reagent-offer" title={name} rule={rule}
                      label={item.purchased ? `${name}, bought` : `Buy ${name}, $${item.cost}`}
                      style={dealt(shopRelics.length + shrineOffers.length + i)}
                      price={item.purchased ? 'Bought' : `$${item.cost}`} sold={item.purchased} short={!item.purchased && gold < item.cost}
                      onHold={onHold} onBuy={(event) => buyJar(event, item.id, item.cost)}>
                      <ReagentArt id={item.reagent} />
                      <span className="offer-title">{name}</span>
                    </Offer>
                  );
                })}
                {specimen && (
                  <Offer key={`${rerollCost}-${specimen.id}`} className="reagent-offer is-specimen" title={specimenName} rule={`Joins your deck. ${specimenRule}`}
                    label={specimen.purchased ? `${specimenName}, taken` : specimen.cost ? `Buy ${specimenName}, $${specimen.cost}` : `Take ${specimenName}`}
                    style={dealt(shopRelics.length + shrineOffers.length + apothecary.length)}
                    price={specimen.purchased ? specimen.cost ? 'Bought' : 'Taken' : specimen.cost ? `$${specimen.cost}` : 'Free'} sold={specimen.purchased} short={!specimen.purchased && gold < specimen.cost}
                    onHold={onHold}
                    onBuy={(event) => buyFor(event, specimen.cost, '.specimen-card', '[data-deck-pile] .deck-pile-stack', () => sfx.cardSelect(false), onBuySpecimen)}>
                    <span className="p-card specimen-card" style={elementVars(specimen.card)} aria-hidden="true"><CardFace card={specimenCard!} preview /></span>
                  </Offer>
                )}
              </div>
            </div>
          )}
          {shrineOffers.length > 0 && (
            <div className="goods-group" role="group" aria-labelledby="goods-tomes">
              <h2 className="goods-label" id="goods-tomes">Tomes</h2>
              <div className="goods-shelf">
                {shrineOffers.map((item, i) => {
                  const { name } = POKER_HAND_DEFS[item.patternKey];
                  return (
                    <Offer key={`${rerollCost}-${item.id}`} className="tome" title={`Tome of ${name}`} rule={tomeRule(item.patternKey)}
                      label={item.purchased ? `Studied ${name}` : `Study Tome of ${name}, $${item.cost}`}
                      style={dealt(shopRelics.length + i)}
                      price={item.purchased ? 'Studied' : `$${item.cost}`} sold={item.purchased} short={!item.purchased && gold < item.cost}
                      onHold={onHold} onBuy={(event) => study(event, item.id, item.cost)}>
                      <img className="tome-cover" src={tomeCoverOf(item.patternKey)} alt="" decoding="sync" draggable={false} />
                      <span className="offer-title">{name}</span>
                    </Offer>
                  );
                })}
              </div>
            </div>
          )}
          {shopCharterDef && (
            <div className="goods-group" role="group" aria-labelledby="goods-run">
              <h2 className="goods-label" id="goods-run">Charter</h2>
              <div className="goods-shelf">
                <Offer key={shopCharterDef.id} className="charter" title={shopCharterDef.name} rule={`${shopCharterDef.rule} Lasts the rest of the run.`}
                  label={`Buy Charter ${shopCharterDef.name}, $${shopCharterDef.cost}`}
                  style={dealt(shopRelics.length + shrineOffers.length + apothecary.length + (specimen ? 1 : 0))}
                  price={`$${shopCharterDef.cost}`} short={gold < shopCharterDef.cost} onHold={onHold}
                  onBuy={(event) => buyFor(event, shopCharterDef.cost, '.charter-art', '.run-progress-pill', () => sfx.goods(false), () => onBuyCharter(shopCharterDef.id))}>
                  <CharterArt id={shopCharterDef.id} />
                  <span className="offer-title">{breakable(shopCharterDef.name)}</span>
                </Offer>
              </div>
            </div>
          )}
          {crate && !crateOpen && (
            <div className="goods-group" role="group" aria-labelledby="goods-crate">
              <h2 className="goods-label" id="goods-crate">Crate</h2>
              <div className="goods-shelf">
                <Offer className="crate" title={crateLabel} rule={[crateRule, crateNote].filter(Boolean).join(' ')}
                  label={`Open ${crateLabel}, ${crate.cost ? `$${crate.cost}` : 'free'}`}
                  style={dealt(shopRelics.length + shrineOffers.length + apothecary.length + (shopCharterDef ? 1 : 0))}
                  price={crate.cost ? `$${crate.cost}` : 'Free'} short={gold < crate.cost} onHold={onHold}
                  onBuy={(event) => {
                    if (!pays(event, crate.cost)) return;
                    sweepGoods('.curio-row .shop-offer');
                    onOpenCrate();
                  }}>
                  <CrateArt kind={crateKind} />
                </Offer>
              </div>
            </div>
          )}
        </div>}
        {/* A press spends, so a touch screen says how to read first, until the player has. */}
        {spelled ? relics.length === 0 && <p className="shop-note">Tap one to buy it. Curios work in every fight.</p>
          : teachHold ? <p className="shop-note">Tap to buy. Hold to read.</p>
          : newShelf ? <p className={`shop-note shop-new-shelf ${shelfTold ? 'is-told' : ''}`}>{newShelf}</p>
          : firstRun && relics.length === 0 && shopRelics.some((item) => item && item.cost <= gold) && (
            <p className="shop-note">Curios work in every fight.</p>
          )}
      </div>

      <div className="shop-carried">
        {refusal && <p className="shop-refusal" role="status">{refusal}</p>}
        <CurioShelf
          relics={relics}
          boundIds={boundCurios}
          standing={standing}
          seats={maxCurios}
          onMove={onMoveCurio}
          foot={(r) => <SellTag name={r.name} price={sellPrice(r)} bound={boundCurios.includes(r.id)}
            onSell={(event) => sell(event, '.curio-seat-face', () => onSellCurio(r.id))} />}
        />
        <Satchel
          reagents={satchel}
          active={typeof open === 'number' ? open : null}
          preferredPlacement="top"
          seats={apothecary.length ? maxSatchel : 0}
          onPick={(slot, button) => show(slot, button)}
          foot={(id, slot) => <SellTag name={REAGENTS[id].name} price={reagentSellValue(id)}
            onSell={(event) => sell(event, '.satchel-slot > *', () => onSellReagent(slot))} />}
        />
      </div>

      {/* What lies ahead stays in sight while goods are bought. Only using a reagent borrows its place. */}
      <aside className="shop-side">
        <div className="shop-ahead" data-choice={opponents ? true : undefined} inert={open !== null}>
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
                    <ElementSvg element={actBoss.weakness} size={14} /> <span>Weak to {ELEMENTS[actBoss.weakness].name}</span>
                  </span>
                  <span className="shop-boss-affinity" style={{ color: ELEMENTS[actBoss.resistance].color }} aria-label={`Resists ${ELEMENTS[actBoss.resistance].name}, ${bossRates!.resist}`}>
                    <ElementSvg element={actBoss.resistance} size={14} /> <span>Resists {ELEMENTS[actBoss.resistance].name}</span>
                  </span>
                </span>
                {actBoss.traits.length > 0 && (
                  <span className="shop-boss-traits">{actBoss.traits.map((t) => <span key={t}>{TRAITS[t].name}</span>)}</span>
                )}
              </button>
            </Tooltip>
          )}
          {/* Where the pair has no room beside the goods, it is shown small, and opens. */}
          {opponents && (
            <button type="button" className="shop-peek" disabled={crateOpen} onClick={(event) => show('rivals', event.currentTarget)}
              aria-label={`Choose your next fight: ${opponents.map((e) => `${e.name}, weak to ${ELEMENTS[e.weakness].name}${e.raised ? ', Raised Stakes' : ''}`).join(', or ')}`}>
              {opponents.map((enemy, i) => (
                <span key={enemy.id} className="shop-peek-one" data-chosen={(rivalChosen ? 1 : 0) === i || undefined} data-raised={enemy.raised || undefined} aria-hidden="true">
                  <img src={enemy.art} alt="" decoding="sync" draggable={false} data-keep={(rivalChosen ? 1 : 0) === i ? `foe-${enemy.id}` : undefined} />
                  <span style={{ color: ELEMENTS[enemy.weakness].color }}><ElementSvg element={enemy.weakness} size={13} /></span>
                </span>
              ))}
            </button>
          )}
          <button type="button" className="arcade-btn is-next shop-next" disabled={crateOpen} onClick={onNextEncounter}>
            {nextIsBoss ? 'Face the Boss' : opponents && nextEnemy ? `Fight ${nextEnemy.name}` : 'Next Fight'}
          </button>
        </div>

        {open !== null && (
          <div className="shop-detail" key={open}>
            {using ? (
              <>
                <h2 className="shop-detail-name">{using.name}</h2>
                <p className="shop-detail-rule" role="status">
                  {using.effect.kind === 'distil' && targets.length === 1
                    ? `${cardName(shopSample.find((c) => c.uid === targets[0])!)} becomes the next card you choose.`
                    : <RichEffectText text={using.rule} />}
                </p>
                {shopSample.length ? (
                  <div className="shop-sample-cards" role="group" aria-label={`Choose cards for ${using.name}`}>
                    {shopSample.map((card) => (
                      <button key={card.uid} type="button" className="shop-sample-btn" data-uid={card.uid} disabled={!canApply(using, card, deck)}
                        aria-pressed={targets.includes(card.uid)} aria-label={cardName(card)} onClick={() => chooseCard(card.uid)}>
                        <span className="p-card shop-sample-card" style={elementVars(card)} aria-hidden="true">
                          <CardFace card={card} preview />
                        </span>
                      </button>
                    ))}
                  </div>
                ) : <p className="shop-detail-when">Use in a fight.</p>}
              </>
            ) : (
              <>
                <h2 className="shop-detail-name">Next Fight</h2>
                {choice}
              </>
            )}
            <div className="shop-actions">
              {using ? shopSample.length > 0 && using.targets > (using.needs ?? 1) && (
                <button type="button" className="arcade-btn is-next" disabled={!ready} onClick={() => apply(targets)}>{using.verb}</button>
              ) : (
                <button type="button" className="arcade-btn is-next" onClick={onNextEncounter}>Fight {nextEnemy?.name}</button>
              )}
              <button type="button" className="arcade-btn shop-action-btn shop-put-back" onClick={() => {
                putDown();
                opener.current?.focus();
              }}>{using ? 'Put Back' : 'Back'}</button>
            </div>
          </div>
        )}
      </aside>
    </section>
  );
}
