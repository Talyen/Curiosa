import { Undo2 } from 'lucide-react';
import { createPortal } from 'react-dom';
import { type CSSProperties, type MouseEvent, type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { sfx } from '../audio';
import { topDialog } from '../dialogs';
import { arriveFrom, FLIGHT_MS, pourCoins, sendTo, shake, sweepLater, swell } from '../flight';
import { haptic } from '../haptics';
import { prefersReducedMotion } from '../motion';
import { useShopDrag } from '../useShopDrag';
import { CHARTERS } from '../game/charters';
import { curioName, curioRule, curioTitle, slotsUsed } from '../game/finishes';
import { handAtLevel, POKER_HAND_DEFS, raisedNames } from '../game/pokerEngine';
import { type ApothecaryOffer, canApply, REAGENTS, type ReagentEffect, type ReagentId, type Specimen } from '../game/reagents';
import { type Bounty, type Crate, isCrateOpen, type TomeOffer } from '../game/run';
import type { CardSpec, CharterId, DeckId, Enemy, HandKind, NewShelf, Relic } from '../game/types';
import { cardChanges, treatmentEffects } from '../game/treatments';
import { CardFace } from './CardFace';
import { cardName, elementVars } from './PlayingCard';
import { Settle } from './Settle';
import { CurioShelf } from './CurioShelf';
import { CurioArt } from './CurioArt';
import { ReagentArt } from './ReagentArt';
import { Satchel } from './Satchel';
import { RichEffectText } from './RichEffectText';
import { ShopBoss } from './ShopBoss';
import { Tooltip } from './Tooltip';
import { CharterArt, CrateArt } from './ShopArt';
import shopkeeperArt from '../assets/shop/shopkeeper.webp';
import { TooltipText } from './TooltipText';
import './shop.css';

const tomeCovers = import.meta.glob<string>('../assets/tomes/*.webp', {
  eager: true, query: '?url', import: 'default',
});
export const tomeCoverOf = (kind: HandKind) => tomeCovers[`../assets/tomes/${kind}.webp`];

/** A long word may break at its joint, so it stays on a small paper. */
const breakable = (name: string) => name.replace(/\bTrans(?=[a-z]{6})/g, 'Trans\u00AD');

interface ShopPanelProps {
  /** Where the purse is shown beside the act, as it is in a fight. */
  purseSeat: HTMLElement | null;
  /** Among the table's tools, where a hand would be sorted. */
  undoSeat?: HTMLElement | null;
  speedScale: number;
  deck: DeckId;
  gold: number;
  relics: Relic[];
  shopRelics: (Relic | null)[];
  shrineOffers: TomeOffer[];
  apothecary: ApothecaryOffer[];
  /** A prepared card, won in the All In challenge or sold to the Porcelain Deck. */
  specimen: Specimen | null;
  /** Act-level permanent Charter offer, if still available this act. */
  shopCharter: CharterId | null;
  /** A sealed crate, or what was in it once it is open. */
  crate: Crate | null;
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
  /** What the reagent in this slot of the satchel sells for. */
  jarPrice: (slot: number) => number;
  maxCurios: number;
  maxSatchel: number;
  /** The boss, when it is the next fight. It waits across the table while the player shops for it. */
  boss: Enemy | null;
  onInspectBoss: () => void;
  bounty: Bounty | null;
  /** No run has been finished yet, so nothing has said what a Curio is. */
  firstRun: boolean;
  /** On a touch screen, until the player has held something to read it. */
  teachHold: boolean;
  onHold: () => void;
  /** What a shelf that has just opened sells. */
  newShelf: NewShelf | null;
  onBuyRelic: (id: string) => void;
  onBuyShrine: (offerId: string) => void;
  onBuyReagent: (offerId: string) => void;
  onBuyCharter: (id: CharterId) => void;
  onOpenCrate: () => void;
  onLeaveCrate: () => void;
  /** Uses a carried reagent on cards laid out from the deck. */
  onUseReagent: (slot: number, uids: string[], effect: ReagentEffect) => void;
  onBuySpecimen: () => void;
  onRerollShop: () => void;
  onMoveCurio: (id: string, to: number) => void;
  onSellCurio: (id: string) => void;
  onSellReagent: (slot: number) => void;
  /** Whether the last deal can still be taken back. */
  canUndo?: boolean;
  onUndo?: () => void;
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

export type Press = MouseEvent<HTMLButtonElement>;

/** One thing for sale. A press buys it. Resting on it says what it does, as holding it does on a touch screen. */
export function Offer({ title, rule, rarity, label, className, style, price, sold, short, onBuy, onHold, eager, children }: {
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
  /** Nobody has held anything yet, so its paper starts to rise under any press that lingers. */
  eager?: boolean;
  children: ReactNode;
}) {
  return (
    <Tooltip triggerMode="long-press" eager={eager} preferred="top" disabled={sold} onLongPressStart={onHold}
      content={<TooltipText title={title} rarity={rarity} rule={rule} />}>
      <button type="button" className={`shop-offer ${className}`} style={style} aria-label={label}
        disabled={sold} aria-disabled={short || undefined} data-short={short || undefined} onClick={onBuy}>
        {children}
        {price && <span className="offer-price" data-tooltip-foot="">{price}</span>}
      </button>
    </Tooltip>
  );
}

export const crateName = (crate: Crate | null) =>
  crate?.kind === 'apothecary' ? 'Apothecary Crate' : crate?.kind === 'tome' ? 'Tome Crate' : 'Sealed Crate';

/** A place among the goods: what lies there, and the name of its shelf over the first of a kind. It is held once what lay there is gone. */
function Spot({ shelf, children, ...late }: { shelf?: string; children?: ReactNode; 'data-late'?: string }) {
  return (
    <div className="goods-spot" {...late}>
      {shelf && <span className="goods-label" aria-hidden="true">{shelf}</span>}
      {children ?? <div className="goods-gap" aria-hidden="true" />}
    </div>
  );
}

/** What has no room for more. */
export type Full = 'shelf' | 'satchel';

/** Seen as a shake and lit prices, so only a screen reader needs it in words. */
export function FullStatus({ full }: { full: Full | null }) {
  return <p className="sr-only" role="status">{full && `Your ${full} is full.`}</p>;
}

/** Hangs under something carried. A press sells it. */
export function SellTag({ name, price, bound, onSell }: { name: string; price: number; bound?: boolean; onSell: (event: Press) => void }) {
  return bound ? <span className="sell-tag is-bound">Bound</span> : (
    <button type="button" className="sell-tag" aria-label={`Sell ${name}, $${price}`} onClick={onSell}>
      <span className="sell-word">Sell </span><span className="sell-gain">+</span>${price}
    </button>
  );
}

export function ShopPanel({
  purseSeat,
  undoSeat,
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
  jarPrice,
  maxCurios,
  maxSatchel,
  boss,
  onInspectBoss,
  bounty,
  firstRun,
  teachHold,
  onHold,
  newShelf,
  onBuyRelic,
  onBuyShrine,
  onBuyReagent,
  onBuyCharter,
  onOpenCrate,
  onLeaveCrate,
  onUseReagent,
  onBuySpecimen,
  onRerollShop,
  onMoveCurio,
  onSellCurio,
  onSellReagent,
  canUndo = false,
  onUndo,
  onNextEncounter,
}: ShopPanelProps) {
  /** An open crate takes the place of the shop's own Curios until one is taken or all are left. */
  const crateOpen = isCrateOpen(crate);
  const unpacked = crate?.items ?? null;
  const unpackedReagents = crate?.reagents ?? null;
  const unpackedTomes = crate?.tomes ?? null;
  const shopRelics: (Relic | null)[] = unpacked ?? onShelf;
  const slotsFull = slotsUsed(relics) >= maxCurios;
  const [ledgerVisible, setLedgerVisible] = useState(Boolean(bounty));
  const purse = useRef<HTMLSpanElement>(null);
  // A shelf that has just opened is laid out last, after the bounty has poured and the rest is dealt, so it is seen to be new.
  const [shelfTold, setShelfTold] = useState(false);
  const laidLate = (shelf: NewShelf) => (newShelf === shelf ? { 'data-late': shelfTold ? 'laid' : 'waiting' } : {});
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

  /** A carried reagent currently laid out on the table for use. */
  const [open, setOpen] = useState<number | null>(null);
  const [targets, setTargets] = useState<string[]>([]);
  /** Why the last press bought nothing. */
  const [refusal, setRefusal] = useState<Full | null>(null);
  const shop = useRef<HTMLElement>(null);
  const mouse = useRef(false);
  const focusNextControl = () => {
    if (!document.documentElement.dataset.keyboard) return;
    requestAnimationFrame(() => {
      const next = shop.current?.querySelector<HTMLButtonElement>('.shop-offer:not(:disabled), .shop-next');
      next?.focus();
    });
  };
  const drag = useShopDrag(shop, [gold, relics, satchel, onShelf, shrineOffers, apothecary, specimen, shopCharter, crate]);
  const opener = useRef<HTMLButtonElement | null>(null);
  const carried = typeof open === 'number' ? satchel[open] : undefined;
  const using = carried && REAGENTS[carried];
  const shopCharterDef = shopCharter ? CHARTERS[shopCharter] : null;
  const crateKind = crate?.kind ?? 'curio';
  const crateLabel = crateName(crate);
  const crateRule = crateKind === 'apothecary'
    ? 'Holds 3 Reagents. You keep one.'
    : crateKind === 'tome'
      ? 'Holds 3 Tomes. You keep one.'
      : 'Holds 3 Curios. You keep one.';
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

  // Without visible rules, a first shop would spend a new player's gold on a name and a picture. It sells only Curios,
  // so there is room to say what each does. It stays so until they leave, whatever they learn meanwhile.
  const [firstLook] = useState(firstRun);
  const roomy = useSyncExternalStore(watchRoom, () => window.matchMedia(ROOMY).matches);
  const hasGoods = Boolean(shrineOffers.length || apothecary.length || specimen || shopCharterDef || crate);
  const spelled = firstLook && roomy && !hasGoods;
  // A Charter or a crate leaves its place behind, so nothing beside it moves or changes size.
  const [lay] = useState({ charter: Boolean(shopCharterDef), crate: Boolean(crate) });
  const above = Math.max(onShelf.length, crateOpen ? 3 : 0) + (lay.charter ? 1 : 0) + (lay.crate ? 1 : 0);
  const below = apothecary.length + (specimen ? 1 : 0) + shrineOffers.length;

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
  const show = (slot: number, button: HTMLButtonElement) => {
    if (open === slot) return putDown();
    opener.current = button;
    sfx.jar(true);
    setOpen(slot);
    setTargets([]);
    setLedgerVisible(false);
  };

  // One press is one deal. A double press, a held key or the end of a press on the last screen must not spend again
  // on whatever has just slid beneath it.
  const pressed = useRef({ x: -1, y: -1, at: 0 });
  const [acceptsAt] = useState(() => performance.now() + 300);
  const again = (event: Press) => {
    const now = performance.now();
    const last = pressed.current;
    pressed.current = { x: event.clientX, y: event.clientY, at: now };
    return now < acceptsAt || (now - last.at < 350 && Math.hypot(event.clientX - last.x, event.clientY - last.y) < 24);
  };

  /** Shakes what stands in the way. When that is a full shelf or satchel, what is in it lights its price to be sold. */
  const refusing = useRef(0);
  useEffect(() => () => window.clearTimeout(refusing.current), []);
  const refuse = (what: Element | null | undefined, why: Full | null = null) => {
    sfx.refuse();
    haptic.refuse();
    shake(what);
    window.clearTimeout(refusing.current);
    setRefusal(why);
    if (why) what?.querySelectorAll('button.sell-tag').forEach((tag, i) => swell(tag, 1.16, 120 + i * 50));
    if (why) refusing.current = window.setTimeout(() => setRefusal(null), 3200);
  };

  const ready = Boolean(using && targets.length >= (using.needs ?? 1));
  const apply = (uids: string[]) => {
    if (typeof open !== 'number' || !using) return;
    // The cards go back to the deck they were laid out from.
    const pile = document.querySelector('[data-deck]');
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
    // Putting it down depends only on what is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  /** Whether a press on something for sale goes through. */
  const pays = (event: Press, cost: number, full: false | Full = false) => {
    if (again(event)) return false;
    if (full) {
      refuse(shop.current?.querySelector(full === 'shelf' ? '.curio-shelf' : '.satchel'), full);
      return false;
    }
    if (gold < cost) {
      refuse(event.currentTarget.querySelector('.offer-price'));
      return false;
    }
    drag.accept();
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
    drag.accept();
    setRefusal(null);
    shut();
    take();
    focusNextControl();
  };

  /** Whose Curios and jars lay here before a deal was taken back. What returns comes out of the purse, as it went in. */
  const undoing = useRef<{ curios: string[]; jars: number } | null>(null);
  const undo = () => {
    if (!canUndo) return;
    shut();
    setRefusal(null);
    undoing.current = { curios: relics.map((r) => r.id), jars: satchel.length };
    swept.current = sweepLater(shop.current?.querySelectorAll('[data-curio]') ?? [], shop.current, speedScale);
    onUndo?.();
  };
  useLayoutEffect(() => {
    const earlier = undoing.current;
    undoing.current = null;
    if (!earlier || !purse.current) return;
    const from = purse.current.getBoundingClientRect();
    for (const { id } of relics) {
      const seat = !earlier.curios.includes(id) && shop.current?.querySelector(`[data-curio="${id}"]`);
      if (seat) arriveFrom(seat, from, speedScale);
    }
    const jars = shop.current?.querySelectorAll('.satchel-slot:not(.is-free)');
    if (satchel.length > earlier.jars && jars?.length) arriveFrom(jars[jars.length - 1]!, from, speedScale);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [relics, satchel, gold]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'z' || e.shiftKey || e.altKey || e.repeat || e.defaultPrevented || topDialog()) return;
      e.preventDefault();
      undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const coins = (
    <span ref={purse} className="shop-gold">
      $<GoldCount gold={gold} bounty={bounty} purse={purse} />
    </span>
  );

  // Goods are dealt out in turn, once the bounty has had its moment. A reroll deals them all again.
  const heardDeal = useRef(false);
  const [opened] = useState({ rerollCost, pause: bounty ? 380 : 0 });
  const dealt = (order: number) => ({
    '--deal-delay': `${order * 45 + (rerollCost === opened.rerollCost ? opened.pause : 110)}ms`,
  }) as CSSProperties;

  return (
    <section ref={shop} className="shop-felt" data-accepts-at={acceptsAt} aria-labelledby="shop-title" data-held={open !== null || undefined}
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
      <Settle host={shop} brought=".satchel-slot:not(.is-free)" things=".curio-rule, .satchel, .satchel-slot, .sell-tag, .shop-detail, .shop-actions, .shop-next, .shop-reroll" />
      <header className="shop-header">
        <h1 className="sr-only" id="shop-title">{crateOpen ? crateLabel : 'Curio Shop'}</h1>
        {purseSeat ? createPortal(coins, purseSeat) : coins}
        {undoSeat && createPortal(
          <Tooltip variant="compact" preferred="bottom" omitAriaDescription disabled={!canUndo} content="Undo (Z)">
            <button type="button" className="table-util-btn is-undo" data-undo disabled={!canUndo} onClick={() => {
              undo();
              focusNextControl();
            }} aria-label="Undo"><Undo2 size={23} /></button>
          </Tooltip>, undoSeat
        )}
        {bounty && (
          <div className={`shop-bounty meta-strip ${ledgerVisible ? 'is-visible' : ''}`} aria-hidden={!ledgerVisible}>
            <span>+${bounty.reward} bounty</span>
            {bounty.unusedPlays > 0 && <span>+${bounty.unusedPlays} unused plays</span>}
            {bounty.interest > 0 && <span>+${bounty.interest} interest</span>}
            {bounty.mintingBonus > 0 && <span>+${bounty.mintingBonus} Minting Die</span>}
            {bounty.wagerBonus > 0 && <span>+${bounty.wagerBonus} Stakes</span>}
          </div>
        )}
      </header>

      {/* The shopkeeper lays out other goods when asked, so that is asked here. */}
      <div className="shop-keeper">
        <img className="shop-keeper-art" src={shopkeeperArt} alt="" decoding="sync" draggable={false} />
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
        {boss && <ShopBoss boss={boss} onInspect={onInspectBoss} />}
      </div>

      <div className="shop-display" inert={open !== null} data-spelled={spelled || undefined} data-dense={Math.max(above, below) > 6 || undefined}
        style={{ '--across': Math.max(above, below), '--rows': below ? 2 : 1, '--all': above + below } as CSSProperties}>
        <div className="goods">
          <div className="goods-shelf">
            <div className="curio-row" data-crate={crateOpen ? true : undefined} role="group" aria-label={crateOpen ? 'From the crate, take one' : 'Curios for sale'}>
              {unpackedReagents ? unpackedReagents.map((reagentId, i) => {
                const { name, rule } = REAGENTS[reagentId];
                return (
                  <Spot key={`crate-${i}`} shelf={i ? undefined : crateLabel}>
                    <Offer className="curio" title={name} rule={rule} label={`Take ${name}`}
                      style={dealt(i)} onHold={onHold} eager={teachHold} onBuy={(event) => buyJar(event, `crate-reagent-${i}`, 0)}>
                      <ReagentArt id={reagentId} />
                      <span className="offer-title">{name}</span>
                    </Offer>
                  </Spot>
                );
              }) : unpackedTomes ? unpackedTomes.map((kind, i) => {
                const { name } = POKER_HAND_DEFS[kind];
                return (
                  <Spot key={`crate-${i}`} shelf={i ? undefined : crateLabel}>
                    <Offer className="curio tome" title={`Tome of ${name}`} rule={tomeRule(kind)} label={`Study Tome of ${name}`}
                      style={dealt(i)} onHold={onHold} eager={teachHold} onBuy={(event) => study(event, `crate-tome-${i}`, 0)}>
                      <img className="tome-cover" src={tomeCoverOf(kind)} alt="" decoding="sync" draggable={false} />
                      <span className="offer-title"><RichEffectText text={name} /></span>
                    </Offer>
                  </Spot>
                );
              }) : shopRelics.map((item, i) => {
                const shelf = i ? undefined : unpacked ? crateLabel : 'Curios';
                if (!item) return <Spot key={i} shelf={shelf} />;
                const isBound = shopBoundCurios.includes(item.id);
                return (
                  <Spot key={`${rerollCost}-${item.id}`} shelf={shelf}>
                    <Offer className={`curio ${isBound ? 'is-bound' : ''}`}
                      title={curioTitle(item)} rarity={item.rarity}
                      rule={[effectOf(item), isBound && 'Bound: cannot be sold once bought.'].filter(Boolean).join(' ')}
                      label={`${unpacked ? 'Take' : 'Buy'} ${curioName(item)}${unpacked ? '' : `, $${item.cost}`}${isBound ? ', Bound' : ''}`}
                      style={{ '--accent': item.accent, ...dealt(i) } as CSSProperties}
                      price={unpacked ? undefined : `$${item.cost}`} short={!unpacked && gold < item.cost}
                      onHold={onHold} eager={teachHold} onBuy={(event) => buyRelic(event, item)}>
                      <CurioArt relic={item} />
                      {isBound && <span className="offer-bound">Bound</span>}
                      <span className="offer-title"><RichEffectText text={curioTitle(item)} /></span>
                    </Offer>
                    {spelled && <p className="curio-rule"><RichEffectText text={curioRule(item)} /></p>}
                  </Spot>
                );
              })}
              {Array.from({ length: crateOpen ? Math.max(0, onShelf.length - 3) : 0 }, (_, i) => <Spot key={`held-${i}`} />)}
              {!crateOpen && shopRelics.every(item => !item) && <span className="shelf-empty">Sold out</span>}
            </div>
            {shopCharterDef ? (
              <div className="goods-group" role="group" aria-label="Charter">
                <Spot shelf="Charter">
                  <Offer key={shopCharterDef.id} className="charter" title={shopCharterDef.name} rule={`${shopCharterDef.rule}\nLasts the rest of the run`}
                    label={`Buy Charter ${shopCharterDef.name}, $${shopCharterDef.cost}`}
                    style={dealt(onShelf.length)}
                    price={`$${shopCharterDef.cost}`} short={gold < shopCharterDef.cost} onHold={onHold} eager={teachHold}
                    onBuy={(event) => buyFor(event, shopCharterDef.cost, '.charter-art', '.run-progress-pill', () => sfx.goods(false), () => onBuyCharter(shopCharterDef.id))}>
                    <CharterArt id={shopCharterDef.id} />
                    <span className="offer-title">{breakable(shopCharterDef.name)}</span>
                  </Offer>
                </Spot>
              </div>
            ) : lay.charter && <Spot />}
            {crate && !crateOpen ? (
              <div className="goods-group" role="group" aria-label="Crate">
                <Spot shelf="Crate">
                  <Offer className="crate" title={crateLabel} rule={[crateRule, crateNote].filter(Boolean).join(' ')}
                    label={`Open ${crateLabel}, ${crate.cost ? `$${crate.cost}` : 'free'}`}
                    style={dealt(onShelf.length + (lay.charter ? 1 : 0))}
                    price={crate.cost ? `$${crate.cost}` : 'Free'} short={gold < crate.cost} onHold={onHold} eager={teachHold}
                    onBuy={(event) => {
                      if (!pays(event, crate.cost)) return;
                      sweepGoods('.curio-row .shop-offer');
                      onOpenCrate();
                    }}>
                    <CrateArt kind={crateKind} />
                  </Offer>
                </Spot>
              </div>
            ) : lay.crate && <Spot />}
          </div>
          {below > 0 && <div className="goods-shelf">
            {(apothecary.length > 0 || specimen) && (
              <div className="goods-group" role="group" aria-label="Apothecary">
                {apothecary.map((item, i) => {
                  const { name, rule } = REAGENTS[item.reagent];
                  return (
                    <Spot key={`${rerollCost}-${item.id}`} shelf={i ? undefined : 'Apothecary'} {...laidLate('apothecary')}>
                      <Offer className="reagent-offer" title={name} rule={rule}
                        label={item.purchased ? `${name}, bought` : `Buy ${name}, $${item.cost}`}
                        style={dealt(above + i)}
                        price={item.purchased ? 'Bought' : `$${item.cost}`} sold={item.purchased} short={!item.purchased && gold < item.cost}
                        onHold={onHold} eager={teachHold} onBuy={(event) => buyJar(event, item.id, item.cost)}>
                        <ReagentArt id={item.reagent} />
                        <span className="offer-title">{name}</span>
                      </Offer>
                    </Spot>
                  );
                })}
                {specimen && (
                  <Spot key={`${rerollCost}-${specimen.id}`} shelf={apothecary.length ? undefined : 'Apothecary'} {...laidLate('apothecary')}>
                    <Offer className="is-specimen" title={specimenName} rule={`Joins your deck. ${specimenRule}`}
                      label={specimen.purchased ? `${specimenName}, taken` : specimen.cost ? `Buy ${specimenName}, $${specimen.cost}` : `Take ${specimenName}`}
                      style={dealt(above + apothecary.length)}
                      price={specimen.purchased ? specimen.cost ? 'Bought' : 'Taken' : specimen.cost ? `$${specimen.cost}` : 'Free'} sold={specimen.purchased} short={!specimen.purchased && gold < specimen.cost}
                      onHold={onHold} eager={teachHold}
                      onBuy={(event) => buyFor(event, specimen.cost, '.specimen-card', '[data-deck]', () => sfx.cardSelect(false), onBuySpecimen)}>
                      <span className="p-card specimen-card" style={elementVars(specimen.card)} aria-hidden="true"><CardFace card={specimenCard!} preview /></span>
                    </Offer>
                  </Spot>
                )}
              </div>
            )}
            {shrineOffers.length > 0 && (
              <div className="goods-group" role="group" aria-label="Tomes">
                {shrineOffers.map((item, i) => {
                  const { name } = POKER_HAND_DEFS[item.patternKey];
                  return (
                    <Spot key={`${rerollCost}-${item.id}`} shelf={i ? undefined : 'Tomes'} {...laidLate('tomes')}>
                      <Offer className="tome" title={`Tome of ${name}`} rule={tomeRule(item.patternKey)}
                        label={item.purchased ? `Studied ${name}` : `Study Tome of ${name}, $${item.cost}`}
                        style={dealt(above + below - shrineOffers.length + i)}
                        price={item.purchased ? 'Studied' : `$${item.cost}`} sold={item.purchased} short={!item.purchased && gold < item.cost}
                        onHold={onHold} eager={teachHold} onBuy={(event) => study(event, item.id, item.cost)}>
                        <img className="tome-cover" src={tomeCoverOf(item.patternKey)} alt="" decoding="sync" draggable={false} />
                        <span className="offer-title"><RichEffectText text={name} /></span>
                      </Offer>
                    </Spot>
                  );
                })}
              </div>
            )}
          </div>}
        </div>
      </div>

      {open !== null && using && (
        <div className="shop-detail" key={open}>
          <h2 className="shop-detail-name">{using.name}</h2>
          <p className="shop-detail-rule" role="status">
            {using.effect.kind === 'distil' && targets.length === 1
              ? `${cardName(shopSample.find((c) => c.uid === targets[0])!)} becomes a copy of the second.`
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
          ) : <p className="shop-detail-when">Only works in a fight.</p>}
          <div className="shop-actions">
            {shopSample.length > 0 && using.targets > (using.needs ?? 1) && (
              <button type="button" className="arcade-btn is-next" disabled={!ready} onClick={() => apply(targets)}>{using.verb}</button>
            )}
            <button type="button" className="arcade-btn shop-action-btn shop-put-back" onClick={() => {
              putDown();
              opener.current?.focus();
            }}>Put Back</button>
          </div>
        </div>
      )}

      <div className="shop-carried" data-full={refusal ?? undefined}>
        <FullStatus full={refusal} />
        <CurioShelf
          relics={relics}
          boundIds={boundCurios}
          standing={standing}
          seats={maxCurios}
          trade={drag}
          onMove={onMoveCurio}
          foot={(r) => <SellTag name={curioName(r)} price={sellPrice(r)} bound={boundCurios.includes(r.id)}
            onSell={(event) => sell(event, '.curio-seat-face', () => onSellCurio(r.id))} />}
        />
        <Satchel
          reagents={satchel}
          active={open}
          preferredPlacement="top"
          seats={apothecary.length ? maxSatchel : 0}
          onPick={(slot, button) => show(slot, button)}
          foot={(id, slot) => <SellTag name={REAGENTS[id].name} price={jarPrice(slot)}
            onSell={(event) => sell(event, '.satchel-slot > *', () => onSellReagent(slot))} />}
        />
      </div>

      <button type="button" className="arcade-btn is-next shop-next" disabled={crateOpen} onClick={onNextEncounter}>
        {boss ? `Face the ${boss.name.replace(/^The /, '')}` : 'Next Fight'}
      </button>
    </section>
  );
}
