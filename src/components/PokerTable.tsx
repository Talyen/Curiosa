import { prefersReducedMotion } from '../motion';
import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown10, Backpack, Shapes } from 'lucide-react';
import { canApply, REAGENTS, type ReagentId } from '../game/reagents';
import { damageDealt } from '../game/traits';
import { cardChanges, PINS, treatmentLabel } from '../game/treatments';
import { ArcanaCard, CardStep, DeckId, Enemy, Relic, ScoreBreakdown } from '../game/types';
import { cardName, type CardFx, PlayingCard } from './PlayingCard';
import { Satchel } from './Satchel';
import { RelicIcon } from './RelicIcon';
import { OwnedCurio } from './CurioArt';
import { RichEffectText } from './RichEffectText';
import { Tooltip, dismissAllTooltips } from './Tooltip';

export interface LiveScoreDisplay {
  handName: string;
  handLevel: number;
  power: number;
  mult: number;
  elementalMult: number;
  totalDamage: number | null;
  isAnimating: boolean;
  pulseKey: number;
}

export interface RelicFlare {
  relic: Relic;
  badge: string;
  kind: 'power' | 'mult' | 'xmult';
  key: number;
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
  phase: 'enter' | 'scoring' | 'elemental' | 'strike' | 'sweep';
  burstDamage: number | null;
}

function useRollingValue(target: number, duration = 220): number {
  const [display, setDisplay] = useState(target);
  const fromRef = useRef(target);

  useEffect(() => {
    const startVal = fromRef.current;
    if (startVal === target || prefersReducedMotion()) {
      fromRef.current = target;
      setDisplay(target);
      return;
    }
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = startVal + (target - startVal) * eased;
      const rounded = Number.isInteger(target)
        ? Math.round(next)
        : Math.round(next * 10) / 10;
      setDisplay(rounded);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        fromRef.current = target;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      fromRef.current = target;
    };
  }, [target, duration]);

  return display;
}

interface PokerTableProps {
  hand: ArcanaCard[];
  relics: Relic[];
  selectedIds: string[];
  discardingIds: string[];
  turnsLeft: number;
  discardsLeft: number;
  playsTotal: number;
  discardsTotal: number;
  enemy: Enemy;
  enemyBanner: ReactNode;
  relicFlare: RelicFlare | null;
  scoreDisplay: LiveScoreDisplay | null;
  preview: ScoreBreakdown | null;
  casting: CastingState | null;
  sortMode: 'rank' | 'element';
  speedScale: number;
  onClear: () => void;
  onToggleCard: (id: string) => void;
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
}

function ActionCount({ remaining, isFinal = false }: { remaining: number; isFinal?: boolean }) {
  return (
    <span className={`action-count-badge${isFinal ? ' is-final' : ''}`} aria-hidden="true">
      {remaining}
    </span>
  );
}

export function PokerTable({
  hand,
  relics,
  selectedIds,
  discardingIds,
  turnsLeft,
  discardsLeft,
  enemy,
  enemyBanner,
  relicFlare,
  scoreDisplay,
  preview,
  casting,
  sortMode,
  speedScale,
  onClear,
  onToggleCard: toggleCard,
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

  // Trigger the center-out 3D face-up reveal ripple right when Bookend Stacks unfold after casting.
  const [revealing, setRevealing] = useState(false);
  const prevCastingRef = useRef(false);
  useEffect(() => {
    const wasCasting = prevCastingRef.current;
    prevCastingRef.current = Boolean(casting);
    if (wasCasting && !casting && isDesktop && !prefersReducedMotion()) {
      setRevealing(true);
      const t = window.setTimeout(() => setRevealing(false), Math.round(580 * speedScale));
      return () => window.clearTimeout(t);
    }
    if (casting) setRevealing(false);
  }, [casting, isDesktop, speedScale]);

  const reagent = applying === null ? null : REAGENTS[satchel[applying]];
  const [handView, setHandView] = useState<'cards' | 'relics'>('cards');
  const nextSort = sortMode === 'rank' ? 'element' : 'rank';
  const sortAction = nextSort === 'element' ? 'Sort by suit' : 'Sort by rank';
  const toggleSort = () => {
    setHandView('cards');
    onSetSortMode(nextSort);
  };
  const toggleRelicsView = () => {
    if (handView !== 'relics' && reagent) onCancelReagent();
    setHandView((v) => (v === 'relics' ? 'cards' : 'relics'));
  };
  const [refusedId, setRefusedId] = useState<string | null>(null);
  const refuseTimer = useRef(0);
  const chosen = selectedIds.flatMap((id) => hand.filter((c) => c.id === id));
  const distilLockedUid = reagent?.effect.kind === 'distil' && chosen.length === 1 ? chosen[0].uid : null;
  const isCardIneligible = (card: ArcanaCard) =>
    Boolean(
      reagent &&
      (!canApply(reagent, card, deckId) ||
        (distilLockedUid !== null && card.uid === distilLockedUid && !selectedIds.includes(card.id)))
    );
  const refuseCard = (id: string) => {
    setRefusedId(null);
    window.clearTimeout(refuseTimer.current);
    requestAnimationFrame(() => setRefusedId(id));
    refuseTimer.current = window.setTimeout(() => setRefusedId(null), 420);
  };
  // A hand holds five cards at most, and a reagent its own number. Shake one too many, or a
  // card the reagent can't change, instead of ignoring it.
  const onToggleCard = (id: string) => {
    const card = hand.find((c) => c.id === id);
    const ineligible = card ? isCardIneligible(card) : false;
    if (!selectedIds.includes(id) && (ineligible || selectedIds.length >= (reagent?.targets ?? 5))) {
      refuseCard(id);
      return;
    }
    toggleCard(id);
  };
  const isAnimating = casting !== null || discardingIds.length > 0 || cardFx !== null;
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

  const shortcutRef = useRef<(event: KeyboardEvent) => void>(() => {});
  shortcutRef.current = (event: KeyboardEvent) => {
    if (event.defaultPrevented || isAnimating || event.repeat || event.ctrlKey || event.altKey || event.metaKey ||
        document.querySelector('dialog[open]')) return;
    const target = event.target as HTMLElement | null;
    if (target && target.matches('input, textarea, select')) return;
    if (event.key === 'Escape') {
      if (handView === 'relics') setHandView('cards');
      else if (reagent) onCancelReagent();
      else onClear();
      return;
    }
    if (handView === 'cards' && /^[1-8]$/.test(event.key)) {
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
      if (handView === 'cards' && !reagent && selectedIds.length > 0 && discardsLeft > 0) onDiscard();
      return;
    }
    if (event.key === 'Enter' && (!target || !target.closest('button, a'))) {
      if (handView !== 'cards' || selectedIds.length === 0) return;
      if (reagent) {
        const ready = reagent.effect.kind === 'distil' ? selectedIds.length === 2 : selectedIds.length >= 1;
        if (ready) onApplyReagent();
      } else if (turnsLeft > 0) {
        handlePlayClick();
      }
    }
  };
  useEffect(() => {
    const listener = (event: KeyboardEvent) => shortcutRef.current(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
  const rolledPower = useRollingValue(scoreDisplay?.power ?? 0, Math.round(240 * speedScale));
  const rolledMult = useRollingValue(scoreDisplay?.mult ?? 0, Math.round(240 * speedScale));

  // Pulse Blue / Red wells cleanly via Web Animations API without remounting DOM
  const powerWellRef = useRef<HTMLDivElement>(null);
  const multWellRef = useRef<HTMLDivElement>(null);
  const prevPowerRef = useRef<number>(scoreDisplay?.power ?? 0);
  const prevMultRef = useRef<number>(scoreDisplay?.mult ?? 0);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const p = scoreDisplay?.power ?? 0;
    const m = scoreDisplay?.mult ?? 0;
    const pulseDur = Math.round(220 * speedScale);
    if (casting && p !== prevPowerRef.current && powerWellRef.current) {
      powerWellRef.current.animate(
        [
          { transform: 'scale(1)' },
          { transform: 'scale(1.16)' },
          { transform: 'scale(1)' },
        ],
        { duration: pulseDur, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }
      );
    }
    if (casting && m !== prevMultRef.current && multWellRef.current) {
      multWellRef.current.animate(
        [
          { transform: 'scale(1)' },
          { transform: 'scale(1.16)' },
          { transform: 'scale(1)' },
        ],
        { duration: pulseDur, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }
      );
    }
    prevPowerRef.current = p;
    prevMultRef.current = m;
  }, [casting, scoreDisplay?.power, scoreDisplay?.mult, speedScale]);

  // Keep last hand name during fade-out so text never blinks blank before fading
  const lastHandNameRef = useRef<string>('');
  if (preview && !casting) {
    lastHandNameRef.current = preview.patternName;
  }

  // Picking up a single changed card is how you read what was done to it.
  const hasKiln = relics.some((r) => r.id === 'glaziers-kiln');
  const [openCardTipId, setOpenCardTipId] = useState<string | null>(null);
  const inspected = chosen.length === 1 && cardChanges(chosen[0], deckId, hasKiln).length ? chosen[0] : undefined;
  const showInspectedWhisper = Boolean(inspected && openCardTipId !== inspected.id);

  // A card holds one treatment and one pin. Say what a new one would cost before it is applied.
  const lost = (card: ArcanaCard) =>
    reagent?.effect.kind === 'treat' ? treatmentLabel(card)
    : reagent?.effect.kind === 'pin' && card.pin ? PINS[card.pin].name
    : null;
  const replaced = [...new Set(chosen.flatMap((c) => lost(c) ?? []))];
  const outcome = reagent?.effect.kind === 'distil' && chosen.length === 2
    ? `${cardName(chosen[0])} becomes ${cardName(chosen[1])}.`
    : reagent && reagent.rule + (replaced.length ? ` Replaces ${replaced.join(' and ')}.` : '');

  // Live running damage total during calculation
  const showElement = casting?.phase === 'elemental' || casting?.phase === 'strike' || casting?.phase === 'sweep';
  const liveTotalTarget = scoreDisplay
    ? Math.max(
        1,
        Math.round(
          scoreDisplay.power *
            scoreDisplay.mult *
            (showElement ? scoreDisplay.elementalMult : 1)
        )
      )
    : 0;
  const rolledTotal = useRollingValue(casting?.burstDamage ?? liveTotalTarget, Math.round(240 * speedScale));

  // Automatically flip back to cards and dismiss tooltips if casting starts
  useEffect(() => {
    if (casting) {
      dismissAllTooltips();
      if (handView === 'relics') setHandView('cards');
    }
  }, [casting, handView]);

  // FLIP refs for buttery hand reflow & staggered draw-in
  const handNodeMap = useRef<Map<string, HTMLButtonElement>>(new Map());
  const prevHandRects = useRef<Map<string, { left: number; top: number }>>(new Map());
  const stageNodeMap = useRef<Map<string, HTMLButtonElement>>(new Map());
  const animatedCastRef = useRef<CastingState | null>(null);
  const wasCastingRef = useRef(false);
  const lastAnimatedHandKeyRef = useRef<string>('');

  // FLIP animation whenever hand cards actually change (order, draw, or discard)
  useLayoutEffect(() => {
    const justFinishedCast = wasCastingRef.current && !casting;
    wasCastingRef.current = Boolean(casting);

    if (handView !== 'cards' || prefersReducedMotion()) return;

    const handKey = hand.map((c) => c.id).join(',');

    // While casting (hand is tucking down) or right as the full hand rises back up,
    // simply record fresh rects so cards don't fight the smooth vertical tuck/rise!
    if (casting || justFinishedCast) {
      const nextRects = new Map<string, { left: number; top: number }>();
      hand.forEach((card) => {
        const el = handNodeMap.current.get(card.id);
        if (!el) return;
        const rect = el.getBoundingClientRect();
        nextRects.set(card.id, { left: rect.left, top: rect.top });
      });
      prevHandRects.current = nextRects;
      lastAnimatedHandKeyRef.current = handKey;
      return;
    }

    // Prevent React StrictMode double-invoke or unrelated re-renders from re-running FLIP
    if (handKey === lastAnimatedHandKeyRef.current) return;
    lastAnimatedHandKeyRef.current = handKey;

    const nextRects = new Map<string, { left: number; top: number }>();
    // Cards with an Iron Pin arrive ahead of the rest.
    const arrivals = hand.filter((c) => !prevHandRects.current.has(c.id))
      .sort((a, b) => Number(b.pin === 'iron') - Number(a.pin === 'iron'));

    hand.forEach((card) => {
      const el = handNodeMap.current.get(card.id);
      if (!el) return;
      const rect = el.getBoundingClientRect();
      nextRects.set(card.id, { left: rect.left, top: rect.top });

      const prev = prevHandRects.current.get(card.id);
      // Animate relative to the live CSS pose, including flat phone rows and lifted selections.

      if (prev) {
        const dx = prev.left - rect.left;
        const dy = prev.top - rect.top;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
          el.animate(
            [
              {
                translate: `${dx}px ${dy}px`,
              },
              {
                translate: '0px 0px',
              },
            ],
            {
              duration: Math.round(360 * speedScale),
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            }
          );
        }
      } else {
        // Freshly drawn card physically glides in from off-screen right (always 100% opaque)
        const delay = Math.round(arrivals.indexOf(card) * 55 * speedScale);
        el.animate(
          [
            {
              translate: '62vw 40px', rotate: '14deg', scale: '0.94',
            },
            {
              translate: '0px 0px', rotate: '0deg', scale: '1',
            },
          ],
          {
            duration: Math.round(420 * speedScale),
            delay,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'backwards',
          }
        );
      }
    });

    prevHandRects.current = nextRects;
  }, [hand, handView, casting]);

  // True coordinate-to-coordinate flight from Hand → Center Stage on Play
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
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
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

  return (
    <div className="felt-arena" onClick={event => {
      if (isAnimating || !(event.target instanceof Element) ||
          event.target.closest('button, .curiosa-tooltip, .card-fan')) return;
      if (handView === 'relics') setHandView('cards');
      else onClear();
    }}>
      {relics.length > 0 && !casting && (
        <Tooltip variant="compact" preferred="right" omitAriaDescription content="Curios">
          <button
            type="button"
            className={`mobile-curios-btn ${handView === 'relics' ? 'is-active' : ''}`}
            disabled={isAnimating}
            aria-pressed={handView === 'relics'}
            aria-label={`Curios (${relics.length})`}
            onClick={toggleRelicsView}
          >
            <Backpack size={18} />
            <span className="bag-count-pip">{relics.length}</span>
          </button>
        </Tooltip>
      )}

      <div className="dock-left">
        <div className="sort-segmented is-triple" role="group" aria-label="Hand view and sort">
          <button
            type="button"
            className={`sort-seg-btn ${handView === 'cards' && sortMode === 'rank' ? 'is-active' : ''}`}
            disabled={isAnimating}
            aria-pressed={handView === 'cards' && sortMode === 'rank'}
            onClick={() => {
              setHandView('cards');
              onSetSortMode('rank');
            }}
          >
            Rank
          </button>
          <button
            type="button"
            className={`sort-seg-btn ${handView === 'cards' && sortMode === 'element' ? 'is-active' : ''}`}
            disabled={isAnimating}
            aria-pressed={handView === 'cards' && sortMode === 'element'}
            onClick={() => {
              setHandView('cards');
              onSetSortMode('element');
            }}
          >
            Suit
          </button>
          <Tooltip variant="compact" preferred="top" omitAriaDescription content={sortAction}>
            <button
              type="button"
              className="sort-toggle"
              aria-label={sortAction}
              disabled={isAnimating}
              onClick={toggleSort}
            >
              {nextSort === 'element' ? <Shapes size={19} /> : <ArrowDown10 size={20} />}
            </button>
          </Tooltip>
          {relics.length > 0 && <button
            type="button"
            className={`sort-seg-btn ${handView === 'relics' ? 'is-active' : ''}`}
            disabled={isAnimating}
            aria-pressed={handView === 'relics'}
            onClick={toggleRelicsView}
          >
            Curios
          </button>}
        </div>
      </div>

      {/* Center Focal Point: Enemy Arena (+ Mobile Casting Stage) */}
      <div className="battle-center">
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
            <div
              className={`spell-equation is-casting phase-${casting.phase} ${
                casting.phase === 'strike' || casting.phase === 'sweep' ? 'is-exiting' : ''
              }`}
            >
              <span className="eq-hand-label">
                {scoreDisplay.handName}
                {scoreDisplay.handLevel > 1 && <span className="stage-hand-level">Lv.{scoreDisplay.handLevel}</span>}
              </span>
              <span className="eq-divider" aria-hidden="true" />
              <div className="spell-math">
                <div ref={powerWellRef} className="eq-well is-power">
                  <span className="eq-well-num">{rolledPower}</span>
                </div>
                <span className="eq-x" aria-hidden="true">×</span>
                <div ref={multWellRef} className="eq-well is-mult">
                  <span className="eq-well-num">{rolledMult}</span>
                </div>
                {scoreDisplay.elementalMult !== 1 && showElement && (
                  <span
                    className={`eq-el-chip ${
                      scoreDisplay.elementalMult > 1 ? 'is-weak' : 'is-resist'
                    } is-el-pop`}
                  >
                    ×{scoreDisplay.elementalMult.toFixed(2)}
                  </span>
                )}
                <span className="eq-x" aria-hidden="true">=</span>
                <span className="eq-total-num">{(casting.burstDamage ?? rolledTotal).toLocaleString()}</span>
              </div>
            </div>
          ) : null}
        </div>}
      </div>

      {/* Bottom Unified Hand + Bookend Scoring Stage + Centered Action Dock */}
      <div className="hand-section">
        {!casting && <Satchel reagents={satchel} active={applying} disabled={isAnimating} onPick={(slot) => {
          setHandView('cards');
          onPickReagent(slot);
        }} />}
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
            <div
              className={`spell-equation is-casting phase-${casting.phase} ${
                casting.phase === 'strike' || casting.phase === 'sweep' ? 'is-exiting' : ''
              }`}
            >
              <span className="eq-hand-label">
                {scoreDisplay.handName}
                {scoreDisplay.handLevel > 1 && <span className="stage-hand-level">Lv.{scoreDisplay.handLevel}</span>}
              </span>
              <span className="eq-divider" aria-hidden="true" />
              <div className="spell-math">
                <div ref={powerWellRef} className="eq-well is-power">
                  <span className="eq-well-num">{rolledPower}</span>
                </div>
                <span className="eq-x" aria-hidden="true">×</span>
                <div ref={multWellRef} className="eq-well is-mult">
                  <span className="eq-well-num">{rolledMult}</span>
                </div>
                {scoreDisplay.elementalMult !== 1 && showElement && (
                  <span
                    className={`eq-el-chip ${
                      scoreDisplay.elementalMult > 1 ? 'is-weak' : 'is-resist'
                    } is-el-pop`}
                  >
                    ×{scoreDisplay.elementalMult.toFixed(2)}
                  </span>
                )}
                <span className="eq-x" aria-hidden="true">=</span>
                <span className="eq-total-num">{(casting.burstDamage ?? rolledTotal).toLocaleString()}</span>
              </div>
            </div>
          ) : (
            <div
              className={`hand-name-whisper ${
                handView === 'cards' && (reagent || (preview && !casting)) ? 'is-visible' : ''
              }`}
              role={reagent ? 'status' : undefined}
            >
              {reagent ? (
                <>
                  {reagent.name}
                  <span className="whisper-note"><RichEffectText text={outcome!} /></span>
                </>
              ) : handView === 'cards' && preview && !casting ? (
                <>
                  {showInspectedWhisper && inspected ? cardName(inspected) : preview.patternName}
                  <span className="whisper-sep" aria-hidden="true">·</span>
                  <span className="whisper-damage">{damageDealt(enemy, preview.finalDamage).toLocaleString()}</span>
                  {showInspectedWhisper && inspected && (
                    <span className="whisper-note">
                      <RichEffectText text={cardChanges(inspected, deckId, hasKiln).map((c) => c.rule).join(' ')} />
                    </span>
                  )}
                </>
              ) : lastHandNameRef.current || '\u00A0'}
            </div>
          )}
        </div>

        <div
          className={`fan-stage ${handView === 'relics' ? 'is-relics-view' : 'is-cards-view'} ${
            casting ? 'is-tucked' : ''
          }`}
        >
          {handView === 'cards' ? (
            <div key="cards-fan" className={`card-fan is-flip-in ${reagent ? 'is-applying' : ''} ${casting ? 'is-casting' : ''}`} role="group" aria-label="Your Hand"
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
                if (!drag || isAnimating || !event.buttons || drag.pointer !== event.pointerId) return;
                const limit = reagent?.targets ?? 5;
                const applySweepToggle = (id: string) => {
                  const card = hand.find((c) => c.id === id);
                  const isSel = drag.selected.has(id);
                  if (!isSel) {
                    const lockedUid = reagent?.effect.kind === 'distil' && drag.selected.size === 1
                      ? hand.find((c) => drag.selected.has(c.id))?.uid ?? null
                      : null;
                    const ineligible = card && reagent && (!canApply(reagent, card, deckId) || (lockedUid !== null && card.uid === lockedUid));
                    if (ineligible || drag.selected.size >= limit) {
                      refuseCard(id);
                      return;
                    }
                    drag.selected.add(id);
                  } else {
                    drag.selected.delete(id);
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
              onPointerUp={() => {
                if (sweep.current && sweep.current.visited.size > 0) {
                  suppressNextClick.current = true;
                  window.setTimeout(() => { suppressNextClick.current = false; }, 0);
                }
                sweep.current = null;
              }}
              onPointerCancel={() => { sweep.current = null; }}
            >
              {hand.map((card, idx) => {
                const center = (hand.length - 1) / 2;
                const offset = idx - center;
                const fanAngle = offset * 1.45;
                const fanLift = Math.abs(offset) * Math.abs(offset) * 1.1;
                const isSelected = selectedIds.includes(card.id);
                const isDiscarding = discardingIds.includes(card.id);
                const playedIdx = casting ? casting.playedCards.findIndex((pc) => pc.id === card.id) : -1;
                const isPlayed = playedIdx !== -1;
                const isHiddenSlot = !isDesktop && isPlayed;

                const changes = cardChanges(card, deckId, hasKiln);
                const cardTooltip =
                  changes.length > 0 ? (
                    <>
                      <div className="curiosa-tooltip-head">
                        <strong className="curiosa-tooltip-title">{cardName(card)}</strong>
                      </div>
                      <p>
                        <RichEffectText text={changes.map((c) => c.rule).join(' ')} />
                      </p>
                    </>
                  ) : undefined;

                if (!isDesktop) {
                  return (
                    <PlayingCard
                      key={card.id}
                      card={card}
                      cardRef={(el) => {
                        if (el) handNodeMap.current.set(card.id, el);
                        else handNodeMap.current.delete(card.id);
                      }}
                      isSelected={isSelected}
                      isPopping={Boolean(casting?.active?.held && casting.active.id === card.id)}
                      step={casting?.active?.held && casting.active.id === card.id ? casting.active : null}
                      isDiscarding={isDiscarding}
                      isRefused={refusedId === card.id}
                      isIneligible={isCardIneligible(card)}
                      fx={cardFx?.[card.id]}
                      isHiddenSlot={isHiddenSlot}
                      fanAngle={fanAngle}
                      fanLift={fanLift}
                      disabled={isAnimating}
                      tooltip={cardTooltip}
                      tooltipDisabled={isAnimating || isHiddenSlot}
                      onTooltipOpenChange={(isOpen) =>
                        setOpenCardTipId((prev) => (isOpen ? card.id : prev === card.id ? null : prev))
                      }
                      onLongPressStart={() => {
                        sweep.current = null;
                      }}
                      onClick={() => {
                        if (suppressNextClick.current) return;
                        onToggleCard(card.id);
                      }}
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
                    const desiredX = (playedIdx - pCenter) * 114;
                    const currentX = offset * 98;
                    const dx = Math.round(desiredX - currentX);
                    posTransform = `translate3d(${dx}px, -8px, 0px) rotate(0deg) scale(1.04)`;
                    slotZ = 30 + playedIdx;
                  } else {
                    const unplayed = hand.filter((c) => !casting.playedCards.some((pc) => pc.id === c.id));
                    const uIdx = unplayed.findIndex((c) => c.id === card.id);
                    const leftCount = Math.ceil(unplayed.length / 2);
                    const isLeft = uIdx < leftCount;
                    const sideIdx = isLeft ? uIdx : uIdx - leftCount;
                    const sideAnchor = Math.min(320, Math.max(230, Math.round(window.innerWidth * 0.25)));
                    const targetX = (isLeft ? -sideAnchor : sideAnchor) + (isLeft ? sideIdx * 4 : -sideIdx * 4);
                    const currentX = offset * 98;
                    const dx = Math.round(targetX - currentX);
                    const dy = Math.round(8 - sideIdx * 1.5);
                    const rot = isLeft ? -4 + sideIdx * 1.2 : 4 - sideIdx * 1.2;
                    posTransform = `translate3d(${dx}px, ${dy}px, 0px) rotate(${rot}deg) scale(0.88)`;
                    slotZ = isHeldTalisman ? 22 + sideIdx : 5 + sideIdx;
                    if (!isHeldTalisman) {
                      flipState = 'to-back';
                      flipDelayMs = Math.round(uIdx * 28 * speedScale);
                    }
                  }
                } else if (revealing) {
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
                          card={card}
                          cardRef={(el) => {
                            if (el) handNodeMap.current.set(card.id, el);
                            else handNodeMap.current.delete(card.id);
                          }}
                          isSelected={isSelected}
                          isScoring={isScoring}
                          isPopping={isPopping}
                          isDimmed={isDimmed}
                          popTilt={playedIdx % 2 === 0 ? -5 : 5}
                          step={isPopping ? casting?.active ?? null : null}
                          crystal={casting?.broken[card.id]}
                          isDiscarding={isDiscarding}
                          isRefused={refusedId === card.id}
                          isIneligible={isCardIneligible(card)}
                          fx={cardFx?.[card.id]}
                          fanAngle={0}
                          fanLift={0}
                          disabled={isAnimating}
                          tooltip={cardTooltip}
                          tooltipDisabled={isAnimating}
                          onTooltipOpenChange={(isOpen) =>
                            setOpenCardTipId((prev) => (isOpen ? card.id : prev === card.id ? null : prev))
                          }
                          onLongPressStart={() => {
                            sweep.current = null;
                          }}
                          onClick={() => {
                            if (suppressNextClick.current) return;
                            onToggleCard(card.id);
                          }}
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
          ) : (
            <div key="relics-fan" className="card-fan relic-hand-fan is-flip-in" role="group" aria-label="Equipped Curios">
              {relics.length === 0 ? (
                <div className="curios-empty-fan">No Curios yet</div>
              ) : (
                relics.map((relic, idx) => {
                  const center = (relics.length - 1) / 2;
                  const offset = idx - center;
                  const fanAngle = offset * 2.2;
                  const fanLift = Math.abs(offset) * Math.abs(offset) * 1.6;
                  return (
                    <Tooltip
                      key={relic.id}
                      triggerMode="inspect"
                      preferred="top"
                      content={
                        <>
                          <div className="curiosa-tooltip-head">
                            <strong className="curiosa-tooltip-title">{relic.name}</strong>
                            <span className={`rarity-pill rarity-${relic.rarity}`}>
                              {relic.rarity}
                            </span>
                          </div>
                          <p>
                            <RichEffectText text={relic.description} />
                          </p>
                        </>
                      }
                    >
                      <button
                        type="button"
                        className={`relic-art-card is-fan-relic rarity-${relic.rarity}`}
                        style={
                          {
                            '--relic-accent': relic.accent,
                            '--fan-rot': `${fanAngle}deg`,
                            '--fan-y': `${fanLift}px`,
                          } as React.CSSProperties
                        }
                        aria-label={`${relic.name}, ${relic.rarity}`}
                      >
                        <OwnedCurio relic={relic} />
                      </button>
                    </Tooltip>
                  );
                })
              )}
            </div>
          )}
        </div>

        <div className="action-dock">
          {relicFlare && (
            <div
              key={relicFlare.key}
              className={`relic-cast-flare is-center-flare kind-${relicFlare.kind}`}
              style={{ '--relic-accent': relicFlare.relic.accent } as React.CSSProperties}
            >
              <span className="relic-flare-icon">
                <RelicIcon name={relicFlare.relic.icon} size={16} />
              </span>
              <span className="relic-flare-name">{relicFlare.relic.name}</span>
              <span className={`relic-flare-badge kind-${relicFlare.kind}`}>
                {relicFlare.badge}
              </span>
            </div>
          )}

          {reagent ? (
            <div className="dock-buttons">
              <div className="dock-action">
                <button
                  type="button"
                  className="arcade-btn is-play"
                  disabled={
                    isAnimating ||
                    selectedIds.length < (reagent.needs ?? 1) ||
                    (reagent.effect.kind === 'distil' && chosen.length === 2 && chosen[0].uid === chosen[1].uid)
                  }
                  onClick={onApplyReagent}
                >
                  {reagent.verb}
                </button>
              </div>
              <div className="dock-action">
                <button type="button" className="arcade-btn is-discard" onClick={onCancelReagent}>Cancel</button>
              </div>
            </div>
          ) : (
            <div className="dock-buttons">
              <div className="dock-action">
                <button
                  type="button"
                  className={`arcade-btn is-play${turnsLeft === 1 ? ' is-final-play' : ''}`}
                  aria-label={turnsLeft === 1 ? 'Play, final play' : `Play, ${turnsLeft} plays left`}
                  disabled={isAnimating || handView !== 'cards' || selectedIds.length === 0}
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
                  disabled={
                    isAnimating || handView !== 'cards' || selectedIds.length === 0 || discardsLeft <= 0
                  }
                  onClick={onDiscard}
                >
                  <span>Discard</span>
                  <ActionCount remaining={discardsLeft} />
                </button>
              </div>
            </div>
          )}

          <div className="dock-right" />
        </div>
      </div>
    </div>
  );
}
