import { ELEMENTS } from '../game/data';
import { raisedHealth } from '../game/enemies';
import { stakesGold } from '../game/run';
import { TRAITS } from '../game/traits';
import type { Enemy } from '../game/types';
import { ElementSvg } from './FantasyArt';

const pay = (enemy: Enemy) => enemy.rewardGold + stakesGold(enemy);
/** What beating it brings besides gold. */
const prizes = (enemy: Enemy, pinsUnlocked: boolean) => {
  const won = [enemy.raised && (enemy.tier === 'elite' && pinsUnlocked ? 'a pinned Specimen' : 'a Specimen'), enemy.freeReroll && 'a free reroll'].filter(Boolean).join(' and ');
  return won && (pay(enemy) > 0 ? ` and ${won}` : `Pays ${won}`);
};

/** The two opponents that could be fought next. The one chosen says what its traits do. */
export function OpponentChoice({ opponents, chosen, skipFor, skipDisabled, pinsUnlocked, onChoose, onSkip }: {
  opponents: [Enemy, Enemy];
  chosen: number;
  /** What passing both by would bring. */
  skipFor: string | null;
  skipDisabled?: boolean;
  pinsUnlocked?: boolean;
  onChoose: (index: number) => void;
  onSkip: () => void;
}) {
  return (
    <div className="rivals">
      <div className="rivals-pair" role="radiogroup" aria-label="Next opponent">
        {opponents.map((enemy, i) => (
          <button
            key={enemy.id}
            type="button"
            className="rival"
            role="radio"
            aria-checked={chosen === i}
            tabIndex={chosen === i ? 0 : -1}
            onClick={() => onChoose(i)}
            onKeyDown={(event) => {
              if (!event.key.startsWith('Arrow')) return;
              event.preventDefault();
              onChoose(1 - i);
              (event.currentTarget.parentElement?.children[1 - i] as HTMLElement | undefined)?.focus();
            }}
          >
            <span className="rival-frame">
              <img className="rival-art" src={enemy.art} alt="" draggable={false} />
              {enemy.raised && <span className="rival-raised">Raised Stakes</span>}
            </span>
            <span className="rival-name">{enemy.name}</span>
            {([['Weak to', enemy.weakness], ['Resists', enemy.resistance]] as const).map(([word, element]) => (
              <span key={word} className="shop-boss-affinity" style={{ color: ELEMENTS[element].color }}>
                <ElementSvg element={element} size={14} /> <span>{word} {ELEMENTS[element].name}</span>
              </span>
            ))}
            <span className="rival-pay">
              {pay(enemy) > 0 && <span className="rival-gold">${pay(enemy)}</span>}
              {prizes(enemy, Boolean(pinsUnlocked))}
            </span>
          </button>
        ))}
      </div>
      {opponents.some((enemy) => enemy.traits.length > 0 || enemy.raised) && (
        <div className="rival-rules">
          {opponents.map((enemy, i) => (
            <div key={enemy.id} data-shown={chosen === i || undefined}>
              {enemy.raised && <p className="rival-tougher">{Math.round((raisedHealth(enemy) - 1) * 100)}% more health.</p>}
              {enemy.traits.map((t) => <p key={t}><strong>{TRAITS[t].name}</strong> {TRAITS[t].rule(enemy)}</p>)}
            </div>
          ))}
        </div>
      )}
      {skipFor && (
        <div className="rival-skip">
          <p>Or miss this fight and its shop, for {skipFor}</p>
          <button type="button" className="arcade-btn is-reroll" disabled={skipDisabled} onClick={onSkip}>Skip</button>
        </div>
      )}
    </div>
  );
}
