import { useEffect, useState } from 'react';
import { evaluatePokerScore } from '../game/pokerEngine';
import { applyReagent, REAGENT_LIST, reviseFight } from '../game/reagents';
import { ELEMENT_LIST, RELIC_POOL } from '../game/data';
import { curioTitle } from '../game/finishes';
import type { ArcanaCard, Enemy, FinishId } from '../game/types';
import { type CardFx, FX_MS, PlayingCard } from './PlayingCard';
import { CurioArt } from './CurioArt';
import { RichEffectText } from './RichEffectText';
import { ReagentArt } from './ReagentArt';
import './shop.css';
import './curio-shelf.css';
import './specimens.css';

/** Development only (/?specimens): every treatment and reagent, at rest and on a loop. */

const make = (rank: ArcanaCard['rank'], element: ArcanaCard['element'], extra: Partial<ArcanaCard> = {}): ArcanaCard => {
  const uid = `${element}-${rank}-${extra.treatment ?? ''}${extra.cracked ?? ''}${extra.pin ?? ''}`;
  return { uid, id: uid, rank, element, ...extra };
};

const MARKS: [string, Partial<ArcanaCard>][] = [
  ['Gilded', { treatment: 'gilded' }],
  ['Etched', { treatment: 'etched' }],
  ['Runed', { treatment: 'runed' }],
  ['Crystal', { treatment: 'crystal' }],
  ['Cracked Crystal', { treatment: 'crystal', cracked: true }],
  ['Fossil', { treatment: 'fossil' }],
  ['Chimera', { treatment: 'chimera' }],
  ['Talisman', { treatment: 'talisman' }],
  ['Echo Pin', { pin: 'brass' }],
  ['Toll Pin', { pin: 'copper' }],
  ['Anchor Pin', { pin: 'iron' }],
  ["Scribe's Pin", { pin: 'silver' }],
  ['Rubble', { treatment: 'fossil', rubble: true }],
  ['Echo-pinned Runed', { pin: 'brass', treatment: 'runed' }],
];
const PIN_IDS = ['brass', 'copper', 'iron', 'silver'] as const;
/** Every ailment has to be told apart on the busiest cards, not only a plain one. */
const AILING = ['burning', 'frozen', 'caged', 'webbed', 'tangled', 'wedded', 'charmed', 'cocooned', 'blooming', 'gnawed'] as const;
/** One of each effect while it is still to come. */
const OWED = ['snatch', 'accuse', 'cage', 'brand', 'gnaw', 'saw', 'sting', 'cocoon', 'offer', 'petrify', 'purify'] as const;
const FINISH_IDS: FinishId[] = ['lustrous', 'radiant', 'weightless'];
/** A dark picture, a pale one, a busy one and the longest name. */
const FINISHED = ['ember-signet', 'glacial-prism', 'gilded-coinpurse', 'scholars-quill'];
const dummy: Enemy = {
  id: '', name: '', tier: 'normal', act: 0, traits: [], isBoss: false, maxHp: 1, weakness: 'fire', resistance: 'frost', rewardGold: 0, art: '',
};

export function SpecimenSheet() {
  const [tick, setTick] = useState(0);
  const [slow, setSlow] = useState(false);
  const beat = (slow ? 4 : 1) * FX_MS;
  useEffect(() => {
    const t = window.setInterval(() => setTick((n) => n + 1), beat / 2);
    return () => window.clearInterval(t);
  }, [beat]);
  const at = tick % 6; // 0–1 before, 2–3 acting, 4–5 after

  return (
    <main className="specimens" style={{ '--game-speed': slow ? 4 : 1 } as React.CSSProperties}>
      <header>
        <h1>Specimens</h1>
        <label><input type="checkbox" checked={slow} onChange={(e) => setSlow(e.target.checked)} /> Quarter speed</label>
      </header>

      <h2>Curio finishes</h2>
      <div className="specimen-grid">
        {RELIC_POOL.filter((r) => FINISHED.includes(r.id)).flatMap((relic) => [relic, ...FINISH_IDS.map((finish) => ({ ...relic, finish }))]).map((relic) => (
          <figure key={`${relic.id}-${relic.finish}`} className="specimen-curio">
            <span className="curio"><CurioArt relic={relic} /><span className="offer-title"><RichEffectText text={curioTitle(relic)} /></span></span>
            <span className="curio is-carried"><CurioArt relic={relic} /></span>
            <figcaption><strong className="curiosa-tooltip-title"><RichEffectText text={curioTitle(relic)} /></strong></figcaption>
          </figure>
        ))}
      </div>

      <h2>Treatments at rest, and scoring</h2>
      <div className="specimen-grid">
        {MARKS.map(([name, extra]) => {
          const card = make(13, 'frost', extra);
          // A Talisman acts from the hand, beside a card that is played.
          const held = extra.treatment === 'talisman';
          const score = evaluatePokerScore({
            selectedCards: [held ? make(2, 'frost') : card], heldCards: [card], relics: [], patternLevels: {}, enemy: dummy, discardsLeft: 0, turnsLeft: 1, gold: 0,
          })!;
          const steps = held ? score.heldSteps : score.cardSteps;
          // A second score follows the first, after a pause.
          const step = at === 4 ? steps[1] : steps[0];
          return (
            <figure key={name}>
              <div>
                {([[7, 'fire'], [3, 'nature'], [14, 'arcane']] as const).map(([rank, element]) => (
                  <PlayingCard key={element} card={make(rank, element, extra)} />
                ))}
                <PlayingCard card={card} step={step} isScoring={!held} isPopping={at === 2 || (at === 4 && Boolean(step))} crystal={at >= 2 ? steps[0]?.crystal : undefined}
                  isDiscarding={extra.pin === 'copper' && at === 5} />
              </div>
              <figcaption>{name}</figcaption>
            </figure>
          );
        })}
      </div>

      <h2>What enemies are about to do to a card</h2>
      <div className="specimen-grid">
        {OWED.map((threat) => (
          <figure key={threat}>
            <div>
              {[{}, ...MARKS.map(([, extra]) => extra).filter((extra) => extra.treatment && !extra.pin && !extra.rubble)].map((extra, i) => (
                <PlayingCard key={i} card={make(([13, 7, 10, 12] as const)[i % 4]!, ELEMENT_LIST[(i + 1) % 4]!, { ...extra, ...(i ? { pin: PIN_IDS[i % 4]! } : {}) })} isMarked threat={threat} />
              ))}
            </div>
            <figcaption>{threat}</figcaption>
          </figure>
        ))}
      </div>

      <h2>What enemies have done to a card, over every treatment</h2>
      <div className="specimen-grid">
        {AILING.map((ailment) => (
          <figure key={ailment}>
            <div>
              {[{}, ...MARKS.map(([, extra]) => extra).filter((extra) => extra.treatment && !extra.pin)].map((extra, i) => (
                <PlayingCard key={i} card={make(([13, 7, 10, 12] as const)[i % 4]!, ailment === 'burning' ? (i % 2 ? 'nature' : 'arcane') : ELEMENT_LIST[i % 4]!, { ...extra, ...(ailment === 'gnawed' && { pale: true }), ...(i ? { pin: PIN_IDS[i % 4]! } : {}) })} ailment={ailment} />
              ))}
              <PlayingCard card={make(9, 'nature', { treatment: 'runed', pin: 'brass' })} ailment={ailment} isSelected />
              <PlayingCard card={make(8, 'arcane', { treatment: 'gilded', pin: 'silver' })} ailment={ailment} isTugged />
            </div>
            <figcaption>{ailment}</figcaption>
          </figure>
        ))}
      </div>

      <h2>Reagents at work</h2>
      <div className="specimen-grid">
        {REAGENT_LIST.map((reagent) => {
          // Treatments go over an older one, so its removal shows too.
          const before = make(9, reagent.effect.kind === 'infuse' && reagent.effect.element === 'nature' ? 'fire' : 'nature',
            reagent.effect.kind === 'pin' ? { pin: reagent.effect.pin === 'brass' ? 'iron' : 'brass' } : reagent.effect.kind === 'treat' ? { treatment: reagent.effect.treatment === 'gilded' ? 'runed' : 'gilded' } : {});
          const source = make(13, 'arcane', { treatment: 'runed' });
          const { changes } = applyReagent([before, source], reagent, reagent.needs ? [before.uid, source.uid] : [before.uid]);
          const after = reviseFight({ hand: [before, source], deck: [] }, changes).hand.find((c) => c.id === before.id);
          const fx: CardFx | null = at === 2 || at === 3 ? { kind: reagent.effect.kind, before } : null;
          return (
            <figure key={reagent.id}>
              <div>
                {at < 2 ? <PlayingCard card={before} />
                  : fx ? <PlayingCard card={after ?? before} fx={fx} />
                  : after ? <PlayingCard card={after} /> : <span className="specimen-gap" />}
                {reagent.needs && <PlayingCard card={source} fx={fx && { kind: 'source', before: source }} />}
              </div>
              <figcaption><span><ReagentArt id={reagent.id} /></span>{reagent.name}</figcaption>
            </figure>
          );
        })}
      </div>
    </main>
  );
}
