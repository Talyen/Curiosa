import type { CSSProperties } from 'react';
import { REAGENTS, type ReagentId } from '../game/reagents';
import './apothecary.css';

/** Drawn reagents, until they have painted art: a corked vial, a stone, or a book of leaf. */
export function ReagentArt({ id }: { id: ReagentId }) {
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
    </svg>
  );
}
