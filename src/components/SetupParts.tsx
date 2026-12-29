import type { CSSProperties, Ref } from 'react';
import { ELEMENTS } from '../game/data';
import { OMENS } from '../game/rules';
import type { DeckId, ElementType } from '../game/types';
import { ElementSvg } from './FantasyArt';
import { RichEffectText } from './RichEffectText';

/** The chosen deck, three backs deep. The Lodestone Deck's veins take the color of its element. */
export function DeckStack({ deck, attunement }: { deck: DeckId; attunement: ElementType }) {
  return [0, 1, 2].map((layer) => (
    <span
      key={layer}
      className={`deck-back is-${deck}`}
      style={{ '--layer': layer } as CSSProperties}
      data-element={deck === 'lodestone' ? attunement : undefined}
    />
  ));
}

/** Lodestone's element for this run, in its own color. */
export function Attunement({ element }: { element: ElementType }) {
  return (
    <p className="setup-attunement" style={{ color: ELEMENTS[element].color }}>
      <ElementSvg element={element} size={14} />
      <span>This run: {ELEMENTS[element].name}</span>
    </p>
  );
}

/** Every Omen rule in force, since each Omen brings the ones before it. */
export function OmenRules({ omen, ref }: { omen: number; ref?: Ref<HTMLDListElement> }) {
  return (
    <dl ref={ref} className="omen-rules" aria-live="polite">
      {OMENS.slice(0, omen).map((o) => (
        <div key={o.level} className="omen-rule">
          <dt className="omen-name">{o.name}</dt>
          <dd><RichEffectText text={o.rule} /></dd>
        </div>
      ))}
    </dl>
  );
}
