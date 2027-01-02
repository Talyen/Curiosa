import { sfx } from '../audio';
import { isKey, keyFor, usableKey } from '../bindings';
import { topDialog } from '../dialogs';
import { dealIn, finishDeal } from '../deal';
import { shake } from '../flight';
import { haptic } from '../haptics';
import { prefersReducedMotion, released } from '../motion';
import { handWeight, raiseHand } from '../handRise';
import { useCardCarry } from '../useCardCarry';
import { stir, useNudge } from '../useNudge';
import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { canApply, previewOn, REAGENTS, replacedBy, type ReagentId } from '../game/reagents';
import { draggedBy, stuckIds } from '../game/run';
import { wantedBy } from '../game/curioCards';
import { AILMENTS, inAct, ROOTED, threatRule, THREATS } from '../game/threats';
import { isFaceCard } from '../game/traits';
import { cardChanges, isEveryElement, treatmentEffects } from '../game/treatments';
import type { Ailment, ArcanaCard, CardRank, CardStep, DeckId, ElementType, Enemy, Relic, ScoreBreakdown, ThreatId } from '../game/types';
import { useClaimedTouch } from '../useClaimedTouch';
import { Reach, Rime, type Turning } from './CardEffect';
import { cardName, type CardFx, PlayingCard } from './PlayingCard';
import { RollingNumber } from './RollingNumber';
import { ScoreEquation } from './ScoreEquation';
import { Settle } from './Settle';
import { Satchel } from './Satchel';
import { CurioShelf, type CurioShelfProps, type RelicFlare } from './CurioShelf';
import { RichEffectText } from './RichEffectText';
import { dismissAllTooltips } from './Tooltip';
import { TooltipText } from './TooltipText';

export interface LiveScoreDisplay {
  handName: string;
  /** What the name was hidden behind until now. It turns over a letter at a time before the count. */
  unmasks?: string;
  handLevel: number;
  power: number;
  mult: number;
  elementalMult: number;
  /** What the latest step multiplied Mult by, or 1 if it added. */
  times?: number;
  /** Names the two numbers for a new player: Power and Mult are what Curios and Tomes go on to raise. */
  named?: boolean;
  /** The weakness and resistance this hand meets, which explain `elementalMult`. */
  affinities: ElementType[];
  totalDamage: number | null;
  isAnimating: boolean;
  pulseKey: number;
}

export interface CardOriginRect {
  left: number;
  top: number;
  rot: number;
}

export interface CastingState {
  playedCards: ArcanaCard[];
  origins: Record<string, CardOriginRect>;
  scoringIds: string[];
  /** The card under a Prismatic Lens. */
  lensedId?: string;
  /** The rank The Usurper gives the 2s. */
  crownedAs?: CardRank;
  /** Talismans kept in hand. They stay in view, since they act from there. */
  held: ArcanaCard[];
  /** Rooted cards that scored nothing. They go back to the hand as the rest are swept away. */
  stuck: string[];
  /** What the card acting now adds. */
  active: CardStep | null;
  /** Crystals that have scored, and how that left them. */
  broken: Record<string, CardStep['crystal']>;
  phase: 'enter' | 'scoring' | 'elemental' | 'total' | 'strike' | 'sweep';
  burstDamage: number | null;
  /** The played cards turn over as the total gets ready to leave. */
  folding?: boolean;
  /** They stay out past the hit, since it is the player's best ever. */
  honored?: boolean;
}

/** A plain card that scores as a Crystal has just been turned to one, and shows it from that moment. */
const asGlass = (card: ArcanaCard, casting: CastingState | null): ArcanaCard =>
  casting?.broken[card.id] && !card.treatment ? { ...card, treatment: 'crystal' } : card;

interface PokerTableProps {
  hand: ArcanaCard[];
  relics: Relic[];
  boundCurios?: string[];
  selectedIds: string[];
  discardingIds: string[];
  /** Only a discard is on its way out, so the cards that stay can already be chosen. */
  clearing?: boolean;
  turnsLeft: number;
  discardsLeft: number;
  /** What the fight began with, if some may be spent. */
  enemy: Enemy;
  enemyBanner: ReactNode;
  /** The card the opponent will take, and the Curio it has silenced or is about to silence. */
  markedIds?: string[];
  /** Cards that would undo what the opponent means to do. They rise while the player looks at it. */
  answerIds?: string[];
  /** A broken phase has put its move off once, and nothing will again. */
  overdue?: boolean;
  /** The chosen cards would undo what it has done. */
  answered?: boolean;
  /** The next Discard sets off the opponent's move, so its hand is on the button. */
  discardWakes?: boolean;
  /** The enemy's next move, which the marked card is stamped with. */
  threat?: ThreatId;
  hushedId?: string;
  hushTargetId?: string;
  heatedId?: string;
  /** Cards that leave the hand only by scoring. */
  rootedIds?: string[];
  /** What a normal enemy has done to cards in this hand. */
  ailing?: { kind: Ailment; ids: string[] };
  /** The Curio on a chain, and the plays it has left. */
  hooked?: { id: string; left: number };
  /** The element the Wraith's light brings to each card, if the chosen ones are played. */
  incoming?: Map<string, Turning>;
  /** The opponent is under the sand, where nothing can hit it. */
  outOfReach?: boolean;
  /** The Curio the Archivist has lent. */
  lentId?: string;
  padlocks?: CurioShelfProps['padlocks'];
  /** An effect that lands as the hand returns, without holding it up. */
  landing?: Record<string, CardFx> | null;
  relicFlare: RelicFlare | null;
  /** Where a Curio that keeps count stands now. */
  curioStanding: (relic: Relic) => string | null;
  scoreDisplay: LiveScoreDisplay | null;
  preview: ScoreBreakdown | null;
  casting: CastingState | null;
  speedScale: number;
  /** The speed as it is now, with any hurry. */
  pace?: number;
  onClear: () => void;
  onToggleCard: (id: string) => void;
  onMoveCard?: (id: string, to: number) => void;
  onMoveCurio: (id: string, to: number) => void;
  onPlayHand: (origins: Record<string, CardOriginRect>) => void;
  onDiscard: () => void;
  onSort: () => void;
  deckId: DeckId;
  /** Lodestone's element for this run, which tints the backs. */
  deckElement?: ElementType;
  satchel: ReagentId[];
  /** The satchel slot being applied to the hand, if any. */
  applying: number | null;
  /** Cards a reagent is acting on, by id. */
  cardFx: Record<string, CardFx> | null;
  onPickReagent: (slot: number) => void;
  onCancelReagent: () => void;
  onApplyReagent: () => void;
  onOpenPause?: () => void;
  /** Speeds up the scoring being shown. */
  onHurry: () => void;
  /** What stirs to show it can be moved. */
  nudge: 'hand' | 'curios' | 'cards' | null;
  /** Out of sight, to prepare the effects. It leaves the keyboard alone. */
  rehearsing?: boolean;
}

/** What is left to spend, in the lettering of its word. A spent one lifts away as the next count settles. */
function DockCount({ left, burns }: { left: number; /** The last one is hot. */ burns?: boolean }) {
  const now = useRef<HTMLSpanElement>(null);
  const gone = useRef<HTMLSpanElement>(null);
  const before = useRef(left);
  useLayoutEffect(() => {
    const was = before.current;
    before.current = left;
    if (was === left || !gone.current || prefersReducedMotion()) return;
    gone.current.textContent = String(was);
    const away = left < was ? -1 : 1;
    released(gone.current.animate([
      { transform: 'none', opacity: 1 },
      { transform: `translateY(${away * 0.55}em) rotate(${away * -9}deg)`, opacity: 0 },
    ], { duration: 260, easing: 'ease-in' }));
    released(now.current?.animate([
      { transform: `translateY(${away * -0.4}em) scale(0.8)`, opacity: 0 },
      { transform: 'none', opacity: 1 },
    ], { duration: 300, delay: 140, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.35)', fill: 'backwards' }));
  }, [left]);
  return (
    <span className="dock-count" data-last={(burns && left === 1) || undefined} aria-hidden="true">
      <span ref={now}>{left}</span>
      <span ref={gone} className="dock-count-gone" />
    </span>
  );
}

/** What Overgrowth Idol is about to do to a Held card. */
const OVERGROWN: Turning = { element: 'nature' };

/** How far outside a card a press can land and still have been meant for it. */
const NEAR_MISS = 14;

/** Letters that fit on one line of a phone. */
const NOTE_LINE = 42;

export function PokerTable({
  hand,
  relics,
  boundCurios = [],
  selectedIds,
  discardingIds,
  clearing = false,
  turnsLeft,
  discardsLeft,
  enemy,
  enemyBanner,
  markedIds,
  answerIds,
  overdue = false,
  answered = false,
  discardWakes,
  threat,
  hushedId,
  hushTargetId,
  heatedId,
  rootedIds = [],
  ailing,
  hooked,
  lentId,
  incoming,
  outOfReach = false,
  padlocks,
  landing = null,
  relicFlare,
  curioStanding,
  scoreDisplay,
  preview,
  casting,
  speedScale,
  pace = speedScale,
  onClear,
  onToggleCard: toggleCard,
  onMoveCard,
  onMoveCurio,
  onPlayHand,
  onDiscard: discardChosen,
  onSort,
  deckId,
  deckElement,
  satchel,
  applying,
  cardFx,
  onPickReagent,
  onCancelReagent,
  onApplyReagent,
  onOpenPause,
  onHurry,
  nudge,
  rehearsing = false,
}: PokerTableProps) {
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window === 'undefined' || window.matchMedia('(min-width: 651px)').matches
  );
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 651px)');
    const onChange = () => setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Track which cards were flipped face-down in the bookend stacks so they reveal smoothly
  // on the exact frame casting ends (no 1-frame face-up flash, and never colliding with newly drawn cards).
  const [revealingIds, setRevealingIds] = useState<Set<string>>(() => new Set());
  const [prevCasting, setPrevCasting] = useState<CastingState | null>(casting);
  const faceDownIdsRef = useRef<string[]>([]);

  const castingPlayedIdx = casting ? new Map(casting.playedCards.map((pc, i) => [pc.id, i])) : null;
  const castingHeldIds = casting ? new Set(casting.held.map((h) => h.id)) : null;
  const castingScoringIds = casting ? new Set(casting.scoringIds) : null;
  const castingUnplayed = casting && castingPlayedIdx ? hand.filter((c) => !castingPlayedIdx.has(c.id)) : null;
  const castingUnplayedIdx = castingUnplayed ? new Map(castingUnplayed.map((c, i) => [c.id, i])) : null;

  if (casting && castingUnplayed && castingHeldIds && isDesktop && !prefersReducedMotion()) {
    faceDownIdsRef.current = castingUnplayed
      .filter((c) => !castingHeldIds.has(c.id))
      .map((c) => c.id);
  }

  if (prevCasting !== casting) {
    setPrevCasting(casting);
    if (prevCasting && !casting && isDesktop && !prefersReducedMotion()) {
      setRevealingIds(new Set(faceDownIdsRef.current));
    } else if (casting && revealingIds.size > 0) {
      setRevealingIds(new Set());
    }
  }

  useEffect(() => {
    if (!casting) faceDownIdsRef.current = [];
  }, [casting]);

  useEffect(() => {
    if (revealingIds.size === 0) return;
    const t = window.setTimeout(() => setRevealingIds(new Set()), Math.round(580 * speedScale));
    return () => window.clearTimeout(t);
  }, [revealingIds, speedScale]);

  const satchelId = applying === null ? undefined : satchel[applying];
  const reagent = satchelId ? (REAGENTS[satchelId] ?? null) : null;
  const [refusedId, setRefusedId] = useState<string | null>(null);
  const refuseTimer = useRef(0);
  const refuseRaf = useRef(0);
  const suppressClickTimer = useRef(0);
  useEffect(() => () => {
    window.clearTimeout(refuseTimer.current);
    cancelAnimationFrame(refuseRaf.current);
    window.clearTimeout(suppressClickTimer.current);
  }, []);
  const chosen = selectedIds.flatMap((id) => hand.filter((c) => c.id === id));
  /** Enough cards are chosen, and an Alembic has two different ones. */
  const reagentReady = Boolean(
    reagent &&
    chosen.length >= (reagent.needs ?? 1) &&
    !(reagent.effect.kind === 'distil' && chosen.length === 2 && chosen[0]?.uid === chosen[1]?.uid)
  );
  /** The reagent in hand can't change this card, or an Alembic would copy it onto its own twin. */
  /** The opponent is still busy with the last hand's cards, so nothing shows yet of what it means to do next. */
  const midDeed = Object.values(cardFx ?? {}).some(({ kind }) => kind === 'saw' || kind === 'taken' || kind === 'stoned');
  const ailmentOf = (id: string) => (ailing?.ids.includes(id) ? ailing.kind : undefined);
  const isCardIneligible = (card: ArcanaCard, picked = selectedIds) => {
    if (!reagent) return false;
    if (card.rubble || !canApply(reagent, card, deckId)) return true;
    return reagent.effect.kind === 'distil' && picked.length === 1 && picked[0] !== card.id &&
      hand.find((c) => c.id === picked[0])?.uid === card.uid;
  };
  const limit = reagent?.targets ?? 5;
  /** Cards tied to one that is chosen, which would be discarded with it gone. */
  const tugged = draggedBy({ ailing, hand }, selectedIds);
  /** Everything chosen that the player picked up, and not the Cobra. */
  const charmed = !reagent && ailing?.kind === 'charmed' ? ailing.ids : [];
  const picked = selectedIds.filter((id) => !charmed.includes(id));
  /** Whether a card moved here would stay. Ice keeps its cards at the ends of the hand. */
  const staysAt = (id: string, over: string) =>
    ailmentOf(id) !== 'frozen' && ailmentOf(over) !== 'frozen';
  const stuck = stuckIds({ ailing, hand });
  /** One more card can join those already picked. */
  const canPick = (id: string, picked = selectedIds) => {
    const card = hand.find((c) => c.id === id);
    if (!reagent && stuck.includes(id)) return false;
    const room = (reagent && limit === 1) || picked.length + Number(!picked.includes(id)) <= limit;
    return room && !(card && isCardIneligible(card, picked));
  };
  const refuseCard = (id: string) => {
    sfx.refuse();
    haptic.refuse();
    setRefusedId(null);
    window.clearTimeout(refuseTimer.current);
    cancelAnimationFrame(refuseRaf.current);
    refuseRaf.current = requestAnimationFrame(() => setRefusedId(id));
    refuseTimer.current = window.setTimeout(() => setRefusedId(null), 420);
  };
  // A hand holds five cards at most, and a reagent its own number. Shake one too many, or a
  // card the reagent can't change, instead of ignoring it.
  const onToggleCard = (id: string) => {
    if (charmed.includes(id) || (!selectedIds.includes(id) && !canPick(id))) {
      refuseCard(id);
      return;
    }
    toggleCard(id);
  };
  // Rooted cards stay behind, and tug if they are all that was chosen. The Jelly holds on, and so nothing goes.
  const onDiscard = () => {
    const held = picked.find((id) => ailmentOf(id) === 'tangled');
    if (held) return refuseCard(held);
    if (picked[0] && picked.every((id) => rootedIds.includes(id))) refuseCard(picked[0]);
    else discardChosen();
  };
  /** When the hand last stirred, so quick presses don't pile up. */
  const stirred = useRef(-Infinity);
  /** A press on Play, Discard or a reagent's button that can't act yet. What is missing answers: the cards, if none is chosen. */
  const answerPress = (button: 'play' | 'discard') => {
    if (isAnimating) return;
    const left = reagent ? 1 : button === 'play' ? turnsLeft : discardsLeft;
    const rubble = button === 'play' && chosen.find((c) => c.rubble);
    if (left > 0 && rubble) return refuseCard(rubble.id);
    if (left > 0 && !picked.length) {
      if (performance.now() - stirred.current < 500) return;
      stirred.current = performance.now();
      sfx.slip();
      haptic.tap();
      const open = hand.filter((c) => canPick(c.id)).flatMap((c) => handNodeMap.current.get(c.id) ?? []);
      return stir(open, 'rise', 26);
    }
    sfx.refuse();
    haptic.refuse();
    shake(arena.current?.querySelector(`.arcade-btn.is-${button} .dock-word`));
  };
  /** The place a button stands in hears a press only while the button itself can't. */
  const answers = (button: 'play' | 'discard') => (event: React.MouseEvent) => {
    if (event.target === event.currentTarget) answerPress(button);
  };
  // The hand's name answers when a card changes what the selection makes.
  const whisperRef = useRef<HTMLDivElement>(null);
  const lastWorth = useRef(0);
  const made = casting || reagent ? null : preview;
  const pattern = made?.patternName ?? null;
  // A better hand than the one just chosen lands harder the rarer it is. A worse one only changes its name.
  useEffect(() => {
    const worth = made ? made.basePower * made.baseMult : 0;
    const better = made && made.patternKey !== 'high_card' && worth > lastWorth.current;
    lastWorth.current = worth;
    if (better) raiseHand(whisperRef.current ?? handSection.current?.querySelector('.whisper-stage-slot .spell-equation') ?? null, made.scoringIds.flatMap((id) => handNodeMap.current.get(id) ?? []), handWeight(made.patternKey));
    // Only as the hand becomes another.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pattern]);

  const isAnimating = casting !== null || discardingIds.length > 0 || cardFx !== null;
  const canChoose = (id: string) => (!isAnimating || clearing) && !discardingIds.includes(id);
  const arena = useRef<HTMLDivElement>(null);
  useClaimedTouch(arena, '[data-curio], .card-fan .p-card');
  useNudge(arena, '.card-fan [data-card]', 'rise', nudge === 'hand' && !isAnimating, true);
  useNudge(arena, '.curio-shelf .curio-seat-face', 'sway', nudge === 'curios' && !isAnimating);
  useNudge(arena, '.card-fan [aria-pressed=true]', 'sway', nudge === 'cards' && !isAnimating);
  const sweep = useRef<{
    pointer: number;
    start: string;
    x: number;
    y: number;
    selecting: boolean;
    visited: Set<string>;
    selected: Set<string>;
  } | null>(null);
  const suppressNextClick = useRef(false);
  const carry = useCardCarry();
  const mouse = useRef(false);

  const shortcutRef = useRef<(event: KeyboardEvent) => void>(() => {});
  shortcutRef.current = (event: KeyboardEvent) => {
    // A click leaves focus on what it pressed. Enter only presses that again for someone moving by keyboard.
    const pressesFocused = (selector: string) =>
      document.documentElement.dataset.keyboard !== undefined && Boolean((event.target as HTMLElement | null)?.closest(selector));
    if (casting && !event.repeat && (event.key === 'Enter' || event.key === ' ' || usableKey(event.key) === keyFor('play')) && !topDialog()) {
      if (pressesFocused('button:not(:disabled), a[href]')) return;
      event.preventDefault();
      onHurry();
      return;
    }
    if (event.defaultPrevented || (isAnimating && !(clearing && /^[1-9]$/.test(event.key))) || event.repeat || event.ctrlKey || event.altKey || event.metaKey ||
        topDialog()) return;
    const target = event.target as HTMLElement | null;
    if (target && target.matches('input, textarea, select')) return;
    if (event.key === 'Escape') {
      if (reagent) onCancelReagent();
      else if (picked.length > 0) onClear();
      else if (onOpenPause) {
        event.preventDefault();
        onOpenPause();
      }
      return;
    }
    if (/^[1-9]$/.test(event.key)) {
      const card = hand[Number(event.key) - 1];
      if (card && canChoose(card.id)) {
        if (target?.closest('button') && !target.closest('.card-fan')) target.blur();
        onToggleCard(card.id);
      }
      return;
    }
    if (isKey(event, 'sort')) {
      onSort();
      return;
    }
    if (isKey(event, 'discard')) {
      if (reagent) return;
      if (picked.length > 0 && discardsLeft > 0) handleDiscardClick();
      else answerPress('discard');
      return;
    }
    if (isKey(event, 'play')) {
      if (reagent ? !reagentReady : !selectedIds.length || turnsLeft <= 0 || outOfReach || chosen.some((c) => c.rubble)) answerPress('play');
      else if (reagent) onApplyReagent();
      else handlePlayClick();
    }
  };
  useEffect(() => {
    if (rehearsing) return;
    const listener = (event: KeyboardEvent) => shortcutRef.current(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [rehearsing]);
  const handSection = useRef<HTMLDivElement>(null);

  // Picking up a single changed card is how you read what was done to it.
  const effects = treatmentEffects(relics, padlocks?.ids.length ? padlocks.ids : hushedId);
  const [read, setRead] = useState<string | null>(null);
  const wanted = read ? wantedBy(relics, read, hand, enemy) : undefined;
  const [openCardTipId, setOpenCardTipId] = useState<string | null>(null);
  const changesOf = (card: ArcanaCard): { name: string; rule: string; note?: string }[] => [
    ...(threat && markedIds?.includes(card.id) ? [{ name: THREATS[threat].short, rule: inAct(threatRule(threat, enemy), enemy) }] : []),
    ...(rootedIds.includes(card.id) ? [ROOTED] : []),
    ...(ailmentOf(card.id) ? [AILMENTS[ailmentOf(card.id)!]] : []),
    ...cardChanges(card, deckId, effects),
  ];
  const inspected = picked.length === 1 && chosen.length === 1 && chosen[0] && changesOf(chosen[0]).length ? chosen[0] : undefined;
  // What an enemy has just done to it matters most. Its tooltip still lists everything.
  const grip = inspected && ailmentOf(inspected.id);
  const hold = grip && AILMENTS[grip];
  /** What to say about the inspected card, a line for each thing done to it. Its full note is a long press away. */
  const notes = hold ? [hold.rule] : inspected ? changesOf(inspected).flatMap((c) => (c.note ?? c.rule).split('\n')).filter(Boolean).slice(0, 3) : [];
  /** More than one line on a phone, once the markup is taken out. */
  const longNote = notes.length > 1 || (notes[0] ?? '').replace(/\{\w:|\}/g, '').length > NOTE_LINE;
  const showInspectedWhisper = Boolean(inspected && openCardTipId !== inspected.id);

  const [firstChosen, secondChosen] = chosen;
  const outcome = reagent?.effect.kind === 'distil' && firstChosen && secondChosen
    ? `${cardName(firstChosen)} becomes ${cardName(secondChosen)}.`
    : reagent?.effect.kind === 'distil' && firstChosen
    ? `${cardName(firstChosen)} becomes a copy of the second.`
    : reagent && (replacedBy(reagent, chosen) || reagent.rule);

  useLayoutEffect(() => {
    // A hand can be played before the last card has settled.
    if (!casting) return;
    finishDeal();
    sweep.current = null;
    carry.drop(speedScale);
    // Only as a hand is played.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [casting]);
  useEffect(() => {
    if (casting) dismissAllTooltips();
  }, [casting]);

  // FLIP refs for buttery hand reflow & staggered draw-in
  const handNodeMap = useRef<Map<string, HTMLButtonElement>>(new Map());
  /** What holds a card's place in the hand, and moves when it does. */
  const seatNode = (id: string) => {
    const node = handNodeMap.current.get(id);
    return node?.closest<HTMLElement>('.card-flip-slot') ?? node;
  };
  const prevSeats = useRef<Map<string, { left: number; top: number }>>(new Map());
  const prevPoses = useRef<Map<string, string>>(new Map());
  const stageNodeMap = useRef<Map<string, HTMLButtonElement>>(new Map());
  const animatedCastRef = useRef<CastingState | null>(null);
  const lastAnimatedHandKeyRef = useRef<string>('');

  // Reflow the hand whenever its cards change: kept cards slide to their new places and drawn ones
  // come up from below. Seats are compared by layout position, which running animations don't move,
  // so a change that lands in the middle of a flourish still starts from the right place.
  useLayoutEffect(() => {
    const handKey = hand.map((c) => c.id).join(',');
    const seatOf = (id: string) => handNodeMap.current.get(id)?.closest<HTMLElement>('.card-flip-slot');
    const posed = prevPoses.current;
    prevPoses.current = new Map(hand.flatMap(({ id }) => {
      const seat = seatOf(id);
      return seat ? [[id, seat.style.transform]] : [];
    }));
    if (casting && handKey === lastAnimatedHandKeyRef.current) return;
    carry.follow();

    const before = prevSeats.current;
    const seats = new Map<string, { left: number; top: number }>();
    hand.forEach((card) => {
      const el = handNodeMap.current.get(card.id);
      const seat = el?.closest<HTMLElement>('.card-flip-slot') ?? el;
      if (seat) seats.set(card.id, { left: seat.offsetLeft, top: seat.offsetTop });
    });
    prevSeats.current = seats;
    const changed = handKey !== lastAnimatedHandKeyRef.current;
    lastAnimatedHandKeyRef.current = handKey;
    if (!changed || prefersReducedMotion()) return;

    // Two halves come out of the card that was sawn, rubble falls, and what the hound fetches comes back from where it was thrown.
    const born = new Map<string, { x: number; y: number; hop: number }>();
    hand.forEach((card) => {
      const to = seats.get(card.id);
      if (!to || before.has(card.id)) return;
      if (ailmentOf(card.id) === 'chewed') born.set(card.id, { x: -0.65 * window.innerWidth, y: 60, hop: -70 });
      const whole = [...before].find(([id]) => !seats.has(id) && id.slice(0, id.lastIndexOf('-')) === card.uid)?.[1];
      // Stone drops from the statue above, unless it is a card the Idol has turned.
      if (card.rubble && !whole) born.set(card.id, { x: 0, y: -0.55 * window.innerHeight, hop: 0 });
      if (whole && (card.rubble || hand.filter((c) => c.uid === card.uid).length > 1)) born.set(card.id, { x: whole.left - to.left, y: whole.top - to.top, hop: 0 });
    });
    born.forEach(({ x, y, hop }, id) => {
      released(seatOf(id)?.animate([
        { translate: `${x}px ${y}px`, easing: 'cubic-bezier(0.3, 0.2, 0.5, 1)' },
        { translate: `${x * 0.45}px ${y * 0.5 + hop}px`, easing: 'cubic-bezier(0.5, 0, 0.6, 1)' },
        { translate: '0px 0px' },
      ], { duration: Math.round((hop ? 620 : 380) * speedScale) }));
    });

    // Cards with an Anchor Pin arrive ahead of the rest.
    dealIn(hand.filter((c) => !before.has(c.id) && !born.has(c.id))
      .sort((a, b) => Number(b.pin === 'iron') - Number(a.pin === 'iron'))
      .flatMap(({ id }) => {
        const el = handNodeMap.current.get(id);
        return el ? [{ el, deck: deckId, element: deckElement }] : [];
      }), !hand.some((c) => before.has(c.id)), speedScale);

    // Ice can change the order of cards that stay. The page forgets the glide of any it has to move past another, so
    // that one would snap out of its stack. It gets the same glide back.
    hand.forEach(({ id }) => {
      const seat = seatOf(id);
      const from = posed.get(id);
      if (!seat || !from || from === seat.style.transform || carry.holds(id)) return;
      if (seat.getAnimations().some((a) => a instanceof CSSTransition && a.transitionProperty === 'transform')) return;
      const { transitionProperty, transitionDuration, transitionTimingFunction } = getComputedStyle(seat);
      const at = transitionProperty.split(', ').indexOf('transform');
      const duration = Number.parseFloat(transitionDuration.split(', ')[at] ?? '') * 1000;
      if (at < 0 || !duration) return;
      released(seat.animate([{ transform: from }, { transform: seat.style.transform }],
        { duration, easing: transitionTimingFunction.split(/, (?![^(]*\))/)[at] }));
    });

    // The same cards in another order have been sorted. They hop to their new places one after another, like a hand being riffled.
    const moved = hand.filter((c) => { const [a, b] = [before.get(c.id), seats.get(c.id)]; return a && b && (a.left !== b.left || a.top !== b.top); });
    const riffled = before.size === hand.length && moved.length > 2 && hand.every((c) => before.has(c.id) && !carry.holds(c.id));
    hand.forEach((card, place) => {
      const from = before.get(card.id);
      const to = seats.get(card.id);
      if (!from || !to || carry.holds(card.id) || (from.left === to.left && from.top === to.top)) return;
      const el = handNodeMap.current.get(card.id)!;
      released((el.closest<HTMLElement>('.card-flip-slot') ?? el).animate(
        riffled ? [
          { translate: `${from.left - to.left}px ${from.top - to.top}px`, easing: 'cubic-bezier(0.3, 0.2, 0.5, 1)' },
          { translate: `${(from.left - to.left) * 0.3}px ${(from.top - to.top) * 0.3 - 22}px`, offset: 0.55, easing: 'cubic-bezier(0.5, 0, 0.7, 0.6)' },
          { translate: '0px 3px', offset: 0.86, easing: 'ease-out' },
          { translate: '0px 0px' },
        ] : [{ translate: `${from.left - to.left}px ${from.top - to.top}px` }, { translate: '0px 0px' }],
        riffled ? { duration: Math.round(300 * speedScale), delay: Math.round(place * 12 * speedScale), fill: 'backwards' }
          : { duration: Math.round(360 * speedScale), easing: 'cubic-bezier(0.28, 0.12, 0.22, 1)' }
      ));
    });
    // Only as cards move, with the speed and deck of that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hand, casting]);

  // True coordinate-to-coordinate flight from Hand to Center Stage on Play
  useLayoutEffect(() => {
    if (prefersReducedMotion() || !casting || casting.phase !== 'enter' || animatedCastRef.current === casting) return;
    animatedCastRef.current = casting;

    casting.playedCards.forEach((card, idx) => {
      const el = stageNodeMap.current.get(card.id);
      const origin = casting.origins[card.id];
      if (!el || !origin) return;

      const dest = el.getBoundingClientRect();
      const dx = origin.left - dest.left;
      const dy = origin.top - dest.top;

      released(el.animate(
        [
          {
            transform: `translate(${dx}px, ${dy}px) rotate(${origin.rot}deg) scale(1.02)`,
          },
          {
            transform: 'translate(0px, 0px) rotate(0deg) scale(1)',
          },
        ],
        {
          duration: Math.round(380 * speedScale),
          delay: Math.round(idx * 45 * speedScale),
          easing: 'cubic-bezier(0.28, 0.12, 0.22, 1)',
          fill: 'backwards',
        }
      ));
    });
  }, [casting, speedScale]);

  // Keep the ends of a larger hand inside the same arc.
  const spread = Math.min(1, 7 / Math.max(1, hand.length - 1));
  const center = (hand.length - 1) / 2;
  // Each seat is one pitch apart horizontally. On a circle, x = radius * sin(angle).
  const sinStep = Math.sin(1.45 * Math.PI / 180) * spread;
  const angleAt = (offset: number) => Math.asin(offset * sinStep) * 180 / Math.PI;
  const handlePlayClick = () => {
    const origins: Record<string, CardOriginRect> = {};
    hand.forEach((card, idx) => {
      if (!selectedIds.includes(card.id)) return;
      const el = handNodeMap.current.get(card.id);
      if (!el) return;
      const r = el.getBoundingClientRect();
      origins[card.id] = {
        left: r.left,
        top: r.top,
        rot: angleAt(idx - center),
      };
    });
    onPlayHand(origins);
  };

  /** What feeds the Hearth Stalker flies into its chest, so each card is told the way from where it lies. */
  /** What is thrown away now goes to the opponent: into the furnace, or down the Bear's throat. */
  const swallows = threat === 'stoke' || (threat === 'maul' && enemy.traits.includes('ravenous') && hand.some((c) => (selectedIds.includes(c.id) || discardingIds.includes(c.id)) && isFaceCard(c)));
  const mouth = threat === 'maul' ? [0.6, 0.55] as const : [0.53, 0.65] as const;
  const handleDiscardClick = () => {
    const chest = swallows ? document.querySelector('.monster-card')?.getBoundingClientRect() : undefined;
    if (chest) selectedIds.forEach((id) => {
      const el = handNodeMap.current.get(id);
      const r = el?.getBoundingClientRect();
      if (!el || !r) return;
      el.style.setProperty('--fly-x', `${chest.left + chest.width * mouth[0] - r.left - r.width / 2}px`);
      el.style.setProperty('--fly-y', `${chest.top + chest.height * mouth[1] - r.top - r.height / 2}px`);
    });
    onDiscard();
  };

  // Under the lens a card wears all four elements, as soon as it is chosen, so the player sees which one it is.
  const lensedId = casting ? casting.lensedId
    : !reagent && preview?.scoringCurios.includes('prismatic-lens') ? hand.find((c) => selectedIds.includes(c.id))?.id : undefined;
  // Under The Usurper a 2 wears the numeral it has taken, from the moment there is a higher card beside it.
  const crownedAs = casting ? casting.crownedAs : reagent ? undefined : preview?.crownedAs;
  const inPlay = casting ? casting.playedCards.map((c) => c.id).join() : selectedIds.join();
  const worn = useMemo(() => {
    const ids = inPlay.split(',');
    return new Map(hand.flatMap((c): [string, ArcanaCard][] => {
      const lensed = c.id === lensedId;
      const crowned = crownedAs !== undefined && c.rank === 2 && c.treatment !== 'fossil' && ids.includes(c.id);
      return lensed || crowned ? [[c.id, { ...c, ...(lensed && { lensed }), ...(crowned && { crowned, rank: crownedAs }) }]] : [];
    }));
  }, [hand, lensedId, crownedAs, inPlay]);
  /** The cards being thrown away, in the order they go. */
  const leaving = hand.filter((c) => discardingIds.includes(c.id)).map((c) => c.id);
  /** A card chosen for a reagent already looks as it will, until the choice is taken back or the reagent is used. */
  const shownAs = (card: ArcanaCard) => reagent && !isAnimating && selectedIds.includes(card.id)
    ? previewOn(reagent, card, chosen[0]?.id === card.id ? chosen[1] : undefined) : worn.get(card.id) ?? card;

  /** The cards that strike the weakness and the ones resisted, while they are chosen and again as the element counts. */
  const affinityOf = (card: ArcanaCard) => {
    const scoring = casting ? casting.phase === 'elemental' && casting.scoringIds : !reagent && selectedIds.includes(card.id) && preview?.scoringIds;
    if (!scoring || !scoring.includes(card.id) || card.treatment === 'fossil') return undefined;
    if (isEveryElement(shownAs(card))) return 'strikes' as const;
    if (card.pale) return undefined;
    if (card.element === enemy.weakness) return 'strikes' as const;
    if (card.element !== enemy.resistance) return undefined;
    // Ward Breaker turns what is resisted into a strike, so the score has the last word.
    return scoreDisplay?.affinities.includes(enemy.resistance) ? 'resisted' as const : 'strikes' as const;
  };

  // Start on the total and keep the same animation through flight, impact and enemy replies.
  const folding = casting && !casting.honored && (casting.folding || casting.phase === 'strike' || casting.phase === 'sweep');
  const foldStyle = (index: number) => {
    const offset = index - ((casting?.playedCards.length ?? 1) - 1) / 2;
    return { '--seat': offset, '--distance': Math.abs(offset), '--order': index } as React.CSSProperties;
  };
  const back = (
    <div className={`flip-face flip-back deck-back is-${deckId}`} data-element={deckElement} aria-hidden="true">
      <span className="flip-sheen" />
    </div>
  );

  // Play and Discard keep their places for the whole fight, even as the reagents between them are used.
  const [jars, setJars] = useState({ foe: enemy.id, most: satchel.length });
  if (jars.foe !== enemy.id || jars.most < satchel.length) setJars({ foe: enemy.id, most: satchel.length });
  const satchelView = <Satchel reagents={satchel} active={applying} disabled={isAnimating} onPick={onPickReagent} />;

  // One line says the hand from the moment it is chosen until it has been counted.
  const line = !casting && !reagent && preview && !(showInspectedWhisper && inspected) && !scoreDisplay?.named
    ? { handName: preview.patternName, handLevel: preview.patternLevel, power: preview.basePower, mult: preview.baseMult, elementalMult: 1, affinities: [] } : null;
  const lastLine = useRef<typeof line>(null);
  if (line) lastLine.current = line;
  if (casting || reagent || showInspectedWhisper) lastLine.current = null;
  const heldLine = line ?? lastLine.current;

  return (
    <div ref={arena} className={`felt-arena ${casting ? 'is-casting' : ''}`} onPointerDown={casting ? onHurry : undefined} onContextMenu={event => {
      // A right click puts everything back, wherever it lands. On touch the same event is a long press.
      event.preventDefault();
      if (isAnimating || !mouse.current) return;
      if (reagent) onCancelReagent();
      else onClear();
    }} onPointerDownCapture={event => { mouse.current = event.pointerType === 'mouse' }} onClick={event => {
      if (isAnimating || !(event.target instanceof Element) ||
          event.target.closest('button, .dock-action, .curiosa-tooltip, .card-fan, .curio-shelf')) return;
      // A tilted card's corner is easy to miss. A press that close was meant for it, and never for the felt.
      const { clientX: x, clientY: y } = event;
      if ([...handNodeMap.current.values()].some((card) => {
        const r = card.getBoundingClientRect();
        return x > r.left - NEAR_MISS && x < r.right + NEAR_MISS && y > r.top - NEAR_MISS && y < r.bottom + NEAR_MISS;
      })) return;
      onClear();
    }}>
      {/* Center Focal Point: Enemy Arena (+ Mobile Casting Stage) */}
      <div className="battle-center">
        <CurioShelf relics={relics} boundIds={boundCurios} flare={relicFlare} hushedId={hushedId} hushTargetId={hushTargetId} heatedId={heatedId} hooked={hooked} lentId={lentId} padlocks={padlocks} ready={preview?.scoringCurios} locked={isAnimating} standing={curioStanding} onMove={onMoveCurio} onRead={(id, open) => setRead((was) => (open ? id : was === id ? null : was))} />
        {enemyBanner}

        {!isDesktop && <div className="spell-stage">
          {casting ? (
            <div className={`stage-cards-wrap phase-${casting.phase}`}>
              <div className="stage-cards">
                {casting.playedCards.map((card, idx) => {
                  const isScoring = casting.scoringIds.includes(card.id);
                  const isPopping = casting.active?.id === card.id;
                  const folds = folding && !casting.stuck.includes(card.id);
                  return (
                    <div key={card.id} className={`stage-seat ${folds ? 'is-folding' : ''}`} style={foldStyle(idx)}>
                      <div className="flip-card-inner">
                        <PlayingCard
                          card={asGlass(shownAs(card), casting)}
                          cardRef={(el) => {
                            if (el) stageNodeMap.current.set(card.id, el);
                            else stageNodeMap.current.delete(card.id);
                          }}
                          isScoring={isScoring}
                          affinity={affinityOf(card)}
                          isPopping={isPopping}
                          isDimmed={!isScoring && casting.phase !== 'enter'}
                          isRooted={rootedIds.includes(card.id)}
                          ailment={ailmentOf(card.id)}
                          isStuck={casting.stuck.includes(card.id)}
                          popTilt={idx % 2 === 0 ? -5 : 5}
                          step={isPopping ? casting.active : null}
                          crystal={casting.broken[card.id]}
                          disabled
                        />
                        {back}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>}
      </div>

      {/* Bottom Unified Hand + Bookend Scoring Stage + Centered Action Dock */}
      <div ref={handSection} className="hand-section">
        <Settle host={handSection} active={!casting} things={`.satchel, .satchel-slot, ${isDesktop ? '' : '.whisper-name, .whisper-start, '}.whisper-note, .fan-stage, .dock-buttons`} />
        {!isDesktop && casting && casting.held.length > 0 && (
          <div className={`held-cards phase-${casting.phase}`}>
            {casting.held.map((card) => (
              <PlayingCard key={card.id} card={card} disabled
                isPopping={casting.active?.id === card.id}
                step={casting.active?.id === card.id ? casting.active : null} />
            ))}
          </div>
        )}
        {!isDesktop && casting && scoreDisplay && (
          <div className="count-seat">
            <ScoreEquation casting={casting} score={scoreDisplay} speedScale={speedScale} pace={pace} />
          </div>
        )}
        <div className="whisper-stage-slot">
          {isDesktop && (casting && scoreDisplay || heldLine) ? (
            <ScoreEquation casting={casting} score={casting && scoreDisplay ? scoreDisplay : heldLine!} gone={!casting && !line} speedScale={speedScale} pace={pace} />
          ) : (
            <div
              ref={whisperRef}
              className={`hand-name-whisper ${
                !casting && (reagent || preview) ? 'is-visible' : ''
              }`}
              role={reagent ? 'status' : undefined}
            >
              {reagent ? (
                <>
                  {reagent.name}
                  <span className="whisper-note"><RichEffectText text={outcome!} /></span>
                </>
              ) : preview && !casting ? (
                <>
                  <span key={showInspectedWhisper && inspected ? inspected.id : preview.patternName} className="whisper-name">
                    {showInspectedWhisper && inspected ? cardName(inspected) : <RichEffectText text={preview.patternName} />}
                  </span>
                  {!(showInspectedWhisper && inspected) && preview.patternLevel > 1 && <span className="eq-level">Level {preview.patternLevel}</span>}
                  {/* Where the hand starts. What the cards and Curios add is for the player to judge. */}
                  <span className="whisper-start">
                    <span className="is-power"><RollingNumber value={preview.basePower} duration={160} />{scoreDisplay?.named && !showInspectedWhisper && <small> Power</small>}</span>
                    <span className="eq-sign" aria-hidden="true">×</span>
                    <span className="is-mult"><RollingNumber value={preview.baseMult} duration={160} />{scoreDisplay?.named && !showInspectedWhisper && <small> Mult</small>}</span>
                  </span>
                  {showInspectedWhisper && inspected && (
                    <span className={`whisper-note ${longNote ? 'is-long' : ''}`}>
                      {notes.map((rule) => <span key={rule}><RichEffectText text={rule} /></span>)}
                    </span>
                  )}
                </>
              ) : '\u00A0'}
            </div>
          )}
        </div>

        <div
          className={`fan-stage ${casting ? 'is-tucked' : ''}`}
        >
            <div className={`card-fan ${reagent ? 'is-applying' : ''} ${casting ? 'is-casting' : ''} ${threat === 'gale' ? 'is-windswept' : swallows ? 'is-furnace' : ''} ${overdue ? 'is-overdue' : ''} ${answered ? 'is-answered' : ''}`} role="group" aria-label="Your Hand"
              style={hand.length > 8 ? { '--dealt': hand.length, '--columns': Math.ceil(hand.length / 2) } as React.CSSProperties : undefined}
              data-expanded={hand.length > 8 || undefined}
              onKeyDown={(event) => {
                if (!event.shiftKey || isAnimating || !onMoveCard) return;
                const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
                if (!step) return;
                const cardId = (event.target as Element).closest<HTMLElement>('[data-card]')?.dataset.card;
                if (!cardId) return;
                event.preventDefault();
                const idx = hand.findIndex((c) => c.id === cardId);
                const to = idx + step;
                if (idx < 0 || !hand[to] || !staysAt(cardId, hand[to].id)) return;
                sfx.slip();
                haptic.tap();
                onMoveCard(cardId, to);
                requestAnimationFrame(() => handNodeMap.current.get(cardId)?.focus());
              }}
              onPointerDown={event => {
                if (!event.isPrimary || event.button !== 0) return;
                const start = (event.target as Element).closest<HTMLElement>('[data-card]')?.dataset.card;
                if (!start || !canChoose(start)) return;
                sweep.current = {
                  pointer: event.pointerId, start, x: event.clientX, y: event.clientY,
                  selecting: !selectedIds.includes(start), visited: new Set(),
                  selected: new Set(selectedIds),
                };
                // A chosen card is picked up to be moved, if it can be.
                if (!isAnimating && selectedIds.includes(start) && onMoveCard && !reagent && ailmentOf(start) !== 'frozen') carry.press(start, seatNode(start), event);
              }}
              onPointerMove={event => {
                const drag = sweep.current;
                if (!drag || (isAnimating && !clearing) || drag.pointer !== event.pointerId) return;
                if (!event.buttons) {
                  sweep.current = null;
                  carry.drop(speedScale);
                  return;
                }
                // Dragging an already-selected card reorders it in hand so players can sequence Crystal/Metronome effects.
                // Measure against un-animated layout seats so the 360ms FLIP slide never bounces the swap back.
                if (!drag.selecting && onMoveCard && !reagent) {
                  const middle = carry.move(event);
                  if (!middle) return;
                  if (middle.lifted) {
                    dismissAllTooltips();
                    event.currentTarget.setPointerCapture(event.pointerId);
                    sfx.cardSelect(true);
                    haptic.tap();
                  }
                  let nearestIdx = -1;
                  let best = Infinity;
                  let cachedHost: HTMLElement | null = null;
                  let host = { left: 0, top: 0 };
                  for (let i = 0; i < hand.length; i++) {
                    const seat = seatNode(hand[i]!.id);
                    if (!seat) continue;
                    const parent = (seat.offsetParent as HTMLElement | null) ?? event.currentTarget;
                    if (parent !== cachedHost) {
                      cachedHost = parent;
                      host = parent.getBoundingClientRect();
                    }
                    const distance = Math.hypot(
                      host.left + seat.offsetLeft + seat.offsetWidth / 2 - middle.x,
                      host.top + seat.offsetTop + seat.offsetHeight / 2 - middle.y
                    );
                    if (distance < best) {
                      best = distance;
                      nearestIdx = i;
                    }
                  }
                  const overId = nearestIdx >= 0 ? hand[nearestIdx]?.id : undefined;
                  if (overId && overId !== drag.start && staysAt(drag.start, overId)) {
                    drag.visited.add(overId);
                    sfx.slip();
                    haptic.tap();
                    onMoveCard(drag.start, nearestIdx);
                  }
                  drag.x = event.clientX;
                  drag.y = event.clientY;
                  return;
                }
                const applySweepToggle = (id: string) => {
                  if (drag.selected.has(id)) drag.selected.delete(id);
                  else {
                    if (!canPick(id, [...drag.selected])) {
                      refuseCard(id);
                      return;
                    }
                    drag.selected.add(id);
                  }
                  toggleCard(id);
                };
                // Sample between pointer events so a fast sweep still visits each crossed card.
                const dx = event.clientX - drag.x;
                const dy = event.clientY - drag.y;
                const steps = Math.ceil(Math.hypot(dx, dy) / 16);
                for (let step = 1; step <= steps; step++) {
                  const target = document.elementFromPoint(
                    drag.x + dx * step / steps, drag.y + dy * step / steps
                  )?.closest<HTMLElement>('[data-card]');
                  const id = target?.dataset.card;
                  if (!target || !id || !event.currentTarget.contains(target) ||
                      drag.visited.has(id) || id === drag.start || !canChoose(id)) continue;
                  if (!drag.visited.size) {
                    dismissAllTooltips();
                    event.currentTarget.setPointerCapture(event.pointerId);
                    applySweepToggle(drag.start);
                    drag.visited.add(drag.start);
                  }
                  drag.visited.add(id);
                  if (drag.selecting !== drag.selected.has(id)) applySweepToggle(id);
                }
                drag.x = event.clientX;
                drag.y = event.clientY;
              }}
              onPointerUp={(event) => {
                if (!sweep.current || sweep.current.pointer !== event.pointerId) return;
                const carried = carry.drop(speedScale);
                if (carried) {
                  sfx.cardLaid();
                  haptic.tap();
                }
                if (carried || sweep.current.visited.size > 0) {
                  suppressNextClick.current = true;
                  window.clearTimeout(suppressClickTimer.current);
                  suppressClickTimer.current = window.setTimeout(() => { suppressNextClick.current = false; }, 0);
                }
                sweep.current = null;
              }}
              onPointerCancel={(event) => {
                if (sweep.current?.pointer !== event.pointerId) return;
                sweep.current = null;
                carry.drop(speedScale);
              }}
            >
              {hand.map((card, idx) => {
                const offset = idx - center;
                const fanAngle = angleAt(offset);
                const isSelected = selectedIds.includes(card.id);
                const isDiscarding = discardingIds.includes(card.id);
                const playedIdx = castingPlayedIdx?.get(card.id) ?? -1;
                const isPlayed = playedIdx !== -1;
                const isHiddenSlot = !isDesktop && isPlayed;

                const changes = changesOf(card);
                const cardTooltip =
                  changes.length > 0
                    ? <TooltipText title={cardName(card)} rule={changes.map((c) => c.rule).join(' ')} />
                    : undefined;

                // The same card in either layout. Only its place in the hand differs.
                const cardProps = {
                  card: shownAs(card),
                  cardRef: (el: HTMLButtonElement | null) => {
                    if (el) handNodeMap.current.set(card.id, el);
                    else handNodeMap.current.delete(card.id);
                  },
                  isSelected,
                  contribution: isSelected && !reagent && !casting && preview
                    ? preview.scoringIds.includes(card.id) ? 'scores' as const : 'extra' as const
                    : undefined,
                  affinity: affinityOf(card),
                  isDiscarding,
                  leaves: isDiscarding ? leaving.indexOf(card.id) : undefined,
                  isRefused: refusedId === card.id,
                  isMarked: Boolean(markedIds?.includes(card.id)) && !casting && !midDeed,
                  isAnswer: Boolean(answerIds?.includes(card.id)),
                  isWanted: Boolean(wanted?.includes(card.id)),
                  threat,
                  isRooted: rootedIds.includes(card.id),
                  incoming: casting || reagent || landing ? undefined : incoming?.get(card.id) ?? (preview?.overgrown === card.id ? OVERGROWN : undefined),
                  ailment: midDeed ? undefined : ailmentOf(card.id),
                  isTugged: !casting && !reagent && tugged.includes(card.id),
                  isIneligible: isCardIneligible(card),
                  fx: cardFx?.[card.id] ?? (casting ? undefined : landing?.[card.id]),
                  disabled: !canChoose(card.id),
                  tooltip: cardTooltip,
                  onTooltipOpenChange: (isOpen: boolean) =>
                    setOpenCardTipId((prev) => (isOpen ? card.id : prev === card.id ? null : prev)),
                  onLongPressStart: () => {
                    sweep.current = null;
                  },
                  onClick: () => {
                    if (suppressNextClick.current) return;
                    onToggleCard(card.id);
                  },
                };

                if (!isDesktop) {
                  return (
                    <PlayingCard
                      key={card.id}
                      {...cardProps}
                      isHiddenSlot={isHiddenSlot && !(casting?.phase === 'sweep' && casting.stuck.includes(card.id))}
                      fanAngle={fanAngle}
                      fanLift={(offset * spread) ** 2 * 1.1}
                      tooltipDisabled={isAnimating || isHiddenSlot}
                    />
                  );
                }

                // Desktop Bookend Stacks: played cards center & score in the same row while
                // unplayed cards 3D-flip face-down onto their deck backs into symmetrical left/right stacks.
                const isHeldTalisman = Boolean(castingHeldIds?.has(card.id));
                const isScoring = Boolean(casting && isPlayed && castingScoringIds?.has(card.id));
                const isPopping = Boolean(casting?.active?.id === card.id);
                const isDimmed = Boolean(casting && isPlayed && !isScoring && casting.phase !== 'enter');

                // The drop from the crown is x * tan(angle / 2), in units of the live card pitch.
                const drop = offset * Math.tan(fanAngle * Math.PI / 360);
                let posTransform = `translate3d(0px, calc(var(--hand-pitch) * ${drop}), 0px) rotate(${fanAngle}deg)`;
                let slotZ = isSelected ? 18 : idx + 1;
                let flipState: 'face-up' | 'to-back' | 'to-front' = 'face-up';
                let flipDelayMs = 0;

                if (casting) {
                  if (isPlayed) {
                    const pCenter = (casting.playedCards.length - 1) / 2;
                    // Seats are one --hand-pitch apart; played cards spread a little wider than that.
                    const dx = `calc(var(--hand-pitch) * ${(playedIdx - pCenter) * 1.16 - offset})`;
                    posTransform = `translate3d(${dx}, -8px, 0px) rotate(0deg) scale(1.04)`;
                    slotZ = 30 + playedIdx;
                  } else if (castingUnplayed && castingUnplayedIdx && castingHeldIds) {
                    const uIdx = castingUnplayedIdx.get(card.id) ?? -1;
                    const leftCount = Math.ceil(castingUnplayed.length / 2);
                    const isLeft = uIdx < leftCount;
                    const sideIdx = isLeft ? uIdx : uIdx - leftCount;
                    const side = isLeft ? -1 : 1;
                    const dx = `calc(var(--stack-side) * ${side} + ${-side * sideIdx * 4}px - var(--hand-pitch) * ${offset})`;
                    // Held Talismans step up the stack, so each shows its corner and what it adds as it acts.
                    const pile = isLeft ? castingUnplayed.slice(0, leftCount) : castingUnplayed.slice(leftCount);
                    const inFront = isHeldTalisman ? pile.slice(sideIdx + 1).filter((c) => castingHeldIds.has(c.id)).length : 0;
                    const dy = `calc(${Math.round(8 - sideIdx * 1.5)}px - var(--hand-pitch) * ${inFront * 0.27})`;
                    const rot = isLeft ? -4 + sideIdx * 1.2 : 4 - sideIdx * 1.2;
                    posTransform = `translate3d(${dx}, ${dy}, 0px) rotate(${rot}deg) scale(0.88)`;
                    slotZ = isHeldTalisman ? 22 + sideIdx : 5 + sideIdx;
                    // Stone has no back to turn.
                    if (!isHeldTalisman && !card.rubble) {
                      flipState = 'to-back';
                      flipDelayMs = Math.round(uIdx * 28 * speedScale);
                    }
                  }
                } else if (revealingIds.has(card.id)) {
                  flipState = 'to-front';
                  flipDelayMs = Math.round(Math.abs(offset) * 34 * speedScale);
                }

                const folds = folding && isPlayed && !casting.stuck.includes(card.id);
                return (
                  <div
                    key={card.id}
                    className={`card-flip-slot ${isPlayed ? 'is-played' : 'is-unplayed'} ${folds ? 'is-folding' : ''}`}
                    style={{ transform: posTransform, zIndex: slotZ, ...(isPlayed && foldStyle(playedIdx)) }}
                  >
                    <div
                      className={`flip-shadow is-${flipState}`}
                      style={{ animationDelay: `${flipDelayMs}ms` }}
                      aria-hidden="true"
                    />
                    <div
                      className={`flip-card-inner is-${flipState}`}
                      style={flipDelayMs ? { animationDelay: `${flipDelayMs}ms` } : undefined}
                    >
                      <div className="flip-face flip-front">
                        <PlayingCard
                          {...cardProps}
                          card={asGlass(shownAs(card), casting)}
                          isScoring={isScoring}
                          isPopping={isPopping}
                          isDimmed={isDimmed}
                          popTilt={playedIdx % 2 === 0 ? -5 : 5}
                          step={isPopping ? casting?.active ?? null : null}
                          crystal={casting?.broken[card.id]}
                          fanAngle={0}
                          fanLift={0}
                          tooltipDisabled={isAnimating}
                        />
                        <span className="flip-sheen" aria-hidden="true" />
                        {threat === 'stain' && landing && <span className="rose-light" style={{ '--i': idx } as React.CSSProperties} aria-hidden="true"><span /></span>}
                      </div>
                      {back}
                    </div>
                  </div>
                );
              })}
            </div>
        </div>

        <div className="action-dock" data-jars={jars.most || undefined} style={{ '--jars': jars.most } as React.CSSProperties}>
          {reagent ? (
            <div className="dock-buttons">
              <div className="dock-action" onClick={answers('play')}>
                <button
                  type="button"
                  className="arcade-btn is-play"
                  disabled={isAnimating || !reagentReady}
                  onClick={onApplyReagent}
                >
                  <span className="dock-word">{reagent.verb}</span>
                </button>
              </div>
              <div className="dock-action">
                <button type="button" className="arcade-btn shop-action-btn" onClick={onCancelReagent}><span className="dock-word">Cancel</span></button>
              </div>
            </div>
          ) : (
            <div className="dock-buttons">
              <div className="dock-action" onClick={answers('play')}>
                <button
                  type="button"
                  className="arcade-btn is-play"
                  aria-label={turnsLeft === 1 ? 'Play, final play' : `Play, ${turnsLeft} plays left`}
                  data-spent={turnsLeft === 0 || undefined}
                  disabled={isAnimating || selectedIds.length === 0 || turnsLeft <= 0 || outOfReach || chosen.some((c) => c.rubble)}
                  onClick={handlePlayClick}
                >
                  {threat === 'freeze' && !casting && turnsLeft > 0 && <Rime />}
                  <span className="dock-word">Play<DockCount left={turnsLeft} burns /></span>
                </button>
              </div>

              <div className="dock-action" onClick={answers('discard')}>
                <button
                  type="button"
                  className="arcade-btn is-discard"
                  aria-label={`Discard, ${discardsLeft} left${discardWakes ? ', sets off the opponent' : ''}`}
                  data-spent={discardsLeft === 0 || undefined}
                  disabled={
                    isAnimating || picked.length === 0 || discardsLeft <= 0
                  }
                  onClick={handleDiscardClick}
                >
                  {(discardWakes || threat === 'sap') && !casting && discardsLeft > 0 && <Reach />}
                  <span className="dock-word">Discard<DockCount left={discardsLeft} /></span>
                </button>
              </div>
            </div>
          )}
          {!casting && satchelView}
        </div>
      </div>
    </div>
  );
}
