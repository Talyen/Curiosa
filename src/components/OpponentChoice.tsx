import { ELEMENTS } from '../game/data';
import { raisedHealth } from '../game/enemies';
import { stakesGold } from '../game/run';
import { affinityRates, TRAITS } from '../game/traits';
import type { Enemy } from '../game/types';
import { ElementSvg } from './FantasyArt';
import { RichEffectText } from './RichEffectText';

const pay = (enemy: Enemy) => enemy.rewardGold + stakesGold(enemy);
/** What beating it brings besides gold. */
const prizes = (enemy: Enemy, pinsUnlocked: boolean) => {
  const won = [enemy.raised && (enemy.second && pinsUnlocked ? 'Pinned Specimen' : 'Specimen'), enemy.freeReroll && 'Free Reroll'].filter(Boolean).join(', ');
  return won && (pay(enemy) > 0 ? `+ ${won}` : won);
};

/** The two opponents that could be fought next. The one chosen says what its traits do. */
export function OpponentChoice({ opponents, chosen, skipFor, skipDisabled, pinsUnlocked, bitterResistance = false, onChoose, onSkip }: {
  opponents: [Enemy, Enemy];
  chosen: number;
  /** What passing both by would bring. */
  skipFor: string | null;
  skipDisabled?: boolean;
  pinsUnlocked?: boolean;
  /** The fifth Omen, which doubles what a resisted card costs. */
  bitterResistance?: boolean;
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
              <img className="rival-art" data-keep={chosen === i ? `foe-${enemy.id}` : undefined} src={enemy.art} alt="" decoding="sync" draggable={false} />
              {enemy.raised && <span className="rival-raised">Raised Stakes +{Math.round((raisedHealth(enemy) - 1) * 100)}% HP</span>}
            </span>
            <span className="rival-name">{enemy.name}</span>
            {([['Weak to', enemy.weakness, affinityRates(enemy, bitterResistance).weak], ['Resists', enemy.resistance, affinityRates(enemy, bitterResistance).resist]] as const).map(([word, element, rate]) => (
              <span key={word} className="shop-boss-affinity" style={{ color: ELEMENTS[element].color }} aria-label={`${word} ${ELEMENTS[element].name}, ${rate}`}>
                <ElementSvg element={element} size={14} /> <span>{word} {ELEMENTS[element].name}</span>
              </span>
            ))}
            <span className="rival-pay">
              {pay(enemy) > 0 && <span className="rival-gold">${pay(enemy)}</span>}
              {prizes(enemy, Boolean(pinsUnlocked)) && (
                <span className="rival-prize">{prizes(enemy, Boolean(pinsUnlocked))}</span>
              )}
            </span>
          </button>
        ))}
      </div>
      {opponents.some((enemy) => enemy.traits.length > 0 || enemy.raised) && (
        <div className="rival-rules">
          {opponents.map((enemy, i) => (
            // An opponent passed by can be offered again next, and its old rules must not fade out over the new ones.
            <div key={`${opponents[0].id}-${enemy.id}`} data-shown={chosen === i || undefined} aria-hidden={chosen !== i || undefined}>
              {enemy.traits.map((t) => <p key={t}><strong>{TRAITS[t].name}</strong> <RichEffectText text={TRAITS[t].rule(enemy)} /></p>)}
            </div>
          ))}
        </div>
      )}
      {skipFor && (
        <div className="rival-skip">
          <p>Skip this fight and its shop for <RichEffectText text={skipFor} /></p>
          <button type="button" className="arcade-btn is-reroll" disabled={skipDisabled} onClick={onSkip}>Skip</button>
        </div>
      )}
    </div>
  );
}
