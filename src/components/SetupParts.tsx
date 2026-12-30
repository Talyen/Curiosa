import { Coins, CopyPlus, Crown, HeartPlus, Link2, ShieldMinus } from 'lucide-react';
import { at } from '../game/list';
import type { CSSProperties } from 'react';
import type { OmenDef } from '../game/rules';
import type { DeckId, ElementType } from '../game/types';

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

const omenIcons = [Crown, CopyPlus, Coins, HeartPlus, ShieldMinus, Link2].map((Icon) => (
  <Icon key={Icon.displayName} className="omen-icon" size="1.15em" aria-hidden="true" />
));

export function OmenIcon({ omen }: { omen: OmenDef }) {
  return at(omenIcons, omen.level - 1);
}
