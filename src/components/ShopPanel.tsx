import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { sfx } from '../audio';
import { topDialog } from '../dialogs';
import { arriveFrom, FLIGHT_MS, sendTo, swell } from '../flight';
import { prefersReducedMotion } from '../motion';
import { handAtLevel, POKER_HAND_DEFS } from '../game/pokerEngine';
import { type ApothecaryOffer, REAGENTS, type ReagentId, type Specimen } from '../game/reagents';
import { type Bounty, reagentSellValue, sellValue, type TomeOffer } from '../game/run';
import type { HandKind, Relic } from '../game/types';
import { cardChanges } from '../game/treatments';
import { CardFace } from './CardFace';
import { cardName, elementVars } from './PlayingCard';
import { CurioShelf } from './CurioShelf';
import { CurioArt } from './CurioArt';
import { ReagentArt } from './ReagentArt';
import { Satchel } from './Satchel';
import { RichEffectText, stripEffectMarkup } from './RichEffectText';
import { Tooltip } from './Tooltip';
import './shop.css';

const tomeCovers = import.meta.glob<string>('../assets/tomes/*.webp', {
  eager: true, query: '?url', import: 'default',
});

/** The shop sells reagents, but only a hand of cards can use one. */
const REAGENT_WHEN = 'Use it on your hand during a fight.';
const NO_ROOM = 'Pick up one of yours to sell it and make room.';

interface ShopPanelProps {
  speedScale: number;
  gold: number;
  relics: Relic[];
  shopRelics: (Relic | null)[];
  shrineOffers: TomeOffer[];
  apothecary: ApothecaryOffer[];
  /** A prepared card for sale, some of the time. */
  specimen: Specimen | null;
  satchel: ReagentId[];
  rerollCost: number;
  /** The run's hands: their levels, how often each was played, and the deck's Mult. */
  pokerLevels: Partial<Record<HandKind, number>>;
  handsPlayed: Partial<Record<HandKind, number>>;
  multScale: number;
  /** Where a Curio that keeps count stands now. */
  standing: (relic: Relic) => string | null;
  maxCurios: number;
  maxSatchel: number;
  /** The tier of the next fight is known; only the opponent is hidden. */
  nextIsBoss: boolean;
  bounty: Bounty | null;
  /** No run has been finished yet, so nothing has said what a Curio is. */
  firstRun: boolean;
  /** What a shelf that has just opened sells. */
  newShelf: string | null;
  onBuyRelic: (id: string) => void;
  onBuyShrine: (offerId: string) => void;
  onBuyReagent: (offerId: string) => void;
  onBuySpecimen: () => void;
  onRerollShop: () => void;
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
  gold,
  relics,
  shopRelics,
  shrineOffers,
  apothecary,
  specimen,
  satchel,
  rerollCost,
  pokerLevels,
  handsPlayed,
  multScale,
  standing,
  maxCurios,
  maxSatchel,
  nextIsBoss,
  bounty,
  firstRun,
  newShelf,
  onBuyRelic,
  onBuyShrine,
  onBuyReagent,
  onBuySpecimen,
  onRerollShop,
  onMoveCurio,
  onSellCurio,
  onSellReagent,
  onNextEncounter,
}: ShopPanelProps) {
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
    if (bounty && gold !== bounty.from + bounty.reward + bounty.unusedPlays) setLedgerVisible(false);
  }, [gold, bounty]);

  const [selected, setSelected] = useState<string | null>(null);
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
  const offer = relic ?? tome ?? jar ?? prepared;
  const fullOf = relic && slotsFull ? 'Curios' : jar && satchel.length >= maxSatchel ? 'Satchel' : null;

  const inspect = (id: string, button: HTMLButtonElement) => {
    selectedButton.current = button;
    sfx.goods(selected !== id);
    setSelected(selected === id ? null : id);
    setLedgerVisible(false);
  };
  const putDown = () => {
    if (!selected) return;
    sfx.goods(false);
    setSelected(null);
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
    setSelected(null);
    focusNextControl();
  };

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
          </div>
        )}
      </header>

      <div className="shop-display">
        <div className="curio-row" role="group" aria-label="Curios for sale">
          {shopRelics.map((item, i) => item ? (
            <Tooltip
              key={`${rerollCost}-${item.id}`}
              triggerMode="hover"
              preferred="top"
              disabled={selected === item.id}
              content={
                <>
                  <div className="curiosa-tooltip-head">
                    <strong className="curiosa-tooltip-title">{item.name}</strong>
                    <span className={`rarity-pill rarity-${item.rarity}`}>{item.rarity}</span>
                  </div>
                  <p><RichEffectText text={effectOf(item)} /></p>
                </>
              }
            >
              <button type="button" className="shop-offer curio"
                style={{ '--accent': item.accent, ...dealt(i) } as React.CSSProperties}
                aria-label={`Inspect ${item.name}, $${item.cost}`}
                aria-pressed={selected === item.id}
                data-short={gold < item.cost || undefined}
                onClick={event => inspect(item.id, event.currentTarget)}>
                <CurioArt relic={item} />
                <span className="offer-price">${item.cost}</span>
              </button>
            </Tooltip>
          ) : <div key={i} className="curio vacant" aria-hidden="true" />)}
          {shopRelics.every(item => !item) && <span className="shelf-empty">Sold out</span>}
        </div>
        <div className="goods-row" data-crowded={shrineOffers.length > 2 || undefined}>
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
                content={
                  <>
                    <div className="curiosa-tooltip-head">
                      <strong className="curiosa-tooltip-title">Tome of {name}</strong>
                    </div>
                    <p>
                      <RichEffectText text={teaches(item.patternKey)} />
                    </p>
                  </>
                }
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
                content={
                  <>
                    <div className="curiosa-tooltip-head">
                      <strong className="curiosa-tooltip-title">{name}</strong>
                    </div>
                    <p><RichEffectText text={reagentInfo.rule} /></p>
                  </>
                }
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
              content={
                <>
                  <div className="curiosa-tooltip-head">
                    <strong className="curiosa-tooltip-title">{cardName({ ...specimen.card, uid: '' })}</strong>
                  </div>
                  <p>
                    <RichEffectText text={`Joins your deck. ${cardChanges({ ...specimen.card, uid: '' }).map((c) => c.rule).join(' ')}`} />
                  </p>
                </>
              }
            >
              <button type="button" className="shop-offer reagent-offer is-specimen" style={dealt(shopRelics.length + shrineOffers.length + apothecary.length)}
                aria-label={specimen.purchased ? `${cardName({ ...specimen.card, uid: '' })}, bought` : `Inspect ${cardName({ ...specimen.card, uid: '' })}, $${specimen.cost}`}
                disabled={specimen.purchased} aria-pressed={selected === specimen.id}
                data-short={gold < specimen.cost || undefined}
                onClick={event => inspect(specimen.id, event.currentTarget)}>
                <span className="p-card specimen-card" style={elementVars(specimen.card)} aria-hidden="true"><CardFace card={{ ...specimen.card, uid: '' }} preview /></span>
                <span className="offer-price">{specimen.purchased ? 'Bought' : `$${specimen.cost}`}</span>
              </button>
            </Tooltip>
          )}
        </div>}
        </div>
      </div>

      <footer className="shop-footer">
        <div className="sr-only" role="status" aria-live="polite">
          {stripEffectMarkup(
            carried
              ? `${REAGENTS[carried].name}. ${REAGENTS[carried].rule} ${REAGENT_WHEN}`
              : owned ? `${owned.name}, ${owned.rarity}. ${effectOf(owned)}`
              : relic ? `${relic.name}, ${relic.rarity}. ${effectOf(relic)}${slotsFull ? ` ${NO_ROOM}` : ''}`
              : jar ? `${REAGENTS[jar.reagent].name}. ${REAGENTS[jar.reagent].rule} ${fullOf ? NO_ROOM : REAGENT_WHEN}`
              : prepared ? `${cardName({ ...prepared.card, uid: '' })} joins your deck. ${cardChanges({ ...prepared.card, uid: '' }).map((c) => c.rule).join(' ')}`
              : hand ? `Tome of ${hand.name}: ${teaches(hand.key)} ${studied(hand.key)}`
              : ''
          )}
        </div>
        {carried ? (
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
                if (jarSold) sendTo(jarSold, purse.current, speedScale);
                onSellReagent(slot);
                setSelected(null);
                focusNextControl();
              }}>Sell ${reagentSellValue(carried)}</button>
              <button type="button" className="icon-close-btn" aria-label="Cancel inspection"
                onClick={() => { putDown(); selectedButton.current?.focus(); }}>
                <X size={18} />
              </button>
            </div>
          </div>
        ) : owned ? (
          <div className="shop-detail" key={selected}>
            <div>
              <strong className="shop-detail-name">{owned.name}</strong>{' '}
              <span className={`rarity-pill rarity-${owned.rarity}`}>{owned.rarity}</span>
              <span className="shop-detail-rule"><RichEffectText text={effectOf(owned)} /></span>
            </div>
            <div className="shop-actions">
              <button className="shop-action-btn arcade-btn" type="button" onClick={() => {
                const seat = shop.current?.querySelector(`[data-curio="${owned.id}"] .curio-seat-face`);
                if (seat) sendTo(seat, purse.current, speedScale);
                onSellCurio(owned.id);
                setSelected(null);
                focusNextControl();
              }}>Sell ${sellValue(owned)}</button>
              <button type="button" className="icon-close-btn" aria-label="Cancel inspection"
                onClick={() => { putDown(); selectedButton.current?.focus(); }}><X size={18} /></button>
            </div>
          </div>
        ) : offer ? (
          <div className="shop-detail" key={selected}>
            <div>
              <strong className="shop-detail-name">
                {relic ? relic.name : jar ? REAGENTS[jar.reagent].name : prepared ? cardName({ ...prepared.card, uid: '' }) : `Tome of ${hand!.name}`}
              </strong>{' '}
              {relic && <span className={`rarity-pill rarity-${relic.rarity}`}>{relic.rarity}</span>}
              {relic && <span className="shop-detail-rule"><RichEffectText text={effectOf(relic)} /></span>}
              {relic && slotsFull && <span className="shop-detail-when">{NO_ROOM}</span>}
              {jar && <span className="shop-detail-rule"><RichEffectText text={REAGENTS[jar.reagent].rule} /></span>}
              {jar && <span className="shop-detail-when">{fullOf ? NO_ROOM : REAGENT_WHEN}</span>}
              {prepared && <span className="shop-detail-rule"><RichEffectText text={`Joins your deck. ${cardChanges({ ...prepared.card, uid: '' }).map((c) => c.rule).join(' ')}`} /></span>}
              {hand && <span className="shop-detail-rule"><RichEffectText text={teaches(hand.key)} /></span>}
              {hand && <span className="shop-detail-when">{studied(hand.key)}</span>}
            </div>
            <div className="shop-actions">
              <button className={`arcade-btn ${fullOf || gold < offer.cost ? 'shop-action-btn' : 'is-next'}`} type="button"
                disabled={Boolean(fullOf) || gold < offer.cost} onClick={purchase}>
                {fullOf ? `${fullOf} full` : gold < offer.cost ? `Need $${offer.cost - gold} more` : `${tome ? 'Study' : 'Buy'} $${offer.cost}`}
              </button>
              <button type="button" className="icon-close-btn" aria-label="Cancel inspection"
                onClick={() => { putDown(); selectedButton.current?.focus(); }}><X size={18} /></button>
            </div>
          </div>
        ) : (
          <>
          {newShelf ? <p className={`shop-detail-when shop-new-shelf ${shelfTold ? 'is-told' : ''}`}>{newShelf}</p> : firstRun && relics.length === 0 && shopRelics.some((item) => item && item.cost <= gold) && (
            <p className="shop-detail-when">Curios work in every fight. Pick one up to see how.</p>
          )}
          <div className="shop-actions">
            <button type="button" className="arcade-btn is-reroll"
              disabled={gold < rerollCost} onClick={onRerollShop}>
              Reroll ${rerollCost}
            </button>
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
