import { Coins, CopyPlus, Crown, HeartPlus, Link2, ShieldMinus } from 'lucide-react';
import { at } from '../game/list';
import type { CSSProperties, Ref } from 'react';
import { ELEMENTS } from '../game/data';
import { OMENS, type OmenDef } from '../game/rules';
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

const omenIcons = [Crown, CopyPlus, Coins, HeartPlus, ShieldMinus, Link2].map((Icon) => (
  <Icon key={Icon.displayName} className="omen-icon" size="1.15em" aria-hidden="true" />
));

export function OmenIcon({ omen }: { omen: OmenDef }) {
  return at(omenIcons, omen.level - 1);
}

/** Every Omen rule in force, since each Omen brings the ones before it. */
export function OmenRules({ omen, ref }: { omen: number; ref?: Ref<HTMLDListElement> }) {
  return (
    <dl ref={ref} className="omen-rules" aria-live="polite">
      {OMENS.slice(0, omen).map((o) => (
        <div key={o.level} className="omen-rule">
          <dt className="omen-name"><OmenIcon omen={o} />{o.name}</dt>
          <dd><RichEffectText text={o.rule} /></dd>
        </div>
      ))}
    </dl>
  );
}
