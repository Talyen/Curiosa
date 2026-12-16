import { prefersReducedMotion } from '../motion';
import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown10, Backpack, Shapes } from 'lucide-react';
import { ELEMENTS, TURNS_PER_FIGHT, discardsPerFight } from '../game/data';
import { getCardBasePower, getRankFull, getRankShort } from '../game/pokerEngine';
import { ArcanaCard, Enemy, Relic, ScoreBreakdown } from '../game/types';
import { ElementSvg, FaceEmblemSvg } from './FantasyArt';
import { RelicIcon } from './RelicIcon';
import { RichEffectText } from './RichEffectText';
import { SmartTooltip } from './SmartTooltip';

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
  activeCardId: string | null;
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
}

function PlayingCard({
  card,
  cardRef,
  isSelected = false,
  isScoring = false,
  isPopping = false,
  isDimmed = false,
  isDiscarding = false,
  isRefused = false,
  isHiddenSlot = false,
  fanAngle = 0,
  fanLift = 0,
  popTilt = -4,
  staggerMs = 0,
  popBadge = null,
  disabled = false,
  onClick,
}: {
  card: ArcanaCard;
  cardRef?: (el: HTMLButtonElement | null) => void;
  isSelected?: boolean;
  isScoring?: boolean;
  isPopping?: boolean;
  isDimmed?: boolean;
  isDiscarding?: boolean;
  isRefused?: boolean;
  isHiddenSlot?: boolean;
  fanAngle?: number;
  fanLift?: number;
  popTilt?: number;
  staggerMs?: number;
  popBadge?: string | null;
  disabled?: boolean;
  onClick?: () => void;
}) {
  const el = ELEMENTS[card.element];
  const shortRank = getRankShort(card.rank);
  const fullRank = getRankFull(card.rank);
  const isFace = card.rank >= 11;

  return (
    <button
      ref={cardRef}
      data-card={card.id}
      type="button"
      className={`p-card ${isSelected ? 'is-selected' : ''} ${
        isScoring ? 'is-scoring' : ''
      } ${isPopping ? 'is-popping' : ''} ${isDimmed ? 'is-dimmed' : ''} ${
        isDiscarding ? 'is-discarding' : ''
      } ${isRefused ? 'is-refused' : ''} ${isHiddenSlot ? 'is-hidden-slot' : ''} ${isFace ? 'is-face' : ''}`}
      style={
        {
          '--el-color': el.color,
          '--el-ink': el.ink,
          '--el-bg': el.bg,
          '--fan-rot': `${fanAngle}deg`,
          '--fan-y': `${fanLift}px`,
          '--pop-tilt': `${popTilt}deg`,
          '--stagger': `${staggerMs}ms`,
        } as React.CSSProperties
      }
      disabled={disabled}
      aria-pressed={isSelected}
      aria-label={`${fullRank} of ${el.name}${popBadge ? ', ' + popBadge : ''}`}
      onClick={onClick}
    >
      {popBadge && <span className="card-pop-badge">{popBadge}</span>}

      <div className="p-card-inner">
        <div className="p-card-corner top">
          <span className="p-card-rank">{shortRank}</span>
          <ElementSvg element={card.element} size={14} className="p-card-suit" />
        </div>

        <div className="p-card-art">
          {isFace ? (
            <FaceEmblemSvg rank={card.rank} size={50} />
          ) : (
            <ElementSvg element={card.element} size={46} className="p-card-center-suit" />
          )}
        </div>

        {isFace && <span className="p-card-face-name">{fullRank}</span>}
      </div>
    </button>
  );
}

function ActionCount({ remaining, total }: { remaining: number; total: number }) {
  const numeric = total >= 6;
  const format = numeric ? 'action-number' : 'action-pips';

  return (
    <span className={remaining === 1 ? format + ' is-final' : format} aria-hidden="true">
      {numeric ? remaining : Array.from({ length: total }, (_, i) => (
        <span key={i} className={i < remaining ? 'is-filled' : undefined} />
      ))}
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
}: PokerTableProps) {
  const [handView, setHandView] = useState<'cards' | 'relics'>('cards');
  const nextView = handView === 'relics' ? 'rank'
    : sortMode === 'rank' ? 'element'
    : relics.length ? 'relics' : 'rank';
  const viewAction = nextView === 'relics' ? 'View Curios'
    : nextView === 'element' ? 'Sort by suit' : 'Sort by rank';
  const cycleHandView = () => {
    if (nextView === 'relics') {
      setHandView('relics');
    } else {
      setHandView('cards');
      onSetSortMode(nextView);
    }
  };
  const [refusedId, setRefusedId] = useState<string | null>(null);
  const refuseTimer = useRef(0);
  // A hand holds five cards at most. Shake the sixth instead of ignoring it.
  const onToggleCard = (id: string) => {
    if (!selectedIds.includes(id) && selectedIds.length >= 5) {
      setRefusedId(null);
      window.clearTimeout(refuseTimer.current);
      requestAnimationFrame(() => setRefusedId(id));
      refuseTimer.current = window.setTimeout(() => setRefusedId(null), 420);
      return;
    }
    toggleCard(id);
  };
  const isAnimating = casting !== null || discardingIds.length > 0;
  const sweep = useRef<{
    pointer: number;
    start: string;
    x: number;
    y: number;
    selecting: boolean;
    visited: Set<string>;
  } | null>(null);

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isAnimating || event.repeat || event.ctrlKey || event.altKey || event.metaKey ||
          document.querySelector('dialog[open]')) return;
      if (event.key === 'Escape') {
        if (handView === 'relics') setHandView('cards');
        else onClear();
      }
      if (handView === 'cards' && /^[1-8]$/.test(event.key)) {
        const card = hand[Number(event.key) - 1];
        if (card) onToggleCard(card.id);
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [hand, handView, isAnimating, onClear, onToggleCard]);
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

  // Automatically flip back to cards if casting starts
  useEffect(() => {
    if (casting && handView === 'relics') {
      setHandView('cards');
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
    let newCardIdx = 0;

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
        const delay = Math.round(newCardIdx * 55 * speedScale);
        newCardIdx++;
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
          event.target.closest('button, .smart-tip-wrap, .card-fan')) return;
      if (handView === 'relics') setHandView('cards');
      else onClear();
    }}>
      {/* Center Focal Point: Enemy Arena + Casting Stage */}
      <div className="battle-center">
        {enemyBanner}

        <div className="spell-stage">
          {casting ? (
            <div className={`stage-cards-wrap phase-${casting.phase}`}>
              <div className="stage-cards">
                {casting.playedCards.map((card, idx) => {
                  const isScoring = casting.scoringIds.includes(card.id);
                  const isPopping = casting.activeCardId === card.id;
                  const power = getCardBasePower(card.rank);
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
                      popBadge={isPopping ? `+${power}` : null}
                      disabled
                    />
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Live Rolling Score Calculation — smoothly fades out on Strike so Enemy hosts the single impact burst */}
          {casting && scoreDisplay ? (
            <div
              className={`stage-hand-name ${
                casting.phase === 'strike' || casting.phase === 'sweep' ? 'is-exiting' : ''
              }`}
            >
              {scoreDisplay.handName}
              {scoreDisplay.handLevel > 1 && <span className="stage-hand-level">Lv.{scoreDisplay.handLevel}</span>}
            </div>
          ) : null}

          {casting && scoreDisplay ? (
            <div
              className={`spell-equation is-casting phase-${casting.phase} ${
                casting.phase === 'strike' || casting.phase === 'sweep' ? 'is-exiting' : ''
              }`}
            >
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
        </div>
      </div>

      {/* Bottom Hand / Relics Flip-Fan + Centered Action Dock */}
      <div className="hand-section">
        <div
          className={`hand-name-whisper ${
            handView === 'cards' && preview && !casting ? 'is-visible' : ''
          }`}
        >
          {handView === 'cards' && preview && !casting
            ? preview.patternName
            : lastHandNameRef.current || '\u00A0'}
        </div>

        <div
          className={`fan-stage ${handView === 'relics' ? 'is-relics-view' : 'is-cards-view'} ${
            casting ? 'is-tucked' : ''
          }`}
        >
          {handView === 'cards' ? (
            <div key="cards-fan" className="card-fan is-flip-in" role="group" aria-label="Your Hand"
              onPointerDown={event => {
                if (isAnimating || !event.isPrimary || event.button !== 0) return;
                const start = (event.target as Element).closest<HTMLElement>('[data-card]')?.dataset.card;
                if (!start) return;
                sweep.current = {
                  pointer: event.pointerId, start, x: event.clientX, y: event.clientY,
                  selecting: !selectedIds.includes(start), visited: new Set(),
                };
              }}
              onPointerMove={event => {
                const drag = sweep.current;
                if (!drag || isAnimating || !event.buttons || drag.pointer !== event.pointerId) return;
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
                    event.currentTarget.setPointerCapture(event.pointerId);
                    onToggleCard(drag.start);
                    drag.visited.add(drag.start);
                  }
                  drag.visited.add(id);
                  if (drag.selecting !== selectedIds.includes(id)) onToggleCard(id);
                }
                drag.x = event.clientX;
                drag.y = event.clientY;
              }}
              onPointerUp={() => { sweep.current = null; }}
              onPointerCancel={() => { sweep.current = null; }}
            >
              {hand.map((card, idx) => {
                const center = (hand.length - 1) / 2;
                const offset = idx - center;
                const fanAngle = offset * 1.45;
                const fanLift = Math.abs(offset) * Math.abs(offset) * 1.1;
                const isSelected = selectedIds.includes(card.id);
                const isDiscarding = discardingIds.includes(card.id);
                const isHiddenSlot =
                  casting !== null && casting.playedCards.some((pc) => pc.id === card.id);

                return (
                  <PlayingCard
                    key={card.id}
                    card={card}
                    cardRef={(el) => {
                      if (el) handNodeMap.current.set(card.id, el);
                      else handNodeMap.current.delete(card.id);
                    }}
                    isSelected={isSelected}
                    isDiscarding={isDiscarding}
                    isRefused={refusedId === card.id}
                    isHiddenSlot={isHiddenSlot}
                    fanAngle={fanAngle}
                    fanLift={fanLift}
                    disabled={isAnimating}
                    onClick={() => onToggleCard(card.id)}
                  />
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
                    <SmartTooltip
                      key={relic.id}
                      content={
                        <>
                          <div className="relic-tooltip-head">
                            <strong>{relic.name}</strong>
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
                      <div
                        className={`relic-art-card is-fan-relic rarity-${relic.rarity}`}
                        style={
                          {
                            '--relic-accent': relic.accent,
                            '--fan-rot': `${fanAngle}deg`,
                            '--fan-y': `${fanLift}px`,
                          } as React.CSSProperties
                        }
                        tabIndex={0}
                      >
                        <div className="relic-art-inner">
                          <div className="relic-art-frame">
                            <RelicIcon name={relic.icon} size={36} />
                          </div>
                          <div className="relic-art-name">{relic.name}</div>
                        </div>
                      </div>
                    </SmartTooltip>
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
              <button
                type="button"
                className="sort-toggle"
                aria-label={viewAction}
                title={viewAction}
                disabled={isAnimating}
                onClick={cycleHandView}
              >
                {nextView === 'relics' ? <Backpack size={19} />
                  : nextView === 'element' ? <Shapes size={19} /> : <ArrowDown10 size={20} />}
              </button>
              {relics.length > 0 && <button
                type="button"
                className={`sort-seg-btn ${handView === 'relics' ? 'is-active' : ''}`}
                disabled={isAnimating}
                aria-pressed={handView === 'relics'}
                onClick={() => setHandView((v) => (v === 'relics' ? 'cards' : 'relics'))}
              >
                Curios
              </button>}
            </div>
          </div>

          <div className="dock-buttons">
            <div className="dock-action">
              <button
                type="button"
                className="arcade-btn is-play"
                aria-label={turnsLeft === 1 ? 'Play, final play' : `Play, ${turnsLeft} plays left`}
                disabled={isAnimating || handView !== 'cards' || selectedIds.length === 0}
                onClick={handlePlayClick}
              >
                Play
              </button>
              <ActionCount remaining={turnsLeft} total={TURNS_PER_FIGHT} />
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
                Discard
              </button>
              <ActionCount remaining={discardsLeft} total={discardsPerFight(enemy)} />
            </div>
          </div>

          <div className="dock-right" />
        </div>
      </div>
    </div>
  );
}
