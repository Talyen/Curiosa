import type { ArcanaCard, Ailment, CardRank, CardSpec, ThreatId } from '../game/types';
import { ELEMENTS } from '../game/data';
import { getRankShort } from '../game/pokerEngine';
import bars from '../assets/effects/bars.webp';
import char from '../assets/effects/char.webp';
import claws from '../assets/effects/claws.webp';
import coil from '../assets/effects/cord-coil.webp';
import ribbon from '../assets/effects/cord-ribbon.webp';
import silk from '../assets/effects/cord-silk.webp';
import tendril from '../assets/effects/cord-tendril.webp';
import paper from '../assets/effects/burnt-paper.webp';
import rimA from '../assets/effects/burnt-rim-a.webp';
import rimB from '../assets/effects/burnt-rim-b.webp';
import coal from '../assets/effects/coal.webp';
import coalA from '../assets/effects/coal-a.webp';
import coalB from '../assets/effects/coal-b.webp';
import flakes from '../assets/effects/ash-flakes.webp';
import grip from '../assets/effects/grip.webp';
import ice from '../assets/effects/ice.webp';
import roots from '../assets/effects/roots.webp';
import { CardFace } from './CardFace';
import { ElementSvg } from './FantasyArt';
import './effects.css';

/**
 * What an enemy is about to do to a card, or has done. Every enemy draws on these few effects, so one meaning always
 * looks the same and a new enemy needs no art of its own: name its threat or ailment in `effectOf` below.
 *
 * An effect that is still to come only shows at the card's edge, and choosing the card shakes it off. Once it has
 * happened it has the card. The corner index and the pin always stay clear. The textures come from
 * scripts/enemy-effects.py, and every effect is laid over every treatment at /?specimens.
 */
export type CardEffectState =
  /** The enemy's shadow has its fingers on it: it will leave the hand. */
  | { kind: 'grip' }
  /** The card it will turn into is climbing up it. */
  | { kind: 'seep'; into: CardSpec; says: boolean }
  | { kind: 'smolder' }
  | { kind: 'burning' }
  | { kind: 'ice'; owed?: boolean }
  | { kind: 'roots'; owed?: boolean }
  /** Torn out of the deck itself, which only the Bear does. */
  | { kind: 'claws' }
  /** The Countess draws on it, or spores drift up off it. */
  | { kind: 'mist'; spores?: boolean }
  | { kind: 'bars'; owed?: boolean }
  /** Spun into silk, or about to be. */
  | { kind: 'cocoon'; owed?: boolean }
  /** Fastened to other cards, to the next Play or to the hand itself. */
  | { kind: 'tied'; cord: keyof typeof CORDS };

const CORDS = { silk, tendril, ribbon, coil };
const TIED: Partial<Record<Ailment, keyof typeof CORDS>> = { webbed: 'silk', tangled: 'tendril', wedded: 'ribbon', charmed: 'coil' };

/** What a card kept back is about to become. */
export type Turning = Partial<Pick<CardSpec, 'element' | 'rank'>>;

const ranked = (card: CardSpec, by: number) => ({ ...card, rank: Math.min(14, Math.max(2, card.rank + by)) as CardRank });

/** What the marked card would become, for the threats that change a card instead of taking it. */
export const INTO: Partial<Record<ThreatId, (card: CardSpec) => CardSpec>> = {
  brand: (card) => ({ ...card, element: 'fire' }),
  gnaw: (card) => ({ ...card, pale: true }),
  sting: (card) => ({ ...card, treatment: 'crystal', cracked: true }),
  offer: (card) => ({ ...card, treatment: 'fossil', rubble: true }),
  petrify: (card) => ({ ...card, treatment: 'fossil' }),
  purify: (card) => ({ ...card, treatment: undefined, cracked: undefined }),
  saw: (card) => ({ ...card, rank: Math.max(2, Math.floor(card.rank / 2)) as CardRank }),
};

/** The new index is only shown when it differs from the old one. A stone has none. */
const seep = (card: CardSpec, into: CardSpec): CardEffectState => ({ kind: 'seep', into, says: into.treatment !== 'fossil' && (into.rank !== card.rank || into.element !== card.element || Boolean(into.pale && !card.pale)) });

export function effectOf(card: ArcanaCard, { ailment, threat, incoming, rooted }: { rooted?: boolean; ailment?: Ailment; threat?: ThreatId; incoming?: Turning }): CardEffectState | null {
  if (rooted) return { kind: 'roots' };
  if (ailment === 'burning') return { kind: 'burning' };
  if (ailment === 'frozen') return { kind: 'ice' };
  if (ailment === 'caged') return { kind: 'bars' };
  if (ailment === 'netted') return { kind: 'grip' };
  if (ailment === 'spored') return { kind: 'mist', spores: true };
  if (ailment === 'cocooned') return { kind: 'cocoon' };
  if (ailment === 'blooming') return seep(card, ranked(card, 1));
  const cord = ailment && TIED[ailment];
  if (cord) return { kind: 'tied', cord };
  if (incoming) return seep(card, { ...card, ...incoming });
  if (!threat) return null;
  if (threat === 'cage') return { kind: 'bars', owed: true };
  if (threat === 'cocoon') return { kind: 'cocoon', owed: true };
  if (threat === 'root') return { kind: 'roots', owed: true };
  if (threat === 'freeze') return { kind: 'ice', owed: true };
  if (threat === 'maul') return { kind: 'claws' };
  if (threat === 'thirst') return { kind: 'mist' };
  if (threat === 'accuse') return { kind: 'smolder' };
  const into = INTO[threat];
  return into ? seep(card, into(card)) : { kind: 'grip' };
}

/** The rim of a change takes the color of what is coming. */
const rimOf = (card: CardSpec) =>
  card.rubble || card.treatment === 'fossil' ? '#ffd9b0' : card.pale ? '#f4f4f2' : ELEMENTS[card.element].color;

/** Flakes of ash, some still lit, rising from whatever burns. */
export const AshDrift = () => <span className="ash-drift"><img src={flakes} alt="" draggable={false} /></span>;

/** A card is eaten away, its edge still glowing. A Curio only glows through, like a coal. */
const Burnt = ({ away }: { away: boolean }) => (
  <span className={`burnt ${away ? 'is-away' : ''}`}>
    <img className="effect-sheet" src={away ? paper : coal} alt="" draggable={false} />
    <img className="effect-sheet ember-glow" src={away ? rimA : coalA} alt="" draggable={false} />
    <img className="effect-sheet ember-glow" src={away ? rimB : coalB} alt="" draggable={false} />
    <AshDrift />
  </span>
);

function Effect({ effect }: { effect: CardEffectState }) {
  switch (effect.kind) {
    case 'grip':
      return <span className="grip-reach"><img className="effect-sheet" src={grip} alt="" draggable={false} /></span>;
    case 'seep': {
      const { into, says } = effect;
      const el = ELEMENTS[into.element];
      return (
        <span className="seep-climb" style={{ '--rim': rimOf(into), '--el-color': el.color, '--el-ink': el.ink, '--el-bg': el.bg } as React.CSSProperties}>
          <span className="seep-under">
            <span className="seep-face"><CardFace card={into} /></span>
            {/* It says what the card would be, in the corner that is already under. */}
            {says && (
              <span className={`seep-index ${into.pale ? 'is-pale' : ''}`}>
                <span>{getRankShort(into.rank)}</span>
                {!into.pale && into.treatment !== 'chimera' && <ElementSvg element={into.element} />}
              </span>
            )}
          </span>
          <span className="seep-rim" />
        </span>
      );
    }
    case 'smolder':
      return <span className="smolder-creep"><img className="effect-sheet" src={char} alt="" draggable={false} /></span>;
    case 'burning':
      return <Burnt away />;
    case 'ice':
      return <><span className="ice-grown"><img className="effect-sheet" src={ice} alt="" draggable={false} /></span>{!effect.owed && <span className="ice-gleam" />}</>;
    case 'roots':
      return <span className="roots-climb"><img className="effect-sheet" src={roots} alt="" draggable={false} /></span>;
    case 'claws':
      return <img className="effect-sheet claws-rake" src={claws} alt="" draggable={false} />;
    case 'mist':
      return <span className={`mist-rise ${effect.spores ? 'is-spores' : ''}`}><span /></span>;
    case 'bars':
      return <span className="bars-fall"><img className="effect-sheet" src={bars} alt="" draggable={false} /></span>;
    case 'cocoon':
      return <span className="cocoon-spun">{(effect.owed ? [0, 1] : [0, 1, 2, 3, 4, 5, 6]).map((i) => <img key={i} className="cord" style={{ '--turn': i } as React.CSSProperties} src={silk} alt="" draggable={false} />)}</span>;
    case 'tied':
      return <img className="cord" src={CORDS[effect.cord]} alt="" draggable={false} />;
  }
}

export function CardEffect({ effect, ailment }: { effect: CardEffectState; ailment?: Ailment }) {
  const owed = effect.kind === 'grip' || effect.kind === 'seep' || effect.kind === 'smolder' || effect.kind === 'claws' || (effect.kind === 'mist' && !effect.spores) || ('owed' in effect && effect.owed);
  return (
    <span className={`card-effect is-${effect.kind} ${owed ? 'is-owed' : ''} ${ailment ? `card-ailment is-${ailment}` : ''}`} aria-hidden="true">
      <Effect effect={effect} />
    </span>
  );
}

/** The enemy's shadow over anything that isn't a card: the purse, the Discard button. */
export const Reach = () => <span className="reach" aria-hidden="true"><img src={grip} alt="" draggable={false} /></span>;

/** The Frostwarden's cold, on the button that lets it in. */
export const Rime = () => <span className="reach is-rime" aria-hidden="true"><img src={ice} alt="" draggable={false} /></span>;

/** What an enemy does to a Curio: reaches for it, puts it in the dark, or heats it. */
export function CurioEffect({ kind, owed = false }: { kind: 'grip' | 'smoke' | 'embers'; owed?: boolean }) {
  return (
    <span className={`curio-effect is-${kind} ${owed ? 'is-owed' : ''}`} aria-hidden="true">
      {kind === 'grip' ? <span className="grip-reach"><img className="effect-sheet" src={grip} alt="" draggable={false} /></span>
        : kind === 'smoke' ? <span className="smoke-drift" />
        : <Burnt away={false} />}
    </span>
  );
}
