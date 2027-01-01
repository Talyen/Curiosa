import { useEffect, useLayoutEffect, useState } from 'react';
import type { Enemy } from '../game/types';
import { tableArt } from '../preload';

/** Plain fabric can crop at any edge. Preserve the carved ends of framed tables. */
function TableSurface({ id }: { id?: string }) {
  const art = tableArt(id);
  if (!art) return null;
  const image = `url("${art}")`;
  const miniatures = ['garnet', 'wishes', 'orchard', 'keep', 'ember', 'stars'].includes(id ?? '');
  if (miniatures || id === 'oak' || id === 'forest' || id === 'moth' || id === 'birds') {
    return <span className="table-clearance" data-miniatures={miniatures || undefined}>
      <span data-weave={id} style={{ '--painting': image } as React.CSSProperties} />
    </span>;
  }
  const framed = id === 'walnut';
  return <span className="table-surface" style={framed ? { borderImageSource: image } : { backgroundImage: image }} />;
}

interface FeltClothProps {
  /** The current act. Every act is played on its own cloth; past the third, on slate. */
  act: number;
  surface?: string;
  /** A boss brings its own light: the room takes the colors of its portrait. */
  boss: Enemy | null;
  /** How close the player is to running out of plays, 0 to 1. The room darkens with it. */
  dread: number;
  /** The next act's cloth is on its way across the table. */
  crossing?: boolean;
}

interface Layer { key: string; room: number; art?: string; /** It came across the table, so it doesn't fade in. */ drawn?: boolean }

/**
 * The table itself. The next act's cloth follows the deck across the last one (`ActTurn`): its frame and the cloth in
 * it move against each other, so the pattern holds still while its edge crosses. Any other change, and a boss's light, fades in.
 */
export function FeltCloth({ surface, act, boss, dread, crossing = false }: FeltClothProps) {
  const room = Math.min(4, Math.max(1, act));
  const key = `${act}-${boss?.id ?? ''}`;
  const [layers, setLayers] = useState<Layer[]>([{ key, room, art: boss?.art }]);
  const top = layers[layers.length - 1];
  if (top && top.key !== key) setLayers([top, { key, room, art: boss?.art, drawn: crossing }]);

  // Panels, outlines and shadows are cut from the same color as the cloth.
  useLayoutEffect(() => {
    document.documentElement.dataset.room = String(room);
  }, [room]);
  useEffect(() => () => { delete document.documentElement.dataset.room; }, []);

  return (
    <div className="felt-cloth" aria-hidden="true">
      {layers.map((layer, i) => (
        <div key={layer.key} className="felt-fold" data-drawn={layer.drawn ? (crossing && i === layers.length - 1 ? 'crossing' : 'laid') : undefined}>
          <div className={`felt-layer ${layer.art ? 'is-boss' : ''}`} data-cloth={layer.room}>
            <TableSurface id={surface} />
            {layer.art && <img className="felt-glow" src={layer.art} alt="" decoding="sync" />}
          </div>
        </div>
      ))}
      <div className="felt-dread" style={{ opacity: dread }} />
    </div>
  );
}
