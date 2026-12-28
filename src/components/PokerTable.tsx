import { sfx } from '../audio';
import { topDialog } from '../dialogs';
import { FLIGHT_MS, swell, takeKept } from '../flight';
import { haptic } from '../haptics';
import { prefersReducedMotion } from '../motion';
import { useNudge } from '../useNudge';
import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown10, Shapes } from 'lucide-react';
import { canApply, REAGENTS, type ReagentId } from '../game/reagents';
import { isCardSuppressed } from '../game/traits';
import { cardChanges, PINS, treatmentEffects, treatmentLabel } from '../game/treatments';
import { ArcanaCard, CardStep, DeckId, ElementType, Enemy, Relic, ScoreBreakdown } from '../game/types';
import { cardName, type CardFx, PlayingCard } from './PlayingCard';
import { GlideRow } from './DialogParts';
import { RollingNumber } from './RollingNumber';
import { ScoreEquation } from './ScoreEquation';
import { Settle } from './Settle';
import { Satchel } from './Satchel';
import { CurioShelf, type RelicFlare } from './CurioShelf';
import { RichEffectText } from './RichEffectText';
import { Tooltip, dismissAllTooltips } from './Tooltip';
import { TooltipText } from './TooltipText';

export interface LiveScoreDisplay {
  handName: string;
  handLevel: number;
  power: number;
  mult: number;
  elementalMult: number;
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
  /** Talismans kept in hand. They stay in view, since they act from there. */
  held: ArcanaCard[];
  /** What the card acting now adds. */
  active: CardStep | null;
  /** Crystals that have scored, and how that left them. */
  broken: Record<string, CardStep['crystal']>;
  phase: 'enter' | 'scoring' | 'elemental' | 'total' | 'strike' | 'sweep';
  burstDamage: number | null;
}

interface PokerTableProps {
  hand: ArcanaCard[];
  relics: Relic[];
  boundCurios?: string[];
  selectedIds: string[];
  discardingIds: string[];
  turnsLeft: number;
  discardsLeft: number;
  enemy: Enemy;
  enemyBanner: ReactNode;
  /** The card the opponent will take, and the Curio it has silenced or is about to silence. */
  markedId?: string;
  hushedId?: string;
  hushTargetId?: string;
  relicFlare: RelicFlare | null;
  /** Where a Curio that keeps count stands now. */
  curioStanding: (relic: Relic) => string | null;
  scoreDisplay: LiveScoreDisplay | null;
  preview: ScoreBreakdown | null;
  casting: CastingState | null;
  sortMode: 'rank' | 'element';
  speedScale: number;
  onClear: () => void;
  onToggleCard: (id: string) => void;
  onMoveCard?: (id: string, to: number) => void;
  onMoveCurio: (id: string, to: number) => void;
  onPlayHand: (origins: Record<string, CardOriginRect>) => void;
  onDiscard: () => void;
  onSetSortMode: (mode: 'rank' | 'element') => void;
  deckId: DeckId;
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
  /** A line for a first run, while nothing is selected. */
  /** What stirs to show it can be moved. */
  nudge: 'hand' | 'curios' | 'cards' | null;
  /** The opponent's traits, said in full until the player first acts against it. */
  arrivalNotes?: { name: string; rule: string }[];
  /** Out of sight, to prepare the effects. It leaves the keyboard alone. */
  rehearsing?: boolean;
}

function ActionCount({ remaining, isFinal = false }: { remaining: number; isFinal?: boolean }) {
  const badge = useRef<HTMLSpanElement>(null);
  const last = useRef(remaining);
  useEffect(() => {
    if (remaining !== last.current) swell(badge.current, 1.3);
    last.current = remaining;
  }, [remaining]);
  return (
    <span ref={badge} className={`action-count-badge${isFinal ? ' is-final' : ''}`} aria-hidden="true">
      {remaining}
    </span>
  );
}

/** How far outside a card a press can land and still have been meant for it. */
const NEAR_MISS = 14;

export function PokerTable({
  hand,
  relics,
  boundCurios = [],
  selectedIds,
  discardingIds,
  turnsLeft,
  discardsLeft,
  enemy,
  enemyBanner,
  markedId,
  hushedId,
  hushTargetId,
  relicFlare,
  curioStanding,
  scoreDisplay,
  preview,
  casting,
  sortMode,
  speedScale,
  onClear,
  onToggleCard: toggleCard,
  onMoveCard,
  onMoveCurio,
  onPlayHand,
  onDiscard,
  onSetSortMode,
  deckId,
  satchel,
  applying,
  cardFx,
  onPickReagent,
  onCancelReagent,
  onApplyReagent,
  onOpenPause,
  onHurry,
  nudge,
  arrivalNotes = [],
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

  if (casting && isDesktop && !prefersReducedMotion()) {
    faceDownIdsRef.current = hand
      .filter((c) => !casting.playedCards.some((pc) => pc.id === c.id) && !casting.held.some((h) => h.id === c.id))
      .map((c) => c.id);
  }

  if (prevCasting !== casting) {
    setPrevCasting(casting);
    if (prevCasting && !casting && isDesktop && !prefersReducedMotion()) {
      setRevealingIds(new Set(faceDownIdsRef.current));
      faceDownIdsRef.current = [];
    } else if (casting && revealingIds.size > 0) {
      setRevealingIds(new Set());
    }
  }

  useEffect(() => {
    if (revealingIds.size === 0) return;
    const t = window.setTimeout(() => setRevealingIds(new Set()), Math.round(580 * speedScale));
    return () => window.clearTimeout(t);
  }, [revealingIds, speedScale]);

  const reagent = applying === null ? null : (REAGENTS[satchel[applying]] ?? null);
  const nextSort = sortMode === 'rank' ? 'element' : 'rank';
  const sortAction = nextSort === 'element' ? 'Sort by element' : 'Sort by rank';
  const [sortNotice, setSortNotice] = useState(false);
  const toggleSort = () => {
    onSetSortMode(nextSort);
    setSortNotice(true);
  };
  useEffect(() => {
    if (!sortNotice) return;
    const timer = window.setTimeout(() => setSortNotice(false), 1000);
    return () => clearTimeout(timer);
  }, [sortMode, sortNotice]);
  const [refusedId, setRefusedId] = useState<string | null>(null);
  const refuseTimer = useRef(0);
  const chosen = selectedIds.flatMap((id) => hand.filter((c) => c.id === id));
  /** Enough cards are chosen, and an Alembic has two different ones. */
  const reagentReady = Boolean(
    reagent &&
    chosen.length >= (reagent.needs ?? 1) &&
    !(reagent.effect.kind === 'distil' && chosen.length === 2 && chosen[0].uid === chosen[1].uid)
  );
  /** The reagent in hand can't change this card, or an Alembic would copy it onto its own twin. */
  const isCardIneligible = (card: ArcanaCard, picked = selectedIds) => {
    if (!reagent) return false;
    if (!canApply(reagent, card, deckId)) return true;
    return reagent.effect.kind === 'distil' && picked.length === 1 && picked[0] !== card.id &&
      hand.find((c) => c.id === picked[0])?.uid === card.uid;
  };
  const limit = reagent?.targets ?? 5;
  /** One more card can join those already picked. */
  const canPick = (id: string, picked = selectedIds) => {
    const card = hand.find((c) => c.id === id);
    return picked.length < limit && !(card && isCardIneligible(card, picked));
  };
  const refuseCard = (id: string) => {
    sfx.refuse();
    haptic.refuse();
    setRefusedId(null);
    window.clearTimeout(refuseTimer.current);
    requestAnimationFrame(() => setRefusedId(id));
    refuseTimer.current = window.setTimeout(() => setRefusedId(null), 420);
  };
  // A hand holds five cards at most, and a reagent its own number. Shake one too many, or a
  // card the reagent can't change, instead of ignoring it.
  const onToggleCard = (id: string) => {
    if (!selectedIds.includes(id) && !canPick(id)) {
      refuseCard(id);
      return;
    }
    toggleCard(id);
  };
  // The hand's name answers when a card changes what the selection makes.
  const whisperRef = useRef<HTMLDivElement>(null);
  const lastPattern = useRef<string | null>(null);
  const pattern = casting || reagent ? null : preview?.patternName ?? null;
  useEffect(() => {
    if (pattern && lastPattern.current && pattern !== lastPattern.current) swell(whisperRef.current, 1.08);
    lastPattern.current = pattern;
  }, [pattern]);

  const isAnimating = casting !== null || discardingIds.length > 0 || cardFx !== null;
  const arena = useRef<HTMLDivElement>(null);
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
  const mouse = useRef(false);

  useEffect(() => () => window.clearTimeout(refuseTimer.current), []);

  const shortcutRef = useRef<(event: KeyboardEvent) => void>(() => {});
  shortcutRef.current = (event: KeyboardEvent) => {
    // A click leaves focus on what it pressed. Enter only presses that again for someone moving by keyboard.
    const pressesFocused = (selector: string) =>
      document.documentElement.dataset.keyboard !== undefined && Boolean((event.target as HTMLElement | null)?.closest(selector));
    if (casting && !event.repeat && (event.key === 'Enter' || event.key === ' ') && !topDialog()) {
      if (pressesFocused('button:not(:disabled), a[href]')) return;
      event.preventDefault();
      onHurry();
      return;
    }
    if (event.defaultPrevented || isAnimating || event.repeat || event.ctrlKey || event.altKey || event.metaKey ||
        topDialog()) return;
    const target = event.target as HTMLElement | null;
    if (target && target.matches('input, textarea, select')) return;
    if (event.key === 'Escape') {
      if (reagent) onCancelReagent();
      else if (selectedIds.length > 0) onClear();
      else if (onOpenPause) {
        event.preventDefault();
        onOpenPause();
      }
      return;
    }
    if (/^[1-9]$/.test(event.key)) {
      const card = hand[Number(event.key) - 1];
      if (card) {
        if (target?.closest('button') && !target.closest('.card-fan')) target.blur();
        onToggleCard(card.id);
      }
      return;
    }
    if (event.key === 's' || event.key === 'S') {
      toggleSort();
      return;
    }
    if (event.key === 'd' || event.key === 'D') {
      if (!reagent && selectedIds.length > 0 && discardsLeft > 0) onDiscard();
      return;
    }
    if (event.key === 'Enter' && !pressesFocused('button, a')) {
      if (selectedIds.length === 0) return;
      event.preventDefault();
      if (reagent) {
        if (reagentReady) onApplyReagent();
      } else if (turnsLeft > 0) {
        handlePlayClick();
      }
    }
  };
  useEffect(() => {
    if (rehearsing) return;
    const listener = (event: KeyboardEvent) => shortcutRef.current(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [rehearsing]);
  // Keep last hand name during fade-out so text never blinks blank before fading
  const lastHandNameRef = useRef<string>('');
  const handSection = useRef<HTMLDivElement>(null);
  if (preview && !casting) {
    lastHandNameRef.current = preview.patternName;
  }

  // Picking up a single changed card is how you read what was done to it.
  const effects = treatmentEffects(relics, hushedId);
  const [openCardTipId, setOpenCardTipId] = useState<string | null>(null);
  const inspected = chosen.length === 1 && cardChanges(chosen[0], deckId, effects).length ? chosen[0] : undefined;
  const showInspectedWhisper = Boolean(inspected && openCardTipId !== inspected.id);

  // A card holds one treatment and one pin. Say what a new one would cost before it is applied.
  const lost = (card: ArcanaCard) =>
    reagent?.effect.kind === 'treat' ? treatmentLabel(card)
    : reagent?.effect.kind === 'pin' && card.pin ? PINS[card.pin].name
    : null;
  const replaced = [...new Set(chosen.flatMap((c) => lost(c) ?? []))];
  const outcome = reagent?.effect.kind === 'distil' && chosen.length === 2
    ? `${cardName(chosen[0])} becomes ${cardName(chosen[1])}.`
    : reagent?.effect.kind === 'distil' && chosen.length === 1
    ? `${cardName(chosen[0])} becomes a copy of the second.`
    : reagent && reagent.rule + (replaced.length ? ` Replaces ${replaced.join(' and ')}.` : '');

  useEffect(() => {
    if (casting) dismissAllTooltips();
  }, [casting]);

  // FLIP refs for buttery hand reflow & staggered draw-in
  const handNodeMap = useRef<Map<string, HTMLButtonElement>>(new Map());
  const prevSeats = useRef<Map<string, { left: number; top: number }>>(new Map());
  const stageNodeMap = useRef<Map<string, HTMLButtonElement>>(new Map());
  const animatedCastRef = useRef<CastingState | null>(null);
  const lastAnimatedHandKeyRef = useRef<string>('');

  /** Slides a drawn card off the deck and turns it over on the way to the hand. */
  const dealFromPile = (el: HTMLElement | undefined, order: number, wait: number) => {
    const pile = document.querySelector('[data-deck-pile] .deck-pile-stack')?.getBoundingClientRect();
    if (!el || !pile) return;
    const slot = el.closest<HTMLElement>('.card-flip-slot');
    const mover = slot ?? el;
    const to = mover.getBoundingClientRect();
    const dx = pile.left + pile.width / 2 - to.left - to.width / 2;
    const dy = pile.top + pile.height / 2 - to.top - to.height / 2;
    const timing = {
      duration: Math.round(460 * speedScale),
      delay: Math.round((order * 55 + wait) * speedScale),
      // Smooth glide curve so cards launch off the deck without a 1-frame jump.
      easing: 'cubic-bezier(0.28, 0.12, 0.22, 1)',
      fill: 'backwards' as const,
    };
    mover.animate(
      [
        // Nothing lies on the pile before the pile itself is there.
        { translate: `${dx}px ${dy}px`, scale: String(pile.width / mover.offsetWidth), opacity: wait ? 0 : 1, zIndex: 40 + order },
        { opacity: 1, offset: 0.06 },
        { translate: '0px 0px', scale: '1', zIndex: 40 + order },
      ],
      timing
    );
    slot?.querySelector('.flip-card-inner')?.animate(
      [{ transform: 'rotateY(-180deg)' }, { transform: 'rotateY(0deg)' }],
      { ...timing, easing: 'cubic-bezier(0.32, 0.08, 0.22, 1)' }
    );
  };

  // Reflow the hand whenever its cards change: kept cards slide to their new places and drawn ones
  // come off the deck. Seats are compared by layout position, which running animations don't move,
  // so a change that lands in the middle of a flourish still starts from the right place.
  useLayoutEffect(() => {
    const handKey = hand.map((c) => c.id).join(',');
    if (casting && handKey === lastAnimatedHandKeyRef.current) return;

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

    // A deck just chosen crosses to its corner first.
    const wait = takeKept('deck', true) ? FLIGHT_MS * 0.8 : 0;
    // Cards with an Anchor Pin arrive ahead of the rest.
    hand.filter((c) => !before.has(c.id))
      .sort((a, b) => Number(b.pin === 'iron') - Number(a.pin === 'iron'))
      .forEach((card, order) => dealFromPile(handNodeMap.current.get(card.id), order, wait));

    hand.forEach((card) => {
      const from = before.get(card.id);
      const to = seats.get(card.id);
      if (!from || !to || (from.left === to.left && from.top === to.top)) return;
      const el = handNodeMap.current.get(card.id)!;
      (el.closest<HTMLElement>('.card-flip-slot') ?? el).animate(
        [{ translate: `${from.left - to.left}px ${from.top - to.top}px` }, { translate: '0px 0px' }],
        { duration: Math.round(360 * speedScale), easing: 'cubic-bezier(0.28, 0.12, 0.22, 1)' }
      );
    });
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

      el.animate(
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
      );
    });
  }, [casting, speedScale]);

  const handlePlayClick = () => {
    const origins: Record<string, CardOriginRect> = {};
    const center = (hand.length - 1) / 2;
    hand.forEach((card, idx) => {
      if (!selectedIds.includes(card.id)) return;
      const el = handNodeMap.current.get(card.id);
      if (!el) return;
      const r = el.getBoundingClientRect();
      origins[card.id] = {
        left: r.left,
        top: r.top,
        rot: (idx - center) * 1.45,
      };
    });
    onPlayHand(origins);
  };

  /** While the element counts, the cards that struck the weakness rise and the resisted ones sink. */
  const affinityOf = (card: ArcanaCard) => {
    if (casting?.phase !== 'elemental' || !casting.scoringIds.includes(card.id) || card.treatment === 'fossil') return undefined;
    if (card.treatment === 'chimera' || card.element === enemy.weakness) return 'strikes' as const;
    return card.element === enemy.resistance ? 'resisted' as const : undefined;
  };

  const satchelView = <Satchel reagents={satchel} active={applying} disabled={isAnimating} onPick={onPickReagent} />;

  return (
    <div ref={arena} className={`felt-arena ${casting ? 'is-casting' : ''}`} onPointerDown={casting ? onHurry : undefined} onContextMenu={event => {
      // A right click puts everything back, wherever it lands. On touch the same event is a long press.
      event.preventDefault();
      if (isAnimating || !mouse.current) return;
      if (reagent) onCancelReagent();
      else onClear();
    }} onPointerDownCapture={event => { mouse.current = event.pointerType === 'mouse' }} onClick={event => {
      if (isAnimating || !(event.target instanceof Element) ||
          event.target.closest('button, .curiosa-tooltip, .card-fan, .curio-shelf')) return;
      // A tilted card's corner is easy to miss. A press that close was meant for it, and never for the felt.
      const { clientX: x, clientY: y } = event;
      if ([...handNodeMap.current.values()].some((card) => {
        const r = card.getBoundingClientRect();
        return x > r.left - NEAR_MISS && x < r.right + NEAR_MISS && y > r.top - NEAR_MISS && y < r.bottom + NEAR_MISS;
      })) return;
      onClear();
    }}>
      <div className="dock-left">
        <GlideRow className="sort-segmented" label="Sort hand" chosen={sortMode}>
          <button
            type="button"
            className={`sort-seg-btn ${sortMode === 'rank' ? 'is-active' : ''}`}
            disabled={isAnimating}
            aria-pressed={sortMode === 'rank'}
            onClick={() => onSetSortMode('rank')}
          >
            Rank
          </button>
          <button
            type="button"
            className={`sort-seg-btn ${sortMode === 'element' ? 'is-active' : ''}`}
            disabled={isAnimating}
            aria-pressed={sortMode === 'element'}
            onClick={() => onSetSortMode('element')}
          >
            Element
          </button>
          <Tooltip variant="compact" preferred="top" omitAriaDescription content={sortAction}>
            <button
              type="button"
              className="sort-toggle"
              aria-label={sortAction}
              disabled={isAnimating}
              onClick={toggleSort}
            >
              {sortNotice && <span className="sort-notice" role="status">{sortMode === 'rank' ? 'Rank' : 'Element'}</span>}
              {nextSort === 'element' ? <Shapes key="element" size={19} /> : <ArrowDown10 key="rank" size={20} />}
            </button>
          </Tooltip>
        </GlideRow>
      </div>

      {/* Center Focal Point: Enemy Arena (+ Mobile Casting Stage) */}
      <div className="battle-center">
        <CurioShelf relics={relics} boundIds={boundCurios} flare={relicFlare} hushedId={hushedId} hushTargetId={hushTargetId} ready={preview?.scoringCurios} locked={isAnimating} standing={curioStanding} onMove={onMoveCurio} />
        {!isDesktop && satchelView}
        {enemyBanner}

        {!isDesktop && <div className="spell-stage">
          {casting ? (
            <div className={`stage-cards-wrap phase-${casting.phase}`}>
              <div className="stage-cards">
                {casting.playedCards.map((card, idx) => {
                  const isScoring = casting.scoringIds.includes(card.id);
                  const isPopping = casting.active?.id === card.id;
                  const staggerMs = Math.round(idx * 45 * speedScale);
                  return (
                    <PlayingCard
                      key={card.id}
                      card={card}
                      cardRef={(el) => {
                        if (el) stageNodeMap.current.set(card.id, el);
                        else stageNodeMap.current.delete(card.id);
                      }}
                      isScoring={isScoring}
                      affinity={affinityOf(card)}
                      isPopping={isPopping}
                      isDimmed={!isScoring && casting.phase !== 'enter'}
                      popTilt={idx % 2 === 0 ? -5 : 5}
                      staggerMs={staggerMs}
                      step={isPopping ? casting.active : null}
                      crystal={casting.broken[card.id]}
                      disabled
                    />
                  );
                })}
              </div>
            </div>
          ) : null}

          {casting && scoreDisplay ? (
            <ScoreEquation casting={casting} score={scoreDisplay} speedScale={speedScale} />
          ) : null}
        </div>}
      </div>

      {/* Bottom Unified Hand + Bookend Scoring Stage + Centered Action Dock */}
      <div ref={handSection} className="hand-section">
        <Settle host={handSection} active={!casting} things=".satchel, .satchel-slot, .whisper-name, .whisper-start, .whisper-note, .fan-stage, .dock-buttons" />
        {isDesktop && !casting && satchelView}
        {!isDesktop && casting && casting.held.length > 0 && (
          <div className={`held-cards phase-${casting.phase}`}>
            {casting.held.map((card) => (
              <PlayingCard key={card.id} card={card} disabled
                isPopping={casting.active?.id === card.id}
                step={casting.active?.id === card.id ? casting.active : null} />
            ))}
          </div>
        )}
        <div className="whisper-stage-slot">
          {isDesktop && casting && scoreDisplay ? (
            <ScoreEquation casting={casting} score={scoreDisplay} speedScale={speedScale} />
          ) : (
            <div
              ref={whisperRef}
              className={`hand-name-whisper ${
                !casting && (reagent || arrivalNotes.length || preview) ? 'is-visible' : ''
              } ${arrivalNotes.length && !preview && !reagent ? 'is-hint' : ''}`}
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
                    {showInspectedWhisper && inspected ? cardName(inspected) : preview.patternName}
                  </span>
                  {!(showInspectedWhisper && inspected) && preview.patternLevel > 1 && <span className="eq-level">Level {preview.patternLevel}</span>}
                  {/* Where the hand starts. What the cards and Curios add is for the player to judge. */}
                  <span className="whisper-start">
                    <span className="is-power"><RollingNumber value={preview.basePower} duration={160} />{scoreDisplay?.named && !showInspectedWhisper && <small> Power</small>}</span>
                    <span className="eq-sign" aria-hidden="true">×</span>
                    <span className="is-mult"><RollingNumber value={preview.baseMult} duration={160} />{scoreDisplay?.named && !showInspectedWhisper && <small> Mult</small>}</span>
                  </span>
                  {showInspectedWhisper && inspected && (
                    <span className="whisper-note">
                      <RichEffectText text={cardChanges(inspected, deckId, effects).map((c) => c.rule).join(' ')} />
                    </span>
                  )}
                </>
              ) : arrivalNotes.length ? (
                <span className="arrival-notes">
                  {arrivalNotes.map((note) => <span key={note.name}><strong>{note.name}</strong> {note.rule}</span>)}
                </span>
              ) : lastHandNameRef.current || '\u00A0'}
            </div>
          )}
        </div>

        <div
          className={`fan-stage ${casting ? 'is-tucked' : ''}`}
        >
            <div className={`card-fan ${reagent ? 'is-applying' : ''} ${casting ? 'is-casting' : ''}`} role="group" aria-label="Your Hand"
              onKeyDown={(event) => {
                if (!event.shiftKey || isAnimating || !onMoveCard) return;
                const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
                if (!step) return;
                const cardId = (event.target as Element).closest<HTMLElement>('[data-card]')?.dataset.card;
                if (!cardId) return;
                event.preventDefault();
                const idx = hand.findIndex((c) => c.id === cardId);
                const to = idx + step;
                if (idx < 0 || to < 0 || to >= hand.length) return;
                sfx.slip();
                haptic.tap();
                onMoveCard(cardId, to);
                requestAnimationFrame(() => handNodeMap.current.get(cardId)?.focus());
              }}
              onPointerDown={event => {
                if (isAnimating || !event.isPrimary || event.button !== 0) return;
                const start = (event.target as Element).closest<HTMLElement>('[data-card]')?.dataset.card;
                if (!start) return;
                sweep.current = {
                  pointer: event.pointerId, start, x: event.clientX, y: event.clientY,
                  selecting: !selectedIds.includes(start), visited: new Set(),
                  selected: new Set(selectedIds),
                };
              }}
              onPointerMove={event => {
                const drag = sweep.current;
                if (!drag || isAnimating || drag.pointer !== event.pointerId) return;
                if (!event.buttons) {
                  sweep.current = null;
                  return;
                }
                // Dragging an already-selected card reorders it in hand so players can sequence Crystal/Metronome effects.
                // Measure against un-animated layout seats so the 360ms FLIP slide never bounces the swap back.
                if (!drag.selecting && onMoveCard && !reagent) {
                  let nearestIdx = -1;
                  let best = Infinity;
                  for (let i = 0; i < hand.length; i++) {
                    const node = handNodeMap.current.get(hand[i].id);
                    const seat = node?.closest<HTMLElement>('.card-flip-slot') ?? node;
                    if (!seat) continue;
                    const host = (seat.offsetParent as HTMLElement | null)?.getBoundingClientRect()
                      ?? event.currentTarget.getBoundingClientRect();
                    const center = host.left + seat.offsetLeft + seat.offsetWidth / 2;
                    const distance = Math.abs(center - event.clientX);
                    if (distance < best) {
                      best = distance;
                      nearestIdx = i;
                    }
                  }
                  const overId = nearestIdx >= 0 ? hand[nearestIdx].id : undefined;
                  if (overId && overId !== drag.start) {
                    if (!drag.visited.size) {
                      dismissAllTooltips();
                      event.currentTarget.setPointerCapture(event.pointerId);
                    }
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
                  if (!drag.selected.delete(id)) {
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
                      drag.visited.has(id) || id === drag.start) continue;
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
                if (sweep.current.visited.size > 0) {
                  suppressNextClick.current = true;
                  window.setTimeout(() => { suppressNextClick.current = false; }, 0);
                }
                sweep.current = null;
              }}
              onPointerCancel={(event) => {
                if (sweep.current?.pointer === event.pointerId) sweep.current = null;
              }}
            >
              {hand.map((card, idx) => {
                const center = (hand.length - 1) / 2;
                const offset = idx - center;
                const fanAngle = offset * 1.45;
                const fanLift = Math.abs(offset) * Math.abs(offset) * 1.1;
                const isSelected = selectedIds.includes(card.id);
                const isDiscarding = discardingIds.includes(card.id);
                const isMuted = !casting && !reagent && isCardSuppressed(card, enemy, isSelected ? preview?.patternKey : undefined);
                const playedIdx = casting ? casting.playedCards.findIndex((pc) => pc.id === card.id) : -1;
                const isPlayed = playedIdx !== -1;
                const isHiddenSlot = !isDesktop && isPlayed;

                const changes = cardChanges(card, deckId, effects);
                const cardTooltip =
                  changes.length > 0
                    ? <TooltipText title={cardName(card)} rule={changes.map((c) => c.rule).join(' ')} />
                    : undefined;

                // The same card in either layout. Only its place in the hand differs.
                const cardProps = {
                  card,
                  cardRef: (el: HTMLButtonElement | null) => {
                    if (el) handNodeMap.current.set(card.id, el);
                    else handNodeMap.current.delete(card.id);
                  },
                  isSelected,
                  contribution: isSelected && !reagent && !casting && preview
                    ? preview.scoringIds.includes(card.id) ? 'scores' as const : 'extra' as const
                    : undefined,
                  isDiscarding,
                  isRefused: refusedId === card.id,
                  isMarked: markedId === card.id && !casting,
                  isMuted,
                  isIneligible: isCardIneligible(card),
                  fx: cardFx?.[card.id],
                  disabled: isAnimating,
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
                      isPopping={Boolean(casting?.active?.held && casting.active.id === card.id)}
                      step={casting?.active?.held && casting.active.id === card.id ? casting.active : null}
                      isHiddenSlot={isHiddenSlot}
                      fanAngle={fanAngle}
                      fanLift={fanLift}
                      tooltipDisabled={isAnimating || isHiddenSlot}
                    />
                  );
                }

                // Desktop Bookend Stacks: played cards center & score in the same row while
                // unplayed cards 3D-flip face-down onto their deck backs into symmetrical left/right stacks.
                const isHeldTalisman = Boolean(casting?.held.some((h) => h.id === card.id));
                const isScoring = Boolean(casting && isPlayed && casting.scoringIds.includes(card.id));
                const isPopping = Boolean(casting?.active?.id === card.id);
                const isDimmed = Boolean(casting && isPlayed && !isScoring && casting.phase !== 'enter');

                let posTransform = `translate3d(0px, ${fanLift}px, 0px) rotate(${fanAngle}deg)`;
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
                  } else {
                    const unplayed = hand.filter((c) => !casting.playedCards.some((pc) => pc.id === c.id));
                    const uIdx = unplayed.findIndex((c) => c.id === card.id);
                    const leftCount = Math.ceil(unplayed.length / 2);
                    const isLeft = uIdx < leftCount;
                    const sideIdx = isLeft ? uIdx : uIdx - leftCount;
                    const side = isLeft ? -1 : 1;
                    const dx = `calc(var(--stack-side) * ${side} + ${-side * sideIdx * 4}px - var(--hand-pitch) * ${offset})`;
                    const dy = Math.round(8 - sideIdx * 1.5);
                    const rot = isLeft ? -4 + sideIdx * 1.2 : 4 - sideIdx * 1.2;
                    posTransform = `translate3d(${dx}, ${dy}px, 0px) rotate(${rot}deg) scale(0.88)`;
                    slotZ = isHeldTalisman ? 22 + sideIdx : 5 + sideIdx;
                    if (!isHeldTalisman) {
                      flipState = 'to-back';
                      flipDelayMs = Math.round(uIdx * 28 * speedScale);
                    }
                  }
                } else if (revealingIds.has(card.id)) {
                  flipState = 'to-front';
                  flipDelayMs = Math.round(Math.abs(offset) * 34 * speedScale);
                }

                const sweepStagger = isPlayed ? Math.round(playedIdx * 45 * speedScale) : 0;

                return (
                  <div
                    key={card.id}
                    className={`card-flip-slot ${isPlayed ? 'is-played' : 'is-unplayed'} ${
                      casting?.phase === 'sweep' && isPlayed ? 'is-sweeping' : ''
                    } ${casting?.phase === 'strike' && isScoring ? 'is-strike-pulse' : ''}`}
                    style={
                      {
                        transform: posTransform,
                        zIndex: slotZ,
                        '--stagger': `${sweepStagger}ms`,
                      } as React.CSSProperties
                    }
                  >
                    <div
                      className={`flip-shadow is-${flipState}`}
                      style={{ animationDelay: `${flipDelayMs}ms` }}
                      aria-hidden="true"
                    />
                    <div
                      className={`flip-card-inner is-${flipState}`}
                      style={{ animationDelay: `${flipDelayMs}ms` }}
                    >
                      <div className="flip-face flip-front">
                        <PlayingCard
                          {...cardProps}
                          isScoring={isScoring}
                          affinity={affinityOf(card)}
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
                      </div>
                      <div className={`flip-face flip-back deck-back is-${deckId}`} aria-hidden="true">
                        <span className="flip-sheen" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
        </div>

        <div className="action-dock">
          {reagent ? (
            <div className="dock-buttons">
              <div className="dock-action">
                <button
                  type="button"
                  className="arcade-btn is-play"
                  disabled={isAnimating || !reagentReady}
                  onClick={onApplyReagent}
                >
                  {reagent.verb}
                </button>
              </div>
              <div className="dock-action">
                <button type="button" className="arcade-btn shop-action-btn" onClick={onCancelReagent}>Cancel</button>
              </div>
            </div>
          ) : (
            <div className="dock-buttons">
              <div className="dock-action">
                <button
                  type="button"
                  className="arcade-btn is-play"
                  aria-label={turnsLeft === 1 ? 'Play, final play' : `Play, ${turnsLeft} plays left`}
                  data-spent={turnsLeft === 0 || undefined}
                  disabled={isAnimating || selectedIds.length === 0 || turnsLeft <= 0}
                  onClick={handlePlayClick}
                >
                  <span>Play</span>
                  <ActionCount remaining={turnsLeft} isFinal={turnsLeft === 1} />
                </button>
              </div>

              <div className="dock-action">
                <button
                  type="button"
                  className="arcade-btn is-discard"
                  aria-label={`Discard, ${discardsLeft} left`}
                  data-spent={discardsLeft === 0 || undefined}
                  disabled={
                    isAnimating || selectedIds.length === 0 || discardsLeft <= 0
                  }
                  onClick={onDiscard}
                >
                  <span>Discard</span>
                  <ActionCount remaining={discardsLeft} />
                </button>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
