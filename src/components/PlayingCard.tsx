import type { CSSProperties, ReactNode, Ref } from 'react';
import { Ban } from 'lucide-react';
import { ELEMENTS } from '../game/data';
import { getRankFull } from '../game/pokerEngine';
import type { ReagentEffect } from '../game/reagents';
import { COPPER_GOLD, PINS, RUBBLE, treatmentLabel } from '../game/treatments';
import type { Ailment, ArcanaCard, CardSpec, CardStep, ElementType, ThreatId } from '../game/types';
import { Bolt, CardAilment, CardSight, SawBlade } from './Ailments';
import { CardFace, CardMarks, CardPin } from './CardFace';
import { ThreatSigil } from './EnemyStage';
import { ElementSvg } from './FantasyArt';
import { Tooltip } from './Tooltip';
import './marks.css';

/** A reagent at work on a card. `before` is how the card looked when it was applied. */
export interface CardFx {
  /** `source` is the card an Alembic copies. */
  kind: ReagentEffect['kind'] | 'source' | 'saw' | 'shot' | 'haul' | 'taken' | 'cut' | 'stoned';
  before: CardSpec;
  /** Waits for the hand to be turned face up, so the change isn't lost in the deal. An opening hand takes longer. */
  lands?: boolean | 'dealt';
}

/** How long a reagent takes to act, before the speed setting. Matches marks.css. */
export const FX_MS = 1000;
/** How long an opponent takes to be done with a card, once the hand is back. Matches ailments.css. */
export const DEED_MS = 1250;
/** How long a returning hand takes to turn face up. Matches marks.css. */
export const LAND_MS = 650;
/** An opening hand is dealt out in full before a Curio marks a card of it. */
export const DEALT_MS = 1500;

/** The element colors a card's face is drawn with. Set them on whatever holds a CardFace. */
export const elementVars = (card: Pick<CardSpec, 'element'>) => {
  const el = ELEMENTS[card.element];
  return { '--el-color': el.color, '--el-ink': el.ink, '--el-bg': el.bg } as CSSProperties;
};

/** Everything that shows on a card's face, so a change to it can be seen to happen. */
export const faceKey = (c: CardSpec) => [c.rank, c.pale ? 'pale' : c.element, c.treatment, c.pin, c.bonusPower].join();

export function cardName(card: CardSpec): string {
  if (card.rubble) return RUBBLE.name;
  const name = [
    card.pin && `${PINS[card.pin].name.replace(' Pin', '')}-pinned`,
    treatmentLabel(card),
    card.treatment !== 'fossil' && getRankFull(card.rank),
  ].filter(Boolean).join(' ');
  if (card.pale) return `Gray ${name}`;
  // A Fossil is no longer any card, and a Chimera is of every element.
  return card.treatment === 'fossil' || card.treatment === 'chimera' ? name : `${name} of ${ELEMENTS[card.element].name}`;
}

const particles = (className: string, count: number) =>
  Array.from({ length: count }, (_, i) => (
    <span key={i} className={className} style={{ '--i': i } as CSSProperties} />
  ));

function FxLayer({ fx }: { fx: CardFx }) {
  const { kind, before } = fx;
  return (
    <span className={`card-fx is-${kind} ${fx.lands ? 'is-landing' : ''}`} aria-hidden="true">
      {(kind === 'infuse' || kind === 'whet' || kind === 'distil') && (
        <span className="fx-before" style={elementVars(before)}><CardFace card={before} /></span>
      )}
      {kind === 'distil' && particles('fx-vapor', 7)}
      {kind === 'infuse' && <span className="fx-dye" />}
      {kind === 'whet' && particles('fx-spark', 9)}
      {kind === 'saw' && <>{['is-top', 'is-foot'].map((half) => <span key={half} className={`fx-half ${half}`} style={elementVars(before)}><CardFace card={before} /></span>)}<SawBlade /></>}
      {kind === 'shot' && <Bolt />}
      {kind === 'cut' && <span className="fx-slash" />}
      {kind === 'stoned' && <><span className="fx-stone" /><svg className="fx-stone-crack" viewBox="0 0 100 140" preserveAspectRatio="none"><path d="M38 -2L46 30L34 56L52 84L44 112L56 142M34 56L12 66L-2 62M52 84L78 78L102 92M46 30L70 22L82 -2" /></svg></>}
      {kind === 'haul' && <CardAilment kind="netted" />}
      {kind === 'burn' && <><span className="fx-char" />{particles('fx-cinder', 10)}</>}
    </span>
  );
}

interface PlayingCardProps {
  card: ArcanaCard;
  cardRef?: Ref<HTMLButtonElement>;
  isSelected?: boolean;
  isScoring?: boolean;
  contribution?: 'scores' | 'extra';
  /** How the opponent takes this card's element, while that is being counted. */
  affinity?: 'strikes' | 'resisted';
  isPopping?: boolean;
  isDimmed?: boolean;
  isDiscarding?: boolean;
  isRefused?: boolean;
  /** The opponent will take this card if it is still held after the next play. */
  isMarked?: boolean;
  /** The move the mark belongs to, stamped on the card in the same wax as the enemy's own seal. */
  threat?: ThreatId;
  /** Held by the Blight Treant until it scores. */
  isRooted?: boolean;
  /** The element the Hymnal Wraith's light is about to give it. */
  incoming?: ElementType;
  /** What a normal enemy has done to it. */
  ailment?: Ailment;
  /** Played without scoring, and pulled back to the hand. */
  isStuck?: boolean;
  /** Suppressed by an enemy trait (Warded, Crownless, Thick Hide). */
  isMuted?: boolean;
  isHiddenSlot?: boolean;
  /** The reagent in hand can't change this card. */
  isIneligible?: boolean;
  fanAngle?: number;
  fanLift?: number;
  popTilt?: number;
  /** What this card adds, shown while it pops. */
  step?: CardStep | null;
  /** Set once a Crystal has scored, until the play leaves the table. */
  crystal?: CardStep['crystal'];
  fx?: CardFx | null;
  disabled?: boolean;
  onClick?: () => void;
  /** Optional rich tooltip for modified cards (hover/focus on desktop, long-press on touch). */
  tooltip?: ReactNode;
  tooltipDisabled?: boolean;
  onTooltipOpenChange?: (open: boolean) => void;
  onLongPressStart?: () => void;
}

/** Filled, so each root thins to a point as it climbs and crosses the others. */
const ROOTS = [
  'M-3 143L-3 116C10 112 20 104 31 95S50 74 68 71C56 77 48 86 39 98S24 124 26 143Z',
  'M103 143L103 108C90 104 84 92 72 88S42 90 26 72C44 82 60 78 76 81S96 90 103 94Z',
  'M36 143C42 128 56 124 64 114S72 92 88 84C82 94 80 108 72 120S60 134 62 143Z',
  'M-3 104C8 98 10 84 9 72S12 50 20 42C16 54 18 64 17 76S12 102 -3 112Z',
].join('');

export function PlayingCard({
  card,
  cardRef,
  contribution,
  isSelected = false,
  isScoring = false,
  affinity,
  isPopping = false,
  isDimmed = false,
  isDiscarding = false,
  isRefused = false,
  isMarked = false,
  threat,
  isRooted = false,
  incoming,
  ailment,
  isStuck = false,
  isMuted = false,
  isHiddenSlot = false,
  isIneligible = false,
  fanAngle = 0,
  fanLift = 0,
  popTilt = -4,
  step = null,
  crystal,
  fx = null,
  disabled = false,
  onClick,
  tooltip,
  tooltipDisabled = false,
  onTooltipOpenChange,
  onLongPressStart,
}: PlayingCardProps) {
  const badges = isPopping && step
    ? [
        ...(step.held ? [] : [{ kind: 'power', text: `+${step.power}` }]),
        ...(step.addMult ? [{ kind: 'mult', text: `+${step.addMult}` }] : []),
        ...(step.xMult !== 1 ? [{ kind: 'xmult', text: `×${step.xMult}` }] : []),
        ...(step.gold ? [{ kind: 'gold', text: `+$${step.gold}` }] : []),
      ]
    : isDiscarding && card.pin === 'copper' ? [{ kind: 'gold', text: `+$${COPPER_GOLD}` }]
    : [];
  const classes = [
    'p-card',
    isSelected && 'is-selected',
    contribution === 'scores' && 'is-scores',
    contribution === 'extra' && 'is-extra',
    isScoring && 'is-scoring',
    affinity && `is-${affinity}`,
    isPopping && 'is-popping',
    isPopping && step?.held && 'is-held-pop',
    isDimmed && 'is-dimmed',
    isDiscarding && 'is-discarding',
    isRefused && 'is-refused',
    isMarked && 'is-marked',
    isRooted && 'is-rooted',
    ailment && `is-${ailment}`,
    isStuck && 'is-stuck',
    isMuted && 'is-muted',
    isHiddenSlot && 'is-hidden-slot',
    isIneligible && 'is-ineligible',
    card.rank >= 11 && card.treatment !== 'fossil' && ailment !== 'fogged' && 'is-face',
    card.pale && 'is-pale',
    card.rubble && 'is-rubble',
    crystal === 'crack' && 'is-cracking',
    crystal === 'shatter' && 'is-shattering',
    fx && `has-fx fx-${fx.kind}`,
    fx?.kind === 'treat' && fx.lands && (fx.lands === 'dealt' ? 'is-dealt' : 'is-turning'),
  ].filter(Boolean).join(' ');

  const inFog = ailment === 'fogged';
  const button = (
    <button
      ref={cardRef}
      data-card={card.id}
      type="button"
      className={classes}
      style={
        {
          ...(!inFog && elementVars(card)),
          '--fan-rot': `${fanAngle}deg`,
          '--fan-y': `${fanLift}px`,
          '--pop-tilt': `${popTilt}deg`,
        } as CSSProperties
      }
      disabled={disabled}
      aria-pressed={isSelected}
      aria-label={inFog ? 'Card in the fog' : [cardName(card), ...(contribution ? [contribution === 'extra' ? 'spent without scoring' : 'scoring card'] : []), ...(isMarked ? ['marked'] : []), ...(isRooted ? ['rooted'] : []), ...(incoming ? [`turning to ${ELEMENTS[incoming].name}`] : []), ...(ailment ? [ailment] : []), ...(isMuted ? ['muted'] : []), ...badges.map((b) => b.text)].join(', ')}
      onClick={onClick}
    >
      {badges.length > 0 && (
        <span className="card-pop-badges">
          {badges.map((b) => <span key={`${b.kind}-${b.text}`} className={`card-pop-badge is-${b.kind}`}>{b.text}</span>)}
        </span>
      )}
      {isMuted && !isPopping && (
        <span className="card-muted-stamp" aria-hidden="true">
          <Ban size={22} strokeWidth={2.5} />
        </span>
      )}
      {(isPopping && step?.gold) || (isDiscarding && card.pin === 'copper') ? <span className="gild-coin" aria-hidden="true">$</span> : null}
      {fx?.kind === 'copy' && (
        <span className="card-ghost" aria-hidden="true"><CardFace card={card} /></span>
      )}
      {!inFog && <CardFace card={card} />}
      {ailment && <CardAilment kind={ailment} />}
      {isMarked && threat === 'aim' && <CardSight />}
      {isMarked && threat && threat !== 'aim' && <span className="omen-wax card-omen" aria-hidden="true"><ThreatSigil id={threat} /></span>}
      {incoming && (
        <span key={incoming} className="card-pane" style={{ '--pane': ELEMENTS[incoming].ink } as CSSProperties} aria-hidden="true"><ElementSvg element={incoming} /></span>
      )}
      {isRooted && (
        <svg className="card-roots" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">
          <path d={ROOTS} className="is-bark" />
          <path d={ROOTS} className="is-grain" />
        </svg>
      )}
      {fx?.kind === 'treat' && fx.before.treatment && (
        <span className="fx-peel" aria-hidden="true"><CardMarks card={fx.before} /></span>
      )}
      {fx?.kind === 'pin' && fx.before.pin && (
        <span className="fx-peel" aria-hidden="true"><CardPin card={fx.before} /></span>
      )}
      {fx && <FxLayer fx={fx} />}
    </button>
  );

  if (!tooltip) return button;

  return (
    <Tooltip
      content={tooltip}
      disabled={disabled || tooltipDisabled}
      preferred="top"
      triggerMode="long-press"
      onOpenChange={onTooltipOpenChange}
      onLongPressStart={onLongPressStart}
    >
      {button}
    </Tooltip>
  );
}
