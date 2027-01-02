import { GRIT_ACT } from '../game/threats';
import type { Ailment, ArcanaCard, CardRank, CardSpec, Enemy, ThreatId } from '../game/types';
import { CardEffect, effectOf, INTO } from './CardEffect';
import { CardFace } from './CardFace';
import { elementVars } from './PlayingCard';
import { RichEffectText } from './RichEffectText';
import './move-scene.css';

type Shown = CardSpec & { ailment?: Ailment; threat?: ThreatId; rooted?: boolean };
/** What lies there at each step. Nothing is an empty place. */
type Step = Shown[];

const GONE: Step = [];
const raised = (card: CardSpec) => ({ ...card, rank: Math.min(14, card.rank + 1) as CardRank });

/** What an opponent's move makes of a card that is kept, step by step. Nothing for one that isn't about a single card. */
function stepsOf(threat: ThreatId, card: CardSpec): Step[] | null {
  const marked: Step = [{ ...card, threat }];
  switch (threat) {
    case 'snatch': case 'maul': case 'duel': case 'bite': case 'hunt': case 'gulp': case 'ferry': case 'aim':
      return [marked, GONE];
    case 'tithe': return [marked, GONE];
    case 'net': return [[{ ...card, ailment: 'netted' }], GONE];
    case 'ignite': return [[{ ...card, ailment: 'burning' }], GONE];
    case 'accuse': return [marked, [{ ...card, ailment: 'burning' }], GONE];
    case 'root': return [marked, [{ ...card, rooted: true }]];
    case 'cage': return [marked, [{ ...card, ailment: 'caged' }]];
    case 'bloom': return [[{ ...card, ailment: 'blooming' }], [raised(card)]];
    case 'cocoon': return [marked, [{ ...card, ailment: 'cocooned' }], [{ ...card, element: 'frost' }, { ...card, element: 'frost' }]];
    case 'saw': case 'petrify': case 'brand': case 'gnaw': case 'sting': case 'offer': case 'purify': {
      const into = INTO[threat]!(card);
      return [marked, threat === 'saw' ? [into, into] : [into]];
    }
    default: return null;
  }
}

/** A card the move would visibly change. A Fire card can't be seen to turn to Fire. */
const suits = (threat: ThreatId, card: CardSpec) =>
  card.treatment !== 'fossil' && !card.rubble && !card.pale &&
  (threat === 'brand' ? card.element !== 'fire' : threat === 'cocoon' ? card.element !== 'frost'
    : threat === 'purify' ? Boolean(card.treatment) : threat !== 'bloom' || card.rank < 14);

function Small({ card }: { card: Shown }) {
  const { ailment, threat, rooted, ...face } = card;
  const effect = effectOf({ ...face, id: face.uid }, { ailment, threat, rooted });
  return (
    <span className={`p-card is-deck-preview ${card.rank >= 11 ? 'is-face' : ''} ${ailment === 'burning' ? 'is-burning' : ''}`} style={elementVars(card)}>
      <CardFace card={face} preview />
      {effect && <CardEffect effect={effect} ailment={ailment} />}
    </span>
  );
}

/** The words that say when a move lands. Where it is drawn, its two endings say them instead. */
const IF_KEPT = / (if you Play without (?:it|them))/;
/** Moves that turn to another card once theirs is thrown away, so only playing it is sure. */
const LOOKS_AGAIN: ThreatId[] = ['offer', 'sting', 'hunt', 'saw'];

const Then = () => <svg className="scene-then" viewBox="0 0 10 16"><path d="M2 2l6 6-6 6" /></svg>;

/**
 * What an opponent's next move does, and on the player's own card that it is after, how it ends either way. Without one there is
 * no picture: an AI player took an example 8 for the real target.
 */
export function MoveText({ rule, threat, enemy, marked = [] }: { rule: string; threat: ThreatId; enemy: Enemy; marked?: ArcanaCard[] }) {
  const card = marked.find((c) => suits(threat, c));
  const steps = card && stepsOf(threat, card);
  const forked = steps && IF_KEPT.test(rule);
  const [before, when, after] = forked ? rule.split(IF_KEPT) : [rule];
  // The fork starts from the card as it lies, so a longer story can leave out its first step.
  const ending = forked && steps.length > 2 ? steps.slice(1) : steps;
  const safe = LOOKS_AGAIN.includes(threat) || (enemy.isBoss && enemy.act >= GRIT_ACT) ? 'Played' : 'Played or discarded';
  const story = ending?.map((step, i) => (
    <span key={i} className="scene-step">
      {i > 0 && <Then />}
      {step.length ? step.map((shown, j) => <Small key={j} card={shown} />) : <span className="scene-gone" />}
    </span>
  ));
  return (
    <>
      <p className="move-says"><RichEffectText text={before!} />{when && <span className="move-if"> {when}</span>}{after && <RichEffectText text={after} />}</p>
      {story && (
        <span className={`move-scene ${forked ? 'is-forked' : ''}`} aria-hidden="true">
          {forked ? (
            <>
              <span className="scene-ending"><span className="scene-step"><Small card={{ ...card, threat: undefined }} /></span><span className="scene-when">{safe}</span></span>
              <span className="scene-ending"><span className="scene-run">{story}</span><span className="scene-when">Left in hand when you Play</span></span>
            </>
          ) : story}
        </span>
      )}
    </>
  );
}
