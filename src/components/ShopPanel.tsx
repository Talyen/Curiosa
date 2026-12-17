import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Backpack, Coins, RefreshCw, X } from 'lucide-react';
import { prefersReducedMotion } from '../motion';
import { POKER_HAND_DEFS } from '../game/pokerEngine';
import { HandKind, Relic } from '../game/types';
import { CurioArt } from './CurioArt';
import { RichEffectText } from './RichEffectText';
import './shop.css';

export interface ShrineOffer {
  id: string;
  patternKey: HandKind;
  cost: number;
  purchased: boolean;
}

interface ShopPanelProps {
  gold: number;
  relics: Relic[];
  shopRelics: (Relic | null)[];
  shrineOffers: ShrineOffer[];
  rerollCost: number;
  maxCurios: number;
  /** The tier of the next fight is known; only the opponent is hidden. */
  nextIsBoss: boolean;
  bounty: { from: number; reward: number; unusedPlays: number } | null;
  onBuyRelic: (relic: Relic) => void;
  onBuyShrine: (offerId: string) => void;
  onRerollShop: () => void;
  onOpenRelics: () => void;
  onNextEncounter: () => void;
}

export function ShopPanel({
  gold,
  relics,
  shopRelics,
  shrineOffers,
  rerollCost,
  maxCurios,
  nextIsBoss,
  bounty,
  onBuyRelic,
  onBuyShrine,
  onRerollShop,
  onOpenRelics,
  onNextEncounter,
}: ShopPanelProps) {
  const slotsFull = relics.length >= maxCurios;
  // Count the purse up from what you walked in with, so the bounty lands as coins arriving.
  const [shownGold, setShownGold] = useState(bounty?.from ?? gold);
  const [ledgerVisible, setLedgerVisible] = useState(Boolean(bounty));
  useEffect(() => {
    const from = shownGold;
    if (from === gold) return;
    if (prefersReducedMotion()) {
      setShownGold(gold);
      return;
    }
    const start = performance.now() + (bounty && from === bounty.from ? 350 : 0);
    const duration = 650;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / duration));
      setShownGold(Math.round(from + (gold - from) * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gold]);
  useEffect(() => {
    const t = window.setTimeout(() => setLedgerVisible(false), 3200);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    if (bounty && gold !== bounty.from + bounty.reward + bounty.unusedPlays) setLedgerVisible(false);
  }, [gold, bounty]);

  const [selected, setSelected] = useState<string | null>(null);
  const shop = useRef<HTMLElement>(null);
  const selectedButton = useRef<HTMLButtonElement | null>(null);
  const relic = shopRelics.find(item => item?.id === selected);
  const tome = shrineOffers.find(item => item.id === selected && !item.purchased);
  const hand = tome && POKER_HAND_DEFS[tome.patternKey];
  const offer = relic ?? tome;
  const full = Boolean(relic && slotsFull);

  const inspect = (id: string, button: HTMLButtonElement) => {
    selectedButton.current = button;
    setSelected(selected === id ? null : id);
    setLedgerVisible(false);
  };

  useEffect(() => {
    if (!selected) return;
    const dismiss = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      setSelected(null);
      selectedButton.current?.focus({ preventScroll: true });
    };
    window.addEventListener('keydown', dismiss);
    return () => window.removeEventListener('keydown', dismiss);
  }, [selected]);

  const purchase = () => {
    if (relic) onBuyRelic(relic);
    if (tome) onBuyShrine(tome.id);
    setSelected(null);
    if (document.documentElement.dataset.keyboard) {
      requestAnimationFrame(() => {
        const next = shop.current?.querySelector<HTMLButtonElement>('.shop-offer:not(:disabled), .shop-footer .is-next');
        next?.focus();
      });
    }
  };

  return (
    <section ref={shop} className="shop-felt" aria-labelledby="shop-title"
      onClick={event => {
        if (!(event.target as Element).closest('button, .shop-detail')) setSelected(null);
      }}>
      {relics.length > 0 && (
        <button type="button" className="relic-bag-btn" onClick={onOpenRelics}>
          <Backpack size={16} /> Curios <span className="bag-count-pip">{relics.length}</span>
        </button>
      )}
      <header className="shop-header">
        <h1 className="shop-heading" id="shop-title">Curio Shop</h1>
        <div className="shop-gold" aria-label={`Gold balance: $${gold}`}>
          <Coins size={20} /> ${shownGold}
        </div>
        {bounty && (
          <div className={`shop-bounty ${ledgerVisible ? 'is-visible' : ''}`} aria-hidden={!ledgerVisible}>
            +${bounty.reward} bounty
            {bounty.unusedPlays > 0 && ` · +$${bounty.unusedPlays} for ${bounty.unusedPlays === 1 ? 'an unused play' : `${bounty.unusedPlays} unused plays`}`}
          </div>
        )}
      </header>

      <div className="shop-display">
        <div className="curio-row" role="group" aria-label="Curios for sale">
          {shopRelics.map((item, i) => item ? (
            <button key={item.id} type="button" className="shop-offer curio"
              style={{ '--accent': item.accent, '--deal-delay': `${i * 45}ms` } as React.CSSProperties}
              aria-label={`Inspect ${item.name}, $${item.cost}`}
              aria-pressed={selected === item.id}
              onClick={event => inspect(item.id, event.currentTarget)}>
              <CurioArt relic={item} />
              <span className="offer-title">{item.name}</span>
              <span className="offer-price">${item.cost}</span>
            </button>
          ) : <div key={i} className="curio vacant" aria-hidden="true" />)}
          {shopRelics.every(item => !item) && <span className="shelf-empty">Sold out</span>}
        </div>
        {shrineOffers.length > 0 && <div className="tome-row" role="group" aria-label="Tomes for sale">
          {shrineOffers.map(item => {
            const name = POKER_HAND_DEFS[item.patternKey].name;
            return (
              <button key={item.id} type="button" className="shop-offer tome"
                aria-label={item.purchased ? `Studied ${name}` : `Inspect Tome of ${name}, $${item.cost}`}
                disabled={item.purchased} aria-pressed={selected === item.id}
                onClick={event => inspect(item.id, event.currentTarget)}>
                <span className="binding" aria-hidden="true" />
                <span className="tome-label">Tome of</span>
                <span className="offer-title">{name}</span>
                <span className="offer-price">{item.purchased ? 'Studied' : `$${item.cost}`}</span>
              </button>
            );
          })}
        </div>}
      </div>

      <footer className="shop-footer">
        {offer ? (
          <div className="shop-detail" key={selected}>
            <div role="status">
              {relic && <span className={`rarity-pill rarity-${relic.rarity}`}>{relic.rarity}</span>}
              {relic && <RichEffectText text={relic.description} />}
              {hand && <RichEffectText text={`{b:+${hand.levelPower} Dmg} and {r:+${hand.levelMult} Mult} for ${hand.name} this run.`} />}
            </div>
            <div className="shop-actions">
              <button className="shop-action-btn arcade-btn" type="button"
                disabled={full || gold < offer.cost} onClick={purchase}>
                {full ? 'Curios full' : gold < offer.cost ? `Need $${offer.cost - gold} more` : `${relic ? 'Buy' : 'Study'} $${offer.cost}`}
              </button>
              <button type="button" className="icon-close-btn" aria-label="Cancel inspection"
                onClick={() => { setSelected(null); selectedButton.current?.focus(); }}><X size={18} /></button>
            </div>
          </div>
        ) : (
          <div className="shop-actions">
            <button type="button" className="arcade-btn is-reroll"
              disabled={gold < rerollCost} onClick={onRerollShop}>
              <RefreshCw size={16} /> Reroll ${rerollCost}
            </button>
            <button type="button" className="arcade-btn is-next" onClick={onNextEncounter}>
              {nextIsBoss ? 'Face the Boss' : 'Continue'} <ArrowRight size={16} />
            </button>
          </div>
        )}
      </footer>
    </section>
  );
}
