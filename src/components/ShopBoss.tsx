import { ELEMENTS } from '../game/data';
import { THREAT_LIST, threatRule } from '../game/threats';
import { TRAITS } from '../game/traits';
import type { Enemy } from '../game/types';
import { ThreatSigil } from './EnemyStage';
import { ElementSvg } from './FantasyArt';
import { RichEffectText } from './RichEffectText';
import { Tooltip } from './Tooltip';
import { TooltipText } from './TooltipText';

/** The boss, waiting across the table in the last shop before it. Everything here is already told in This Run. */
export function ShopBoss({ boss, onInspect }: { boss: Enemy; onInspect: () => void }) {
  const weak = ELEMENTS[boss.weakness];
  const resist = ELEMENTS[boss.resistance];
  const move = THREAT_LIST.find((t) => t.by === boss.id);
  return (
    <div className="shop-boss">
      <Tooltip
        preferred="left"
        triggerMode="hover"
        content={
          <TooltipText title={boss.name}>
            <ul className="curiosa-tooltip-traits">
              {move && <li className="curiosa-tooltip-trait"><strong>{move.short}</strong><span><RichEffectText text={threatRule(move.id, boss)} /></span></li>}
              {boss.traits.map((t) => (
                <li key={t} className="curiosa-tooltip-trait"><strong>{TRAITS[t].name}</strong><span><RichEffectText text={TRAITS[t].rule(boss)} /></span></li>
              ))}
            </ul>
          </TooltipText>
        }
      >
        <button type="button" className="shop-boss-card" onClick={onInspect}
          aria-label={`${boss.name}, the next fight. Weak to ${weak.name}, resists ${resist.name}${move ? `. ${move.short}` : ''}`}>
          <img className="shop-boss-art" data-keep={`foe-${boss.id}`} src={boss.art} alt="" decoding="sync" draggable={false} />
          {move && (
            <span className="monster-omen-seal shop-boss-seal" aria-hidden="true">
              <span className="omen-wax"><ThreatSigil id={move.id} /></span>
              <span className="omen-label">{move.short}</span>
            </span>
          )}
        </button>
      </Tooltip>
      <strong className="shop-boss-name">{boss.name}</strong>
      <span className="shop-boss-affinity" style={{ color: weak.color }}><ElementSvg element={boss.weakness} size={16} /> Weak to {weak.name}</span>
      <span className="shop-boss-affinity" style={{ color: resist.color }}><ElementSvg element={boss.resistance} size={16} /> Resists {resist.name}</span>
    </div>
  );
}
