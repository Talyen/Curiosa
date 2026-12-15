import { useEffect, useState } from 'react';
import { ArrowRight, Backpack, BookMarked, Coins, RefreshCw } from 'lucide-react';
import { MAX_RELICS } from '../game/data';
import { POKER_HAND_DEFS } from '../game/pokerEngine';
import { HandKind, Relic } from '../game/types';
import { RelicIcon } from './RelicIcon';
import { RichEffectText } from './RichEffectText';
import { SmartTooltip } from './SmartTooltip';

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
  bounty,
  onBuyRelic,
  onBuyShrine,
  onRerollShop,
  onOpenRelics,
  onNextEncounter,
}: ShopPanelProps) {
  const slotsFull = relics.length >= MAX_RELICS;
  // Count the purse up from what you walked in with, so the bounty lands as coins arriving.
  const [shownGold, setShownGold] = useState(bounty?.from ?? gold);
  const [ledgerVisible, setLedgerVisible] = useState(Boolean(bounty));
  useEffect(() => {
    const from = shownGold;
    if (from === gold) return;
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

  return (
    <section className="shop-felt">
      {/* Centered Shop Title + Gold Pill */}
      <div className="shop-header-centered">
        <h1 className="shop-heading">Shop</h1>
        <div className="shop-gold-pill-badge" aria-label={`Gold balance: $${gold}`}>
          <Coins size={16} />
          <span>${shownGold}</span>
        </div>
        {bounty && (
          <div className={`shop-bounty-ledger ${ledgerVisible ? 'is-visible' : ''}`} aria-hidden={!ledgerVisible}>
            <span>+${bounty.reward} bounty</span>
            {bounty.unusedPlays > 0 && (
              <span>+${bounty.unusedPlays} for {bounty.unusedPlays === 1 ? 'an unused play' : `${bounty.unusedPlays} unused plays`}</span>
            )}
          </div>
        )}
      </div>

      {/* Physical 3:4 Card Spread on the Felt (Hover Tooltips Only) */}
      <div className="shop-card-spread">
        <div className="shop-group">
          <div className="shop-group-label">Curios</div>
          <div className="shop-cards-row">
            {shopRelics.every(r => !r) ? (
              <div className="shop-empty-note">Sold out</div>
            ) : (
              shopRelics.map((relic, index) => {
                if (!relic) return <div key={index} className="shop-card-slot vacant" aria-hidden="true" />;
                const canBuy = gold >= relic.cost && !slotsFull;
                return (
                  <div key={relic.id} className="shop-card-slot">
                    <SmartTooltip
                      content={
                        <>
                          <div className="relic-tooltip-head">
                            <strong>{relic.name}</strong>
                            <span className={`rarity-pill rarity-${relic.rarity}`}>
                              {relic.rarity}
                            </span>
                          </div>
                          <p>
                            <RichEffectText text={relic.description} />
                          </p>
                        </>
                      }
                    >
                      <div
                        className={`relic-art-card is-shop-card rarity-${relic.rarity}`}
                        style={{ '--relic-accent': relic.accent } as React.CSSProperties}
                        tabIndex={0}
                      >
                        <span className="shop-price-pill">${relic.cost}</span>
                        <div className="relic-art-inner">
                          <div className="relic-art-frame">
                            <RelicIcon name={relic.icon} size={36} />
                          </div>
                          <div className="relic-art-name">{relic.name}</div>
                        </div>
                      </div>
                    </SmartTooltip>

                    <button
                      type="button"
                      className="shop-action-btn"
                      disabled={!canBuy}
                      onClick={() => onBuyRelic(relic)}
                    >
                      {slotsFull ? 'Full' : 'Buy'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="shop-spread-divider" aria-hidden="true" />

        <div className="shop-group">
          <div className="shop-group-label">Tomes</div>
          <div className="shop-cards-row">
            {shrineOffers.map((offer) => {
              const def = POKER_HAND_DEFS[offer.patternKey];
              const canBuy = gold >= offer.cost && !offer.purchased;
              return (
                <div key={offer.id} className="shop-card-slot">
                  <SmartTooltip
                    content={
                      <>
                        <div className="relic-tooltip-head">
                          <strong>Tome of {def.name}</strong>
                        </div>
                        <p>
                          For this run, grants <strong className="tt-blue">+{def.levelPower} Dmg</strong>{' '}
                          &amp; <strong className="tt-red">+{def.levelMult} Mult</strong>.
                        </p>
                      </>
                    }
                  >
                    <div
                      className={`relic-art-card is-shop-card is-shrine-card ${
                        offer.purchased ? 'is-sold' : ''
                      }`}
                      tabIndex={0}
                    >
                      {!offer.purchased && <span className="shop-price-pill">${offer.cost}</span>}
                      <div className="relic-art-inner">
                        <div className="relic-art-frame is-shrine-art">
                          <BookMarked size={34} />
                        </div>
                        <div className="relic-art-name">{def.name}</div>
                      </div>
                    </div>
                  </SmartTooltip>

                  <button
                    type="button"
                    className="shop-action-btn"
                    disabled={!canBuy}
                    onClick={() => onBuyShrine(offer.id)}
                  >
                    {offer.purchased ? 'Studied' : 'Study'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Balanced Bottom Dock: Reroll + Continue Centered, Relic Bag Right */}
      <div className="shop-dock">
        <div className="shop-dock-left" />

        <div className="shop-dock-center">
          <button
            type="button"
            className="arcade-btn is-reroll"
            disabled={gold < rerollCost}
            onClick={onRerollShop}
          >
            <RefreshCw size={15} />
            <span>Reroll ${rerollCost}</span>
          </button>

          <button type="button" className="arcade-btn is-next" onClick={onNextEncounter}>
            <span>Continue</span>
            <ArrowRight size={16} />
          </button>
        </div>

        <div className="shop-dock-right">
          {relics.length > 0 && <button type="button" className="relic-bag-btn" onClick={onOpenRelics}>
            <Backpack size={15} />
            <span>Curios</span>
            <span className="bag-count-pip">{relics.length}</span>
          </button>}
        </div>
      </div>
    </section>
  );
}
