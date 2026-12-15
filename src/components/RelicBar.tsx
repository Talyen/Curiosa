import { Relic, RelicTriggerLog } from '../game/types';
import { RelicIcon } from './RelicIcon';

interface RelicBarProps {
  relics: Relic[];
  activeTriggers: RelicTriggerLog[];
  pulsingRelicId?: string | null;
  variant?: 'top-row' | 'split' | 'left-stack' | 'top-arc';
  canSell?: boolean;
  onSellRelic?: (relicId: string) => void;
}

export function RelicBar({
  relics,
  activeTriggers,
  pulsingRelicId = null,
  variant = 'top-row',
  canSell = false,
  onSellRelic,
}: RelicBarProps) {
  const triggerMap = new Map(activeTriggers.map((t) => [t.relicId, t]));

  return (
    <div className={`relic-cards-group is-${variant}`} aria-label="Equipped Relics">
      {relics.map((relic, idx) => {
        const trigger = triggerMap.get(relic.id);
        const isPulsing = pulsingRelicId === relic.id;
        const sellValue = Math.max(1, Math.floor(relic.cost / 2));
        const center = (relics.length - 1) / 2;
        const offset = idx - center;
        const arcRot = variant === 'top-arc' ? offset * -2.6 : 0;
        const arcDrop = variant === 'top-arc' ? Math.abs(offset) * Math.abs(offset) * -1.8 : 0;

        return (
          <div
            key={relic.id}
            className={`relic-art-card rarity-${relic.rarity} ${
              trigger ? `is-active kind-${trigger.kind}` : ''
            } ${isPulsing ? 'is-pulsing' : ''}`}
            style={
              {
                '--relic-accent': relic.accent,
                '--arc-rot': `${arcRot}deg`,
                '--arc-y': `${arcDrop}px`,
              } as React.CSSProperties
            }
            tabIndex={0}
          >
            {trigger && (
              <div className={`charm-pop-badge kind-${trigger.kind}`}>
                {trigger.badge}
              </div>
            )}

            <div className="relic-art-inner">
              <div className="relic-art-frame">
                <RelicIcon name={relic.icon} size={32} />
              </div>
              <div className="relic-art-name">{relic.name}</div>
            </div>

            {canSell && onSellRelic && (
              <button
                type="button"
                className="relic-sell-pill"
                onClick={(e) => {
                  e.stopPropagation();
                  onSellRelic(relic.id);
                }}
              >
                Sell ${sellValue}
              </button>
            )}

            <div className="relic-art-tooltip" role="tooltip">
              <div className="relic-tooltip-head">
                <strong>{relic.name}</strong>
                <span className={`rarity-pill rarity-${relic.rarity}`}>
                  {relic.rarity}
                </span>
              </div>
              <p>{relic.description}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
