import type { CSSProperties } from 'react';
import { REAGENTS, type ReagentId } from '../game/reagents';
import type { CardRank, CardSpec } from '../game/types';
import { CardFace } from './CardFace';
import { elementVars } from './PlayingCard';
import { RichEffectText } from './RichEffectText';

type Shown = Pick<CardSpec, 'rank' | 'element'> & Partial<Pick<CardSpec, 'treatment' | 'cracked' | 'pin' | 'crowned'>> & {
  /** Played, so it stands above those kept in hand. */
  played?: boolean;
};

/** What each word looks like on the table. */
const EXAMPLES: Record<string, readonly Shown[]> = {
  Solo: [{ rank: 14, element: 'arcane' }],
  Face: [{ rank: 11, element: 'fire' }, { rank: 12, element: 'nature' }, { rank: 13, element: 'frost' }],
  Pure: [{ rank: 3, element: 'frost' }, { rank: 7, element: 'frost' }, { rank: 12, element: 'frost' }],
  Held: [{ rank: 4, element: 'nature' }, { rank: 9, element: 'arcane', played: true }, { rank: 7, element: 'fire' }],
  Streak: [{ rank: 4, element: 'fire' }, { rank: 4, element: 'nature' }],
  Crystal: [{ rank: 7, element: 'fire', treatment: 'crystal' }, { rank: 7, element: 'fire', treatment: 'crystal', cracked: true }],
  Talisman: [{ rank: 13, element: 'frost', treatment: 'talisman' }],
};

/** A word shown on real cards, beside what it means. The meaning says it all, so they are only a picture. */
export function KeywordCards({ term }: { term: string }) {
  const cards = EXAMPLES[term];
  return cards ? <Row name={term} cards={cards} /> : null;
}

function Row({ name, cards }: { name: string; cards: readonly Shown[] }) {
  return (
    <span className="meaning-cards" aria-hidden="true" data-apart={cards.length === 2 || undefined}>
      {cards.map((shown, i) => {
        const { played: _, ...face } = shown;
        const card: CardSpec = { uid: `${name}-${i}`, ...face };
        return (
          <span key={i} className={`p-card is-deck-preview ${card.rank >= 11 ? 'is-face' : ''} ${shown.played ? 'is-played' : ''}`} style={{ ...elementVars(card), '--i': i } as CSSProperties}>
            <CardFace card={card} preview />
          </span>
        );
      })}
    </span>
  );
}

/** A hand that says what a Curio means faster than its rule can, and what it makes. */
const CURIO_HANDS: Record<string, { cards: readonly Shown[]; makes: string }> = {
  'good-neighbors': { cards: [{ rank: 8, element: 'fire' }, { rank: 8, element: 'frost' }, { rank: 7, element: 'nature' }, { rank: 7, element: 'arcane' }], makes: 'Full House' },
  'humble-pie': { cards: [{ rank: 5, element: 'frost' }, { rank: 4, element: 'fire' }, { rank: 3, element: 'nature' }, { rank: 3, element: 'arcane' }, { rank: 2, element: 'frost' }], makes: 'Full House' },
  usurper: { cards: [{ rank: 13, element: 'arcane' }, { rank: 13, element: 'fire', crowned: true }, { rank: 13, element: 'nature', crowned: true }], makes: 'Three of a Kind' },
  'unbroken-seal': { cards: [{ rank: 9, element: 'fire' }, { rank: 8, element: 'frost' }, { rank: 6, element: 'arcane' }, { rank: 5, element: 'nature' }, { rank: 4, element: 'fire' }], makes: 'Straight' },
  'astral-astrolabe': { cards: [{ rank: 13, element: 'frost' }, { rank: 10, element: 'frost' }, { rank: 7, element: 'arcane' }, { rank: 5, element: 'frost' }, { rank: 2, element: 'frost' }], makes: 'Flush' },
  'twin-prism': { cards: [{ rank: 12, element: 'fire' }, { rank: 9, element: 'frost' }, { rank: 8, element: 'fire' }, { rank: 5, element: 'frost' }, { rank: 3, element: 'fire' }], makes: 'Flush' },
  'dragonscale-brooch': { cards: [{ rank: 9, element: 'fire' }, { rank: 8, element: 'nature' }, { rank: 14, element: 'arcane' }, { rank: 6, element: 'frost' }, { rank: 5, element: 'nature' }], makes: 'Straight' },
  'four-pointed-star': { cards: [{ rank: 9, element: 'fire' }, { rank: 8, element: 'frost' }, { rank: 7, element: 'nature' }, { rank: 6, element: 'arcane' }], makes: 'Straight' },
  'harlequin-mask': { cards: [{ rank: 13, element: 'frost' }, { rank: 12, element: 'nature' }, { rank: 11, element: 'fire' }], makes: 'Three of a Kind' },
  'velvet-cord': { cards: [{ rank: 7, element: 'fire', played: true }, { rank: 7, element: 'nature' }, { rank: 7, element: 'arcane' }], makes: '{r:+8 Mult}' },
  'ember-signet': { cards: [{ rank: 13, element: 'fire' }, { rank: 10, element: 'fire' }, { rank: 7, element: 'fire' }, { rank: 4, element: 'fire' }, { rank: 2, element: 'fire' }], makes: '{r:+15 Mult}' },
  'twin-fang-dagger': { cards: [{ rank: 11, element: 'frost' }, { rank: 11, element: 'fire' }, { rank: 4, element: 'nature' }, { rank: 4, element: 'arcane' }], makes: '{r:+12 Mult}' },
  'prismatic-lens': { cards: [{ rank: 5, element: 'fire' }, { rank: 12, element: 'nature' }, { rank: 9, element: 'nature' }, { rank: 8, element: 'nature' }, { rank: 2, element: 'nature' }], makes: 'Flush' },
  'collectors-loupe': { cards: [{ rank: 3, element: 'frost' }, { rank: 3, element: 'nature' }], makes: '{r:+8 Mult}' },
  'chimera-crest': { cards: [{ rank: 9, element: 'fire' }, { rank: 9, element: 'frost' }, { rank: 9, element: 'nature' }, { rank: 9, element: 'arcane' }], makes: '{r:×3 Mult}' },
  'gilded-tray': { cards: [{ rank: 8, element: 'fire' }, { rank: 8, element: 'nature' }, { rank: 13, element: 'frost' }, { rank: 10, element: 'arcane' }, { rank: 6, element: 'fire' }], makes: 'All 5 score' },
  'minting-die': { cards: [{ rank: 6, element: 'frost' }, { rank: 6, element: 'arcane' }], makes: '{g:$2}' },
};
export function CurioHand({ id }: { id: string }) {
  const hand = CURIO_HANDS[id];
  return hand ? <span className="curio-hand"><Row name={id} cards={hand.cards} /><span className="curio-hand-makes"><RichEffectText text={hand.makes} /></span></span> : null;
}

/** Where a Curio stands now, kept apart from its rule so what it has grown to is seen at once. */
export function CurioNow({ standing }: { standing?: string | null }) {
  if (!standing) return null;
  const [, grown] = standing.match(/^Now (\{.*)/) ?? [];
  return <p className={`curio-now ${grown ? 'is-grown' : ''}`}>{grown && <span>Now</span>}<span><RichEffectText text={grown ?? standing} /></span></p>;
}

const PLAIN: Shown = { rank: 7, element: 'nature' };
/** A plain card, and what this makes of it. Nothing for what takes cards away, doubles them or needs two. */
function madeBy(id: ReagentId): Shown | null {
  const { effect } = REAGENTS[id];
  switch (effect.kind) {
    case 'infuse': return { ...PLAIN, element: effect.element };
    case 'whet': return { ...PLAIN, rank: (PLAIN.rank + 1) as CardRank };
    case 'treat': return { ...PLAIN, treatment: effect.treatment };
    case 'pin': return { ...PLAIN, pin: effect.pin };
    default: return null;
  }
}

/** What a reagent does, seen on a card before and after. */
export function ReagentCards({ id }: { id: ReagentId }) {
  const made = madeBy(id);
  const from = made?.element === 'nature' && REAGENTS[id].effect.kind === 'infuse' ? { ...PLAIN, element: 'fire' as const } : PLAIN;
  return made && <span className="reagent-cards"><Row name={id} cards={[from, made]} /></span>;
}
