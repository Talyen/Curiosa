import { createPortal } from 'react-dom';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import { shake, swell } from '../flight';
import { haptic } from '../haptics';
import { curioRule, FINISHES, slotsUsed } from '../game/finishes';
import { handAtLevel, POKER_HAND_DEFS, raisedNames } from '../game/pokerEngine';
import { REAGENTS, type ReagentId } from '../game/reagents';
import { type Crate, isCrateOpen, reagentSellValue } from '../game/run';
import type { Enemy, HandKind, Relic } from '../game/types';
import { CurioArt } from './CurioArt';
import { CurioShelf } from './CurioShelf';
import { OpponentChoice } from './OpponentChoice';
import { ReagentArt } from './ReagentArt';
import { Satchel } from './Satchel';
import { Settle } from './Settle';
import { crateName, type Full, FullStatus, Offer, type Press, SellTag, tomeCoverOf } from './ShopPanel';
import { RichEffectText } from './RichEffectText';
import './choose-fight.css';

interface ChooseFightPanelProps {
  purseSeat: HTMLElement | null;
  gold: number;
  opponents: [Enemy, Enemy];
  rivalChosen: boolean;
  skipFor: string | null;
  skipped: string | null;
  crate: Crate | null;
  relics: Relic[];
  boundCurios: string[];
  satchel: ReagentId[];
  pokerLevels: Partial<Record<HandKind, number>>;
  handsPlayed: Partial<Record<HandKind, number>>;
  multScale: number;
  standing: (relic: Relic) => string | null;
  sellPrice: (relic: Relic) => number;
  maxCurios: number;
  maxSatchel: number;
  pinsUnlocked?: boolean;
  bitterResistance?: boolean;
  onHold: () => void;
  onChooseRival: (chosen: boolean) => void;
  onSkip: () => void;
  onStartFight: () => void;
  onBuyRelic: (id: string) => void;
  onBuyReagent: (offerId: string) => void;
  onBuyShrine: (offerId: string) => void;
  onLeaveCrate: () => void;
  onMoveCurio: (id: string, to: number) => void;
  onSellCurio: (id: string) => void;
  onSellReagent: (slot: number) => void;
}

/** Choosing the next opponent after leaving the shop, or opening a crate won by skipping. */
export function ChooseFightPanel({
  purseSeat,
  gold,
  opponents,
  rivalChosen,
  skipFor,
  skipped,
  crate,
  relics,
  boundCurios,
  satchel,
  pokerLevels,
  handsPlayed,
  multScale,
  standing,
  sellPrice,
  maxCurios,
  maxSatchel,
  pinsUnlocked,
  bitterResistance = false,
  onHold,
  onChooseRival,
  onSkip,
  onStartFight,
  onBuyRelic,
  onBuyReagent,
  onBuyShrine,
  onLeaveCrate,
  onMoveCurio,
  onSellCurio,
  onSellReagent,
}: ChooseFightPanelProps) {
  const host = useRef<HTMLElement>(null);
  const [refusal, setRefusal] = useState<Full | null>(null);
  const refusing = useRef(0);
  useEffect(() => () => window.clearTimeout(refusing.current), []);

  const crateOpen = isCrateOpen(crate);
  const unpacked = crate?.items ?? null;
  const unpackedReagents = crate?.reagents ?? null;
  const unpackedTomes = crate?.tomes ?? null;
  const slotsFull = slotsUsed(relics) >= maxCurios;
  const satchelFull = satchel.length >= maxSatchel;
  const nextEnemy = opponents[rivalChosen ? 1 : 0];

  const refuse = (what: Element | null | undefined, why: Full) => {
    sfx.refuse();
    haptic.refuse();
    shake(what);
    what?.querySelectorAll('button.sell-tag').forEach((tag, i) => swell(tag, 1.16, 120 + i * 50));
    window.clearTimeout(refusing.current);
    setRefusal(why);
    refusing.current = window.setTimeout(() => setRefusal(null), 3200);
  };

  const effectOf = (item: Relic) => [curioRule(item), standing(item)].filter(Boolean).join(' ');
  const teaches = (kind: HandKind) => {
    const level = pokerLevels[kind] ?? 1;
    const [from, to] = [handAtLevel(kind, level, multScale), handAtLevel(kind, level + 1, multScale)];
    return `{b:+${to.power - from.power} Power} {r:+${to.mult - from.mult} Mult} (${POKER_HAND_DEFS[kind].name}).`;
  };
  const studied = (kind: HandKind) => {
    const times = handsPlayed[kind] ?? 0;
    return `To level ${(pokerLevels[kind] ?? 1) + 1}. ${times ? `Played ${times === 1 ? 'once' : `${times} times`}.` : 'Not played yet.'}`;
  };
  const tomeRule = (kind: HandKind) => {
    const also = raisedNames(kind, handsPlayed)[1];
    return [teaches(kind), studied(kind), also && `${also} rises with it.`].filter(Boolean).join(' ');
  };

  const takeRelic = (_event: Press, item: Relic) => {
    if (slotsFull && item.finish !== 'weightless') {
      refuse(host.current?.querySelector('.curio-shelf'), 'shelf');
      return;
    }
    setRefusal(null);
    onBuyRelic(item.id);
  };
  const takeReagent = (_event: Press, id: string) => {
    if (satchelFull) {
      refuse(host.current?.querySelector('.satchel'), 'satchel');
      return;
    }
    setRefusal(null);
    onBuyReagent(id);
  };

  const coins = <span className="shop-gold">${gold}</span>;

  return (
    <section ref={host} className="choose-felt" aria-labelledby="choose-title">
      <Settle host={host} things=".choose-heading, .choose-outcome, .rivals, .rival, .rival-rules > div, .rival-skip, .choose-go, .choose-crate, .choose-carried" />
      {purseSeat ? createPortal(coins, purseSeat) : coins}

      <header className="choose-header">
        <h1 className="choose-heading" id="choose-title">{crateOpen ? crateName(crate) : 'Choose Your Fight'}</h1>
        {skipped && !crateOpen && <p className="choose-outcome" role="status"><RichEffectText text={skipped} /></p>}
      </header>

      {crateOpen ? (
        <div className="choose-crate">
          <div className="curio-row" data-crate role="group" aria-label="From the crate, take one">
            {unpackedReagents ? unpackedReagents.map((reagentId, i) => {
              const { name, rule } = REAGENTS[reagentId];
              return (
                <Offer key={`crate-${i}`} className="curio crate-choice-card" title={name} rule={rule} label={`Take ${name}`}
                  onHold={onHold} onBuy={(event) => takeReagent(event, `crate-reagent-${i}`)}>
                  <ReagentArt id={reagentId} />
                  <span className="offer-title">{name}</span>
                </Offer>
              );
            }) : unpackedTomes ? unpackedTomes.map((kind, i) => {
              const { name } = POKER_HAND_DEFS[kind];
              return (
                <Offer key={`crate-${i}`} className="curio crate-choice-card" title={`Tome of ${name}`} rule={tomeRule(kind)} label={`Study Tome of ${name}`}
                  onHold={onHold} onBuy={() => onBuyShrine(`crate-tome-${i}`)}>
                  <img className="tome-cover" src={tomeCoverOf(kind)} alt="" decoding="sync" draggable={false} />
                  <span className="offer-title"><RichEffectText text={name} /></span>
                </Offer>
              );
            }) : unpacked?.map((item) => (
              <Offer key={item.id} className="curio" title={item.name} rarity={item.rarity}
                rule={effectOf(item)}
                label={`Take ${item.name}${item.finish ? `, ${FINISHES[item.finish].name}` : ''}`}
                style={{ '--accent': item.accent } as CSSProperties}
                onHold={onHold} onBuy={(event) => takeRelic(event, item)}>
                <CurioArt relic={item} />
                <span className="offer-title">{item.name}</span>
              </Offer>
            ))}
          </div>

          <div className="choose-crate-foot">
            <button type="button" className="arcade-btn is-reroll" onClick={onLeaveCrate}>Take Nothing</button>
          </div>

          {(unpacked || unpackedReagents) && (
            <div className="choose-carried" data-full={refusal ?? undefined}>
              <FullStatus full={refusal} />
              {unpacked && (
                <CurioShelf
                  relics={relics}
                  boundIds={boundCurios}
                  standing={standing}
                  seats={maxCurios}
                  onMove={onMoveCurio}
                  foot={(r) => <SellTag name={r.name} price={sellPrice(r)} bound={boundCurios.includes(r.id)}
                    onSell={() => onSellCurio(r.id)} />}
                />
              )}
              {unpackedReagents && (
                <Satchel
                  reagents={satchel}
                  active={null}
                  preferredPlacement="top"
                  seats={maxSatchel}
                  onPick={() => {}}
                  foot={(id, slot) => <SellTag name={REAGENTS[id].name} price={reagentSellValue(id)}
                    onSell={() => onSellReagent(slot)} />}
                />
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="choose-stage">
          <OpponentChoice
            opponents={opponents}
            chosen={rivalChosen ? 1 : 0}
            skipFor={skipFor}
            pinsUnlocked={pinsUnlocked}
            bitterResistance={bitterResistance}
            onChoose={(i) => onChooseRival(i === 1)}
            onSkip={onSkip}
          />
          <button type="button" className="arcade-btn is-next choose-go" onClick={onStartFight}>
            Fight {nextEnemy.name}
          </button>
        </div>
      )}
    </section>
  );
}
