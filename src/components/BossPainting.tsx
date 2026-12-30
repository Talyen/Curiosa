import type { CSSProperties, ReactNode } from 'react';
import { bossLayer, bossLayerPlace } from '../bossArt';
import './boss-painting.css';

interface PartProps {
  boss: string;
  layer: string;
  /** How near it is. Far things slide against the view, near things with it. */
  depth: number;
  /** Its own movement, on top of the view's. */
  way?: string;
  children?: ReactNode;
}

function Part({ boss, layer, depth, way = '', children }: PartProps) {
  const [left, top, width, height] = bossLayerPlace(boss, layer);
  return (
    <span className="boss-view" style={{ '--depth': depth } as CSSProperties}>
      <span className={`boss-way ${way}`}>
        <img src={bossLayer(boss, layer)} alt="" decoding="sync" draggable={false} style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }} />
        {children}
      </span>
    </span>
  );
}

const Mist = ({ n }: { n: 0 | 1 }) => (
  <span className={`boss-mist is-${n}`} style={{ backgroundImage: `url(${bossLayer('stone-titan', `mist${n}`)})` }} />
);

function StoneTitan({ boss }: { boss: string }) {
  const [left, top, width, height] = bossLayerPlace(boss, 'fall');
  const mask = `url(${bossLayer(boss, 'fall')})`;
  return (
    <>
      <Part boss={boss} layer="sky" depth={-1.1} />
      <Part boss={boss} layer="body" depth={-0.25} way="is-breathing">
        <span className="boss-fall" style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%`, maskImage: mask, WebkitMaskImage: mask }}>
          <span className="boss-water" style={{ backgroundImage: `url(${bossLayer(boss, 'water')})` }} />
        </span>
      </Part>
      <Part boss={boss} layer="head" depth={0.12} way="is-brooding" />
      <Mist n={0} />
      <Part boss={boss} layer="ridge" depth={1} />
      <Mist n={1} />
      <Part boss={boss} layer="fore" depth={2} way="is-gripping" />
    </>
  );
}

function Seraph({ boss }: { boss: string }) {
  return (
    <>
      <Part boss={boss} layer="sky" depth={-1.4} />
      <Part boss={boss} layer="clouds" depth={-0.8} />
      {['high', 'low', 'mid'].map((pair) => ['left', 'right'].map((side) => (
        <Part key={pair + side} boss={boss} layer={`${pair}-${side}`} depth={pair === 'mid' ? 0.15 : 0} way={`is-wing is-${pair} is-${side}`} />
      )))}
      <Part boss={boss} layer="figure" depth={0.45} way="is-hovering" />
      <Part boss={boss} layer="near" depth={2.6} />
    </>
  );
}

const PAINTINGS: Record<string, typeof Seraph> = { 'stone-titan': StoneTitan, seraph: Seraph };

/** A boss in battle: its painting in layers, each moving at its own depth. */
export function BossPainting({ boss }: { boss: string }) {
  const Painting = PAINTINGS[boss];
  return Painting ? <span className="boss-painting"><Painting boss={boss} /></span> : null;
}
