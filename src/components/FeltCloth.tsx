import { useEffect, useLayoutEffect, useState } from 'react';
import type { Enemy } from '../game/types';

interface FeltClothProps {
  /** The current act. Every act is played on its own cloth; past the third, on slate. */
  act: number;
  /** A boss brings its own light: the room takes the colors of its portrait. */
  boss: Enemy | null;
  /** How close the player is to running out of plays, 0 to 1. The room darkens with it. */
  dread: number;
}

interface Layer { key: string; room: number; art?: string }

/** The table itself. A new cloth fades in over the old one, so only opacity ever animates. */
export function FeltCloth({ act, boss, dread }: FeltClothProps) {
  const room = Math.min(4, Math.max(1, act));
  const key = `${room}-${boss?.id ?? ''}`;
  const [layers, setLayers] = useState<Layer[]>([{ key, room, art: boss?.art }]);
  const top = layers[layers.length - 1];
  if (top.key !== key) setLayers([top, { key, room, art: boss?.art }]);

  // Panels, outlines and shadows are cut from the same color as the cloth.
  useLayoutEffect(() => {
    document.documentElement.dataset.room = String(room);
  }, [room]);
  useEffect(() => () => { delete document.documentElement.dataset.room; }, []);

  return (
    <div className="felt-cloth" aria-hidden="true">
      {layers.map((layer) => (
        <div key={layer.key} className={`felt-layer ${layer.art ? 'is-boss' : ''}`} data-cloth={layer.room}>
          {layer.art && <img className="felt-glow" src={layer.art} alt="" />}
        </div>
      ))}
      <div className="felt-dread" style={{ opacity: dread }} />
    </div>
  );
}
