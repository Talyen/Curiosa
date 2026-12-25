import type { CSSProperties } from 'react';
import { REAGENTS, type ReagentId } from '../game/reagents';
import './apothecary.css';

const portraits = import.meta.glob<string>('../assets/reagents/*.webp', {
  eager: true, query: '?url', import: 'default',
});

export function ReagentArt({ id }: { id: ReagentId }) {
  const portrait = portraits[`../assets/reagents/${id}.webp`];
  if (portrait) return <img className="reagent-art" src={portrait} alt="" decoding="sync" draggable={false} />;

  // Keep new reagents usable while their portraits are in production.
  const { form, color } = REAGENTS[id];
  return (
    <svg className="reagent-art" viewBox="0 0 48 56" aria-hidden="true" style={{ '--reagent': color } as CSSProperties}>
      {form === 'vial' && (
        <>
          <path className="r-cork" d="M18 4h12l-1 9H19z" />
          <path className="r-glass" d="M18 13h12v9c8 4 12 10 12 17 0 9-7 14-18 14S6 48 6 39c0-7 4-13 12-17z" />
          <path className="r-fill" d="M9 34h30c2 11-4 16-15 16S7 45 9 34z" />
          <path className="r-shine" d="M14 30c-3 3-4 6-4 10" />
        </>
      )}
      {form === 'stone' && (
        <>
          <path className="r-fill" d="M5 38 13 17 30 11l13 13-3 21-17 7z" />
          <path className="r-facet" d="m13 17 11 12 19-5M24 29l-1 23M24 29 5 38" />
          <path className="r-shine" d="m16 18 13-4" />
        </>
      )}
      {form === 'leaf' && (
        <>
          <path className="r-cork" d="M7 14 30 7l12 34-23 8z" />
          <path className="r-fill" d="m12 14 17-5 11 30-17 6z" />
          <path className="r-facet" d="m16 22 16-5M19 31l16-5" />
          <path className="r-shine" d="m15 15 12-4" />
        </>
      )}
      {form === 'alembic' && (
        <>
          <path className="r-glass" d="M4 38c0-8 6-12 9-16V8h8v12c3 1 6 3 9 8l14 18-3 3-13-13c0 10-5 16-12 16S4 47 4 38z" />
          <path className="r-fill" d="M6 37h20c1 8-3 13-10 13S5 45 6 37z" />
          <path className="r-cork" d="M12 4h10v5H12z" />
          <path className="r-shine" d="M11 28c-2 2-3 4-3 6" />
        </>
      )}
      {form === 'spool' && (
        <>
          <path className="r-cork" d="M9 6h30v8H9zM9 43h30v8H9z" />
          <path className="r-fill" d="M13 14h22v29H13z" />
          <path className="r-facet" d="m13 21 22-4M13 28l22-4M13 35l22-4M13 42l22-4" />
          <path className="r-shine" d="M35 34c8 2 9 8 5 14" style={{ stroke: 'var(--reagent)' }} />
        </>
      )}
      {form === 'pin' && (
        <>
          <path className="r-shaft" d="M24 24v28" />
          {id === 'iron-pin'
            ? <path className="r-fill" d="M15 6h18l7 12-7 12H15L8 18z" />
            : id === 'silver-pin'
              ? <path className="r-fill" d="M24 4l13 14-13 14-13-14z" />
              : <circle className="r-fill" cx="24" cy="18" r="14" />}
          {id === 'brass-pin' && <circle className="r-facet" cx="24" cy="18" r="7.5" />}
          {id === 'copper-pin' && <path className="r-facet" d="M17 18h14" />}
          {id === 'silver-pin' && <path className="r-facet" d="M24 11v14M18 18h12" />}
          <path className="r-shine" d="M17 13c2-3 4-4 7-4" />
        </>
      )}
    </svg>
  );
}
