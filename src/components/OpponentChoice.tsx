import { ELEMENTS } from '../game/data';
import { TRAITS } from '../game/traits';
import type { Enemy } from '../game/types';
import { ElementSvg } from './FantasyArt';

/** The two opponents that could be fought next. The one chosen says what its traits do. */
export function OpponentChoice({ opponents, chosen, skipFor, onChoose, onSkip }: {
  opponents: [Enemy, Enemy];
  chosen: number;
  /** What passing both by would bring. */
  skipFor: string | null;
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
            <img className="rival-art" src={enemy.art} alt="" draggable={false} />
            <span className="rival-name">{enemy.name}</span>
            {([['Weak to', enemy.weakness], ['Resists', enemy.resistance]] as const).map(([word, element]) => (
              <span key={word} className="shop-boss-affinity" style={{ color: ELEMENTS[element].color }}>
                <ElementSvg element={element} size={14} /> <span>{word} {ELEMENTS[element].name}</span>
              </span>
            ))}
            <span className="rival-pay">
              {enemy.rewardGold > 0 && <span className="rival-gold">${enemy.rewardGold}</span>}
              {enemy.freeReroll && ' and a free reroll'}
            </span>
          </button>
        ))}
      </div>
      {opponents.some((enemy) => enemy.traits.length > 0) && (
        <div className="rival-rules">
          {opponents[chosen].traits.map((t) => (
            <p key={t}><strong>{TRAITS[t].name}</strong> {TRAITS[t].rule(opponents[chosen])}</p>
          ))}
        </div>
      )}
      {skipFor && (
        <div className="rival-skip">
          <p>Or miss this fight and its shop, for {skipFor}</p>
          <button type="button" className="arcade-btn is-reroll" onClick={onSkip}>Skip</button>
        </div>
      )}
    </div>
  );
}
