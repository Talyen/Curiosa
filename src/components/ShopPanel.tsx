import { Undo2 } from 'lucide-react';
import { createPortal } from 'react-dom';
import { type CSSProperties, type MouseEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { sfx } from '../audio';
import { isKey } from '../bindings';
import { topDialog } from '../dialogs';
import { arriveFrom, FLIGHT_MS, sendTo, tugged, shake, sweepLater, swell, thump } from '../flight';
import { haptic } from '../haptics';
import { useClaimedTouch } from '../useClaimedTouch';
import { useShopDrag } from '../useShopDrag';
import { curioName, curioRule, curioTitle, slotsUsed } from '../game/finishes';
import { handAtLevel, playsByLevel, POKER_HAND_DEFS, raisedNames } from '../game/pokerEngine';
import { type ApothecaryOffer, REAGENTS, type ReagentDef, type ReagentEffect, type ReagentId, type Specimen } from '../game/reagents';
import { type Bounty, type Crate, type CrateKind, isCrateOpen, type TomeOffer } from '../game/run';
import type { CardSpec, DeckId, Enemy, FinishId, HandKind, NewShelf, Relic } from '../game/types';
import { cardChanges, treatmentEffects } from '../game/treatments';
import { CardFace } from './CardFace';
import { cardName, elementVars } from './PlayingCard';
import { payoutMs, Purse } from './Purse';
import { Settle } from './Settle';
import { CurioShelf } from './CurioShelf';
import { CurioArt } from './CurioArt';
import { CurioHand, CurioNow, ReagentCards } from './KeywordCards';
import { ReagentArt } from './ReagentArt';
import { ReagentBench } from './ReagentBench';
import { Satchel } from './Satchel';
import { extractGlossary } from './RichEffectText';
import { PILE_ROOM, PursePile } from './PursePile';
import { ShopBoss } from './ShopBoss';
import { Tooltip } from './Tooltip';
import { CrateArt } from './ShopArt';
import { CrateRoom, type CrateThing } from './CrateRoom';
import { tellKeeper } from '../keeper';
import { KeeperPainting } from './KeeperPainting';
import { crateRoom } from '../rooms';
import { Meanings, TooltipText } from './TooltipText';
import './shop.css';

const tomeCovers = import.meta.glob<string>('../assets/tomes/*.webp', {
  eager: true, query: '?url', import: 'default',
});
const tomeCoverOf = (kind: HandKind) => tomeCovers[`../assets/tomes/${kind}.webp`];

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
  /** A sealed crate, or what was in it once it is open. */
  crate: Crate | null;
  /** Owned Curio IDs that are Bound (Omen VI) and cannot be sold. */
  boundCurios: string[];
  /** Shop Curio IDs that are Bound (Omen VI). */
  shopBoundCurios: string[];
  /** Seeded deck sample for applying a reagent directly in the shop. */
  shopSample: CardSpec[];
  satchel: ReagentId[];
  /** Times the shelves have been restocked here, which is when goods are dealt again. */
  restocked: number;
  rerollCost: number;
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
  /** Whoever is fought next. The way forward names them, and a boss waits across the table as well. */
  next: Enemy | null;
  onInspectBoss: () => void;
  bounty: Bounty | null;
  /** What a shelf that has just opened sells. */
  newShelf: NewShelf | null;
  onBuyRelic: (id: string) => void;
  onBuyShrine: (offerId: string, from: DOMRect) => void;
  onBuyReagent: (offerId: string) => void;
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

type Press = MouseEvent<HTMLButtonElement>;

/** One thing for sale. A press buys it and resting on it says what it does. Under a finger the first tap says so, and a second tap or a drag buys it. */
function Offer({ title, rule, label, className, style, price, sold, short, finish, told, shows, onBuy, to, children }: {
  title: string;
  rule: string;
  label: string;
  className: string;
  style?: CSSProperties;
  price?: string;
  sold?: boolean;
  /** A finished Curio lands by itself, with some weight. */
  finish?: FinishId;
  /** The purse can't reach it. */
  short?: boolean;
  /** Its name and rule are already read beside it, so a tap takes it, and holding it only explains its special words. */
  told?: boolean;
  /** What it does to a card, drawn on one. */
  shows?: ReactNode;
  onBuy: (event: Press) => void;
  /** Where it will go. A free place there lights while a finger reads this, since a second tap or a drag sends it there. */
  to?: Full;
  children: ReactNode;
}) {
  return (
    <Tooltip triggerMode={told ? 'long-press' : 'tap'} preferred="top" disabled={sold || (told && !shows && !extractGlossary(rule).length)}
      content={told ? <TooltipText title={title}><Meanings rule={rule} />{shows}</TooltipText> : <TooltipText title={title} rule={rule}>{shows}</TooltipText>}>
      <button type="button" className={`shop-offer ${className}`} style={style} aria-label={label}
        disabled={sold} aria-disabled={short || undefined} data-short={short || undefined} data-to={to} data-cost={price?.replace(/\D/g, '')} data-finish={finish} onClick={onBuy}>
        {children}
        {finish && <span className="find-ripple" aria-hidden="true"><i /></span>}
        {price && <span className="offer-price">{price}</span>}
      </button>
    </Tooltip>
  );
}

const watchRoom = (changed: () => void) => {
  const query = window.matchMedia(PILE_ROOM);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
};

const crateName = (crate: Crate | null) =>
  crate?.kind === 'apothecary' ? 'Apothecary Crate' : crate?.kind === 'tome' ? 'Tome Crate' : 'Sealed Crate';

/** A place among the goods. It is held once what lay there is gone. */
function Spot({ children, ...late }: { children?: ReactNode; 'data-late'?: string }) {
  return (
    <div className="goods-spot" {...late}>
      {children ?? <div className="goods-gap" aria-hidden="true" />}
    </div>
  );
}

/** What has no room for more. */
type Full = 'shelf' | 'satchel';

/** Seen as a shake and lit prices, so only a screen reader needs it in words. */
function FullStatus({ full }: { full: Full | null }) {
  return <p className="sr-only" role="status">{full && `Your ${full} is full.`}</p>;
}

/** Lies along the foot of something carried while it is picked. A press sells it. */
function SellTag({ name, price, bound, onSell }: { name: string; price: number; bound?: boolean; onSell: (event: Press) => void }) {
  return bound ? <span className="sell-tag is-bound">Bound</span> : (
    <button type="button" className="sell-tag" aria-label={`Sell ${name}, $${price}`} onClick={onSell}>
      <span><span className="sell-word">Sell </span>${price}</span>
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
  shopRelics,
  shrineOffers,
  apothecary,
  specimen,
  crate,
  boundCurios,
  shopBoundCurios,
  shopSample,
  satchel,
  restocked,
  rerollCost,
  pokerLevels,
  handsPlayed,
  multScale,
  standing,
  sellPrice,
  jarPrice,
  maxCurios,
  maxSatchel,
  next,
  onInspectBoss,
  bounty,
  newShelf,
  onBuyRelic,
  onBuyShrine,
  onBuyReagent,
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
  /** An open crate has a room of its own over the shop until one thing is taken or all are left. */
  const crateOpen = isCrateOpen(crate);
  const unpacked = crate?.items ?? null;
  const slotsFull = slotsUsed(relics) >= maxCurios;
  const purse = useRef<HTMLSpanElement>(null);
  const [opened] = useState(() => ({ restocked, paying: payoutMs(bounty) }));
  // A shelf that has just opened is laid out last, after the bounty has poured and the rest is dealt, so it is seen to be new.
  const [shelfTold, setShelfTold] = useState(false);
  const laidLate = (shelf: NewShelf) => (newShelf === shelf ? { 'data-late': shelfTold ? 'laid' : 'waiting' } : {});
  useEffect(() => {
    if (!newShelf) return;
    const telling = window.setTimeout(() => {
      setShelfTold(true);
      sfx.unlock(2);
    }, Math.max(1050, opened.paying * speedScale));
    return () => window.clearTimeout(telling);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newShelf]);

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
      const room = shop.current?.querySelector('.crate-room:not([data-done])') ?? shop.current;
      room?.querySelector<HTMLButtonElement>('.shop-offer:not(:disabled), .shop-next')?.focus();
    });
  };
  useClaimedTouch(shop, '.shop-offer, .satchel-slot, [data-curio]');
  const drag = useShopDrag(shop, [gold, relics, satchel, shopRelics, shrineOffers, apothecary, specimen, crate]);
  const opener = useRef<HTMLButtonElement | null>(null);
  const [pileSeat, setPileSeat] = useState<HTMLElement | null>(null);
  const roomy = useSyncExternalStore(watchRoom, () => window.matchMedia(PILE_ROOM).matches);
  const boss = next?.isBoss ? next : null;
  const carried = typeof open === 'number' ? satchel[open] : undefined;
  const using = carried && REAGENTS[carried];
  /** One just used, while what it did is still being shown. The run has already moved on. */
  const [used, setUsed] = useState<{ using: ReagentDef; cards: CardSpec[]; chosen: string[] } | null>(null);
  const bench = used?.using ?? using;
  // Nothing under it can be reached until it is put away. A crate leaves what is carried in reach, to be sold for room.
  const benched = Boolean(bench);
  useLayoutEffect(() => {
    if (!(benched || crateOpen) || !shop.current) return;
    const covered = benched ? ':not(.shop-detail)' : '.shop-display, .shop-keeper, .shop-next';
    const under = [...shop.current.children].filter((el): el is HTMLElement => el instanceof HTMLElement && el.matches(covered));
    under.forEach((el) => { el.inert = true; });
    return () => under.forEach((el) => { el.inert = false; });
  }, [benched, crateOpen]);
  // Then the slot it came from is taken up again.
  useLayoutEffect(() => {
    if (!benched) return;
    return () => {
      if (document.documentElement.dataset.keyboard && opener.current?.isConnected) opener.current.focus({ preventScroll: true });
    };
  }, [benched]);
  const crateKind = crate?.kind ?? 'curio';
  const crateLabel = crateName(crate);
  const crateRule = crateKind === 'apothecary'
    ? 'Holds 3 Reagents. You keep one.'
    : crateKind === 'tome'
      ? 'Holds 3 Tomes. You keep one.'
      : 'Holds 3 Curios. You keep one.';
  const crateNote = crateKind === 'curio' && 'More often finished.';
  /** The card for sale as the deck would hold it. It has no uid until it is bought. */
  const specimenCard = specimen && { ...specimen.card, uid: '' };
  const specimenName = specimenCard ? cardName(specimenCard) : '';
  const specimenRule = specimenCard ? cardChanges(specimenCard, undefined, treatmentEffects(relics)).map((c) => c.rule).join(' ') : '';
  /** Where the crate stood when it was opened. */
  const crateFrom = useRef<DOMRect | null>(null);
  /** One just emptied, while what was left in it drops away. The run has already moved on. */
  const [emptied, setEmptied] = useState<{ name: string; kind: CrateKind; things: CrateThing[]; taken: string } | null>(null);
  useEffect(() => {
    if (!emptied) return;
    crateFrom.current = null;
    const gone = window.setTimeout(() => setEmptied(null), 320 * speedScale);
    return () => window.clearTimeout(gone);
  }, [emptied, speedScale]);
  const effectOf = (item: Relic) => [curioRule(item), standing(item)].filter(Boolean).join('\n');
  const teaches = (kind: HandKind) => {
    const level = pokerLevels[kind] ?? 1;
    const [from, to] = [handAtLevel(kind, level, multScale), handAtLevel(kind, level + 1, multScale)];
    return `{b:+${to.power - from.power} Power} {r:+${to.mult - from.mult} Mult} (${POKER_HAND_DEFS[kind].name}).`;
  };
  /** Studying is a bet on a hand, so it says how the run has treated that hand so far. */
  const studied = (kind: HandKind) => {
    const times = playsByLevel(handsPlayed)[kind] ?? 0;
    return `To level ${(pokerLevels[kind] ?? 1) + 1}. ${times ? `Played ${times === 1 ? 'once' : `${times} times`}.` : 'Not played yet.'}`;
  };
  const tomeRule = (kind: HandKind) => {
    const also = raisedNames(kind, handsPlayed)[1];
    return [teaches(kind), studied(kind), also && `${also} rises with it.`].filter(Boolean).join(' ');
  };
  const satchelFull = satchel.length >= maxSatchel;
  const noRoomFor = (item: Relic) => slotsFull && item.finish !== 'weightless';

  // A crate leaves its place behind, so nothing beside it moves or changes size.
  const [lay] = useState({ crate: Boolean(crate) });
  const above = shopRelics.length + (lay.crate ? 1 : 0);
  const below = apothecary.length + (specimen ? 1 : 0) + shrineOffers.length;
  // The Curios stand in front of the smaller goods, and take their room while there are none.
  const counter = below + (lay.crate ? 1 : 0);
  /** A finished Curio is dealt after everything else, into a place left open for it. */
  const turnOf = (i: number) => (shopRelics[i]?.finish ? above + below + 2 + shopRelics.slice(0, i).filter((r) => r?.finish).length * 4 : i);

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
  };

  // One press is one deal. A double press, a held key or the end of a press on the last screen must not spend again
  // on whatever has just slid beneath it.
  const pressed = useRef({ x: -1, y: -1, at: 0 });
  const [acceptsAt] = useState(() => performance.now() + 300);
  const again = (event: Press) => {
    const now = performance.now();
    const last = pressed.current;
    pressed.current = { x: event.clientX, y: event.clientY, at: now };
    // A drag presses from nowhere, and nobody drags twice by accident.
    return now < acceptsAt || (event.isTrusted && now - last.at < 350 && Math.hypot(event.clientX - last.x, event.clientY - last.y) < 24);
  };

  /** Shakes what stands in the way. When that is a full shelf or satchel, what is in it lights its price to be sold. */
  const refusing = useRef(0);
  useEffect(() => () => window.clearTimeout(refusing.current), []);
  const refuse = (what: Element | null | undefined, why: Full | null = null) => {
    sfx.refuse();
    haptic.refuse();
    tellKeeper('refuse');
    shake(what);
    window.clearTimeout(refusing.current);
    setRefusal(why);
    if (why) what?.querySelectorAll('button.sell-tag').forEach((tag, i) => swell(tag, 1.16, 120 + i * 50));
    if (why) refusing.current = window.setTimeout(() => setRefusal(null), 3200);
  };

  const apply = (uids: string[]) => {
    if (typeof open !== 'number' || !using) return;
    setUsed({ using, cards: shopSample, chosen: uids });
    onUseReagent(open, uids, using.effect);
    shut();
  };
  /** Choosing never uses it. One that takes a single card moves to the next. */
  const chooseCard = (uid: string) => {
    if (!using) return;
    const moves = using.targets === 1;
    if (!targets.includes(uid) && !moves && targets.length >= using.targets) {
      refuse(shop.current?.querySelector(`[data-uid="${uid}"]`));
      return;
    }
    const next = targets.includes(uid) ? targets.filter((id) => id !== uid) : moves ? [uid] : [...targets, uid];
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
    tellKeeper('buy');
    setRefusal(null);
    shut();
    focusNextControl();
    return true;
  };
  /** A Curio comes down with some weight, and the pile gives under it. */
  const landCurio = (id: string) => {
    sfx.curioLands();
    haptic.press();
    const seat = shop.current?.querySelector(`[data-curio="${id}"]`);
    thump(seat?.querySelector('.curio-seat-face'), seat?.closest('.curio-shelf'));
  };
  const buyRelic = (event: Press, item: Relic) => {
    if (!pays(event, unpacked ? 0 : item.cost, noRoomFor(item) && 'shelf')) return;
    bought.current = { from: event.currentTarget.getBoundingClientRect(), seat: `[data-curio="${item.id}"]`, land: () => landCurio(item.id) };
    empty(item.id);
    onBuyRelic(item.id);
  };
  const buyJar = (event: Press, id: string, cost: number) => {
    if (!pays(event, cost, satchelFull && 'satchel')) return;
    bought.current = { from: event.currentTarget.getBoundingClientRect(), seat: `.satchel > :nth-child(${satchel.length + 1}) .satchel-slot`, land: () => sfx.glass() };
    empty(id);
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
  /** A Tome is taken up where it lies. What it teaches is shown over the whole table. */
  const study = (event: Press, id: string, cost: number) => {
    if (!pays(event, cost)) return;
    const cover = (event.currentTarget.querySelector('.tome-cover') ?? event.currentTarget).getBoundingClientRect();
    empty(id);
    onBuyShrine(id, cover);
  };

  const crateThings: CrateThing[] = unpacked ? unpacked.filter((item) => item !== null).map((item) => {
    const rule = [effectOf(item), shopBoundCurios.includes(item.id) && 'Bound: cannot be sold once taken.'].filter(Boolean).join('\n');
    return { id: item.id, name: curioTitle(item), rule, find: Boolean(item.finish), picture: (
      <Offer to="shelf" className={`curio ${item.finish ? 'is-find' : ''}`} finish={item.finish} title={curioTitle(item)} rule={rule} label={`Take ${curioName(item)}`} style={{ '--accent': item.accent } as CSSProperties} told shows={<CurioHand id={item.id} />}
        onBuy={(event) => buyRelic(event, item)}><CurioArt relic={item} /></Offer>
    ) };
  }) : crate?.reagents ? crate.reagents.map((reagent, i) => {
    const [id, { name, rule }] = [`crate-reagent-${i}`, REAGENTS[reagent]];
    return { id, name, rule, picture: (
      <Offer to="satchel" className="reagent-offer" title={name} rule={rule} label={`Take ${name}`} told shows={<ReagentCards id={reagent} />} onBuy={(event) => buyJar(event, id, 0)}><ReagentArt id={reagent} /></Offer>
    ) };
  }) : (crate?.tomes ?? []).map((kind, i) => {
    const [id, { name }] = [`crate-tome-${i}`, POKER_HAND_DEFS[kind]];
    return { id, name, rule: tomeRule(kind), picture: (
      <Offer className="tome" title={`Tome of ${name}`} rule={tomeRule(kind)} label={`Study Tome of ${name}`} told onBuy={(event) => study(event, id, 0)}>
        <img className="tome-cover" src={tomeCoverOf(kind)} alt="" decoding="sync" draggable={false} />
      </Offer>
    ) };
  });
  /** What the room holds: an open crate, or one that has just been emptied. */
  const room = crateOpen ? { name: crateLabel, kind: crateKind, things: crateThings } : emptied;
  const empty = (taken: string) => { if (crateOpen) setEmptied({ name: crateLabel, kind: crateKind, things: crateThings, taken }); };

  /** What was just sold is out of sight at once. With two jars alike, its place may be the one that stays. */
  const sold = useRef<HTMLElement | null>(null);
  const sell = (event: Press, goods: string, take: () => void) => {
    if (again(event)) return;
    const thing = event.currentTarget.parentElement?.querySelector<HTMLElement>(goods);
    if (thing) {
      sendTo(thing, purse.current, speedScale);
      thing.style.visibility = 'hidden';
      sold.current = thing;
    }
    drag.accept();
    tellKeeper('sell');
    setRefusal(null);
    shut();
    take();
    focusNextControl();
  };

  /** Whose Curios and jars lay here before a deal was taken back. What returns comes out of the purse, as it went in. */
  const undoing = useRef<{ curios: string[]; jars: ReagentId[] } | null>(null);
  const undo = () => {
    if (!canUndo) return;
    shut();
    setRefusal(null);
    undoing.current = { curios: relics.map((r) => r.id), jars: satchel };
    swept.current = sweepLater(shop.current?.querySelectorAll('[data-curio]') ?? [], shop.current, speedScale);
    onUndo?.();
  };
  useLayoutEffect(() => {
    if (sold.current) sold.current.style.visibility = '';
    sold.current = null;
    const earlier = undoing.current;
    undoing.current = null;
    if (!earlier || !purse.current) return;
    const from = purse.current.getBoundingClientRect();
    for (const { id } of relics) {
      const seat = !earlier.curios.includes(id) && shop.current?.querySelector(`[data-curio="${id}"]`);
      if (seat) arriveFrom(seat, from, speedScale);
    }
    const jar = satchel.length > earlier.jars.length
      && shop.current?.querySelectorAll('.satchel-slot:not(.is-free)')[satchel.findIndex((id, i) => id !== earlier.jars[i])];
    if (jar) arriveFrom(jar, from, speedScale);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [relics, satchel, gold]);
  const undoRef = useRef(undo);
  undoRef.current = undo;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.shiftKey || e.altKey || e.repeat || e.defaultPrevented || topDialog()) return;
      // The computer's own way to undo works whatever the game's key is.
      if (e.ctrlKey || e.metaKey ? e.key.toLowerCase() !== 'z' : !isKey(e, 'undo')) return;
      e.preventDefault();
      undoRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Goods are dealt out in turn, once the bounty has had its moment. A reroll deals them all again.
  const heardDeal = useRef(false);
  const dealt = (order: number) => ({
    '--deal-delay': `${order * 45 + (restocked === opened.restocked ? (opened.paying ? 380 : 0) : 110)}ms`,
  }) as CSSProperties;

  const crateSpot = crate && !crateOpen ? (
              <div className="goods-group" role="group" aria-label="Crate">
                <Spot>
                  <Offer className="crate" title={crateLabel} rule={[crateRule, crateNote].filter(Boolean).join(' ')}
                    label={`Open ${crateLabel}, ${crate.cost ? `$${crate.cost}` : 'free'}`}
                    style={dealt(shopRelics.length)}
                    price={crate.cost ? `$${crate.cost}` : 'Free'} short={gold < crate.cost}
                    onBuy={(event) => {
                      if (!pays(event, crate.cost)) return;
                      crateFrom.current = event.currentTarget.getBoundingClientRect();
                      onOpenCrate();
                    }}>
                    <CrateArt kind={crateKind} />
                  </Offer>
                </Spot>
              </div>
            ) : lay.crate && <Spot />;

  return (
    <section ref={shop} className="shop-felt" data-unpacking={room ? '' : undefined} data-accepts-at={acceptsAt} aria-labelledby="shop-title"
      onAnimationStart={event => {
        if (event.animationName !== 'shelfDeal') return;
        if (restocked !== opened.restocked) return sfx.goodsLaid();
        if (!bounty || heardDeal.current) return;
        heardDeal.current = true;
        sfx.shelfDeal();
      }}
      onAnimationEnd={event => {
        const find = event.target as HTMLElement;
        if (event.animationName !== 'findLands' && event.animationName !== 'crateFind') return;
        sfx.find(find.dataset.finish as FinishId);
        haptic.hit(0.2, false);
        thump(find, null);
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
      <Settle host={shop} over=".shop-detail" brought=".satchel-slot:not(.is-free)" things=".satchel, .satchel-slot, .sell-tag, .shop-detail, .shop-next, .shop-reroll" />
      <header className="shop-header">
        <h1 className="sr-only" id="shop-title">{crateOpen ? crateLabel : 'Curio Shop'}</h1>
        <Purse gold={gold} bounty={bounty} seat={pileSeat ?? purseSeat} pace={speedScale} purse={purse} />
        {undoSeat && createPortal(
          <Tooltip variant="compact" preferred="bottom" omitAriaDescription disabled={!canUndo} content="Undo (Z)">
            <button type="button" className="table-util-btn is-undo" data-undo disabled={!canUndo} onClick={() => {
              undo();
              focusNextControl();
            }} aria-label="Undo"><Undo2 size={23} /></button>
          </Tooltip>, undoSeat
        )}
      </header>

      <img className="shop-back" src={crateRoom} alt="" decoding="sync" draggable={false} />
      <KeeperPainting className="shop-keeper-art" />
      <div className="shop-display" data-bare={counter ? undefined : ''}
        style={{ '--across': shopRelics.length, '--small': Math.max(1, counter) } as CSSProperties}>
        <div className="goods">
          <div className="goods-shelf">
            <div className="curio-row" role="group" aria-label="Curios for sale">
              {shopRelics.map((item, i) => {
                if (!item) return <Spot key={i} />;
                const isBound = shopBoundCurios.includes(item.id);
                return (
                  <Spot key={`${restocked}-${item.id}`}>
                    <Offer to="shelf" className={`curio ${isBound ? 'is-bound' : ''} ${item.finish ? 'is-find' : ''}`} finish={item.finish}
                      title={curioTitle(item)} shows={<><CurioHand id={item.id} /><CurioNow standing={standing(item)} /></>}
                      rule={[curioRule(item), isBound && 'Bound: cannot be sold once bought.'].filter(Boolean).join('\n')}
                      label={`Buy ${curioName(item)}, $${item.cost}${isBound ? ', Bound' : ''}`}
                      style={{ '--accent': item.accent, ...dealt(turnOf(i)) } as CSSProperties}
                      price={`$${item.cost}`} short={gold < item.cost}
                      onBuy={(event) => buyRelic(event, item)}>
                      <CurioArt relic={item} />
                      {isBound && <span className="offer-bound">Bound</span>}
                    </Offer>
                  </Spot>
                );
              })}
              {shopRelics.every(item => !item) && <span className="shelf-empty">Sold out</span>}
            </div>
          </div>
          <div className="goods-shelf is-counter">
            {crateSpot}
            {(apothecary.length > 0 || specimen) && (
              <div className="goods-group" role="group" aria-label="Apothecary">
                {apothecary.map((item, i) => {
                  const { name, rule } = REAGENTS[item.reagent];
                  return (
                    <Spot key={`${restocked}-${item.id}`} {...laidLate('apothecary')}>
                      <Offer className="reagent-offer" to="satchel" title={name} rule={rule} shows={<ReagentCards id={item.reagent} />}
                        label={`Buy ${name}, $${item.cost}`}
                        style={dealt(above + i)}
                        price={`$${item.cost}`} sold={item.purchased} short={!item.purchased && gold < item.cost}
                        onBuy={(event) => buyJar(event, item.id, item.cost)}>
                        <ReagentArt id={item.reagent} />
                      </Offer>
                    </Spot>
                  );
                })}
                {specimen && (
                  <Spot key={`${restocked}-${specimen.id}`} {...laidLate('apothecary')}>
                    <Offer className="is-specimen" title={specimenName} rule={`Joins your deck. ${specimenRule}`}
                      label={specimen.cost ? `Buy ${specimenName}, $${specimen.cost}` : `Take ${specimenName}`}
                      style={dealt(above + apothecary.length)}
                      price={specimen.cost ? `$${specimen.cost}` : 'Free'} sold={specimen.purchased} short={!specimen.purchased && gold < specimen.cost}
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
                    <Spot key={`${restocked}-${item.id}`} {...laidLate('tomes')}>
                      <Offer className="tome" title={`Tome of ${name}`} rule={tomeRule(item.patternKey)}
                        label={`Study Tome of ${name}, $${item.cost}`}
                        style={dealt(above + below - shrineOffers.length + i)}
                        price={`$${item.cost}`} sold={item.purchased} short={!item.purchased && gold < item.cost}
                        onBuy={(event) => study(event, item.id, item.cost)}>
                        <img className="tome-cover" src={tomeCoverOf(item.patternKey)} alt="" decoding="sync" draggable={false} />
                      </Offer>
                    </Spot>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
      {/* The shopkeeper's own tag asks for other goods. It hangs in one place whatever is for sale. */}
      <div className="shop-keeper">
        <div className="shop-reroll-seat">
          <button type="button" className="shop-reroll" data-cost={rerollCost} aria-label={`Reroll, $${rerollCost}`}
            aria-disabled={gold < rerollCost || undefined} onClick={(event) => {
              if (gold < rerollCost) return refuse(event.currentTarget);
              shut();
              sfx.tag();
              tellKeeper('reroll');
              tugged(event.currentTarget.querySelector('.reroll-tag'));
              sweepGoods('.shop-offer:enabled:not(.crate)');
              onRerollShop();
            }}>
            <span className="reroll-swing"><span className="reroll-tag">Reroll<span className="reroll-cost">${rerollCost}</span></span></span>
          </button>
        </div>
        {boss && <ShopBoss boss={boss} onInspect={onInspectBoss} />}
      </div>

      {room && (
        <CrateRoom name={room.name} kind={room.kind} things={room.things} from={crateFrom.current}
          taken={crateOpen ? null : emptied!.taken} pace={speedScale}
          onLeave={() => {
            shut();
            setRefusal(null);
            empty('');
            onLeaveCrate();
            focusNextControl();
          }} />
      )}

      {bench && (
        <ReagentBench key={bench.id} using={bench} cards={used?.cards ?? shopSample} deck={deck} chosen={used?.chosen ?? targets} boss={boss} from={opener.current} pace={speedScale}
          became={used && ((uid) => shopSample.find((c) => c.uid === uid))}
          onChoose={chooseCard} onUse={() => apply(targets)} onPutBack={putDown} onDone={() => { setUsed(null); focusNextControl(); }} />
      )}

      <div className="shop-carried" data-full={refusal ?? undefined}>
        <FullStatus full={refusal} />
        <CurioShelf
          relics={relics}
          boundIds={boundCurios}
          standing={standing}
          seats={maxCurios}
          spread={refusal === 'shelf'}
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
          spread={refusal === 'satchel'}
          onPick={(slot, button) => show(slot, button)}
          foot={(id, slot) => <SellTag name={REAGENTS[id].name} price={jarPrice(slot)}
            onSell={(event) => sell(event, '.satchel-slot > *', () => onSellReagent(slot))} />}
        />
        {roomy && <PursePile gold={gold} seat={setPileSeat} />}
      </div>

      <button type="button" className="shop-next" disabled={crateOpen} onClick={onNextEncounter}>
        {next ? `Face the ${next.name.replace(/^The /, '')}` : 'Next Fight'}
      </button>
    </section>
  );
}
