import { useEffect, useState } from 'react';
import { evaluatePokerScore } from '../game/pokerEngine';
import { applyReagent, REAGENT_LIST, reviseFight } from '../game/reagents';
import type { ArcanaCard, Enemy } from '../game/types';
import { type CardFx, FX_MS, PlayingCard } from './PlayingCard';
import { ReagentArt } from './ReagentArt';
import './specimens.css';

/** Development only (/?specimens): every treatment and reagent, at rest and on a loop. */

const make = (rank: ArcanaCard['rank'], element: ArcanaCard['element'], extra: Partial<ArcanaCard> = {}): ArcanaCard => {
  const uid = `${element}-${rank}-${extra.treatment ?? ''}${extra.cracked ?? ''}`;
  return { uid, id: uid, rank, element, ...extra };
};

const MARKS: [string, Partial<ArcanaCard>][] = [
  ['Gilded', { treatment: 'gilded' }],
  ['Etched', { treatment: 'etched' }],
  ['Runed', { treatment: 'runed' }],
  ['Crystal', { treatment: 'crystal' }],
  ['Cracked Crystal', { treatment: 'crystal', cracked: true }],
];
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

      <h2>Treatments at rest, and scoring</h2>
      <div className="specimen-grid">
        {MARKS.map(([name, extra]) => {
          const card = make(13, 'frost', extra);
          const step = evaluatePokerScore({
            selectedCards: [card], relics: [], patternLevels: {}, enemy: dummy, discardsLeft: 0, turnsLeft: 1, gold: 0,
          })!.cardSteps[0];
          return (
            <figure key={name}>
              <div>
                {([[7, 'fire'], [3, 'nature'], [14, 'arcane']] as const).map(([rank, element]) => (
                  <PlayingCard key={element} card={make(rank, element, extra)} />
                ))}
                <PlayingCard card={card} step={step} isScoring isPopping={at === 2} crystal={at >= 2 ? step.crystal : undefined} />
              </div>
              <figcaption>{name}</figcaption>
            </figure>
          );
        })}
      </div>

      <h2>Reagents at work</h2>
      <div className="specimen-grid">
        {REAGENT_LIST.map((reagent) => {
          // Treatments go over an older one, so its removal shows too.
          const before = make(9, reagent.effect.kind === 'infuse' && reagent.effect.element === 'nature' ? 'fire' : 'nature',
            reagent.effect.kind === 'treat' ? { treatment: reagent.effect.treatment === 'gilded' ? 'runed' : 'gilded' } : {});
          const { changes } = applyReagent([before], reagent, [before.uid]);
          const after = reviseFight({ hand: [before], deck: [] }, changes).hand[0];
          const fx: CardFx | null = at === 2 || at === 3 ? { kind: reagent.effect.kind, before } : null;
          return (
            <figure key={reagent.id}>
              <div>
                {at < 2 ? <PlayingCard card={before} />
                  : fx ? <PlayingCard card={after ?? before} fx={fx} />
                  : after ? <PlayingCard card={after} /> : <span className="specimen-gap" />}
              </div>
              <figcaption><span><ReagentArt id={reagent.id} /></span>{reagent.name}</figcaption>
            </figure>
          );
        })}
      </div>
    </main>
  );
}
