import { bossMoves } from '../bossArt';
import { BossPainting } from './BossPainting';
import { swell, takeKept } from '../flight';
import { prefersReducedMotion, released } from '../motion';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import { ELEMENTS } from '../game/data';
import { DUEL_HEALTH } from '../game/events';
import { abilityOf, bloodMoon, isReeling, phaseBounds, phaseIndexOf, stageFloor, stageMarks, stagesOf, stagesRule, stageTop, GRIT, moveRule, RISE_SHARE, threatRule, THREATS } from '../game/threats';
import { bossRule } from '../game/rules';
import { affinityRates, TRAITS } from '../game/traits';
import type { ArcanaCard, ElementType, Enemy, HandKind, Relic, ThreatId } from '../game/types';
import { TraitSigil } from './TraitSigil';
import { ElementSvg } from './FantasyArt';
import { BossLyrics } from './BossLyrics';
import { AccusingFlame, BoxedCurio, CantorCall, DivingWyrm, DuelCard, FourBlades, HungryIdol, KnightRising, TailStrike, SerpentSkin, ToadBelly, BoatSeats, WickerFire, HearthFire, WingFalls } from './Ailments';
import { ElementScar } from './ElementScar';
import { reachOf } from '../climb';
import { haptic } from '../haptics';
import { throwSparks } from '../sparks';
import { crackAhead, shatter } from '../shatter';
import { Tooltip } from './Tooltip';
import { TooltipText } from './TooltipText';
import { RichEffectText, stripEffectMarkup } from './RichEffectText';

/** How long a hand's total takes to reach the opponent, at normal speed. */
export const STRIKE_FLIGHT_MS = 180;
/** The share of its health that makes a hit heavy, and how long a heavy one hangs. */
const HEAVY = 0.4;
const HELD_MS = 60;

/** How far a hit went past the health in front of it: nothing at an even kill, and all of it at eight times over. */
export const overkill = (damage: number, enemy: Enemy) =>
  Math.max(0, Math.min(1, Math.log2(Math.max(1, damage * stagesOf(enemy) / enemy.maxHp)) / 3));

/** A boss is heard and felt as it lands. */
function bossLands() {
  sfx.bossArrive();
  haptic.hit(1, false);
}
/** When a warned opponent shows what the Duelist's word was worth to it, and how long that stays, at normal speed. */
const WARY_MS = 640;
const WARY_READ_MS = 1500;

/** Reverse face of a boss card, briefly revealed as the card flips into its next phase. */
function BossCardBack() {
  return (
    <span className="monster-face is-back" aria-hidden="true">
      <svg className="boss-back-filigree" viewBox="-40 0 320 180" fill="none" preserveAspectRatio="xMidYMid slice">
        <rect x="-28" y="12" width="296" height="156" rx="10" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.5" />
        <rect x="-20" y="20" width="280" height="140" rx="6" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1" />
        <circle cx="120" cy="90" r="44" stroke="currentColor" strokeOpacity="0.38" strokeWidth="1.25" />
        <circle cx="120" cy="90" r="28" stroke="currentColor" strokeOpacity="0.24" strokeWidth="1" />
        <path d="M120 34L129 81L176 90L129 99L120 146L111 99L64 90L111 81Z" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeOpacity="0.72" strokeWidth="1.35" />
        <path d="M120 58L124.5 85.5L152 90L124.5 94.5L120 122L115.5 94.5L88 90L115.5 85.5Z" fill="currentColor" fillOpacity="0.35" />
        <circle cx="120" cy="90" r="5" fill="currentColor" fillOpacity="0.85" />
      </svg>
    </span>
  );
}

interface EnemyStageProps {
  enemy: Enemy;
  currentHp: number;
  casting: boolean;
  impactDamage: number | null;
  /** The share of its usual time the number stays, so a light hit is over quickly. */
  impactRest?: number;
  /** What stopped the hit short: Armored, or the end of a stage. */
  impactTag?: 'Armored' | 'Broken' | 'Stands firm' | null;
  /** The element the hit leaves its mark in, if most of the hand shared one. */
  impactElement?: ElementType | null;
  /** What the count on the felt has come to so far, which the opponent bristles at. */
  count?: number;
  damageFlashKey: number;
  screenShake: boolean;
  speedScale: number;
  /** The speed of the hit itself, which a hurried count shortens. */
  hitScale: number;
  vanquished: boolean;
  introKey: number;
  /** Plays spent, from 0 to 1 at the last one. */
  menace: number;
  /** What it did after the hand: health it restored, a threat it carried out, or both. */
  answer: { healed: number; deed: ThreatId | null; undone?: boolean; burned?: boolean; key: number } | null;
  /** What it will do after the next play. */
  threat?: ThreatId | null;
  /** A broken phase has put it off already, so the next won't. */
  overdue?: boolean;
  /** The share of its health it means to give itself back, or to lose if below nothing. */
  mending?: number;
  /** The last of its health bar would hold against the chosen cards. */
  holding?: boolean;
  /** The rank the Duelist has laid down, and whether the chosen cards beat it. */
  duel?: number;
  /** What is in the Mire Toad's belly, and whether the Wicker Sentinel burns. */
  swallowed?: ArcanaCard[];
  /** Who is out in the Ferryman's boat. */
  aboard?: ArcanaCard[];
  alight?: boolean;
  parried?: boolean;
  /** How close the Stone Angel stands, and whether the Tomb Knight has got back up. */
  steps?: number;
  risen?: boolean;
  /** The Hearth Stalker's coals are out. */
  doused?: boolean;
  /** The hand the Cantor calls, and whether the chosen cards make it. */
  called?: HandKind;
  heeded?: boolean;
  /** The element the Inquisitor accuses, and the Curio in the Archivist's box. */
  accused?: ElementType;
  boxed?: Relic;
  /** The Wyrm is under the sand. */
  under?: boolean;
  /** What the Idol wants, whether the chosen cards hold it, and whether it has been given. */
  wanted?: ElementType;
  pleased?: boolean;
  fed?: boolean;
  /** The Sentinel's blades, and those the chosen cards would leave her. */
  blades?: { held: ElementType[]; after: ElementType[] };
  /** Fifth Omen: resisted cards subtract twice as much. */
  bitterResistance?: boolean;
  omen?: number;
  /** What it will resist once staggered. */
  nextResistance?: ElementType;
  /** Whether the chosen cards strike the weakness or meet the resistance. */
  meets?: { weakness: boolean; resistance: boolean };
  /** Whether a boss's song shows its words. */
  lyrics?: boolean;
  /** Out of sight, to prepare the effects. It arrives without a sound. */
  rehearsing?: boolean;
  /** The last play is on the table. If it fails, this one stays in sight as the run ends. */
  lastStand?: boolean;
  onInspect: () => void;
}

export function EnemyStage({
  enemy,
  currentHp,
  casting,
  impactDamage,
  impactRest = 1,
  impactTag = null,
  impactElement = null,
  count = 0,
  damageFlashKey,
  screenShake,
  speedScale,
  hitScale,
  vanquished,
  introKey,
  menace,
  answer,
  threat = null,
  overdue = false,
  mending = 0,
  holding = false,
  duel,
  swallowed,
  aboard,
  alight = false,
  parried = false,
  steps = 0,
  risen = false,
  doused = false,
  called,
  heeded = false,
  accused,
  boxed,
  under = false,
  wanted,
  pleased = false,
  fed = false,
  blades,
  bitterResistance = false,
  omen = 0,
  nextResistance,
  meets,
  lyrics = false,
  rehearsing = false,
  lastStand = false,
  onInspect,
}: EnemyStageProps) {
  const stageRef = useRef<HTMLElement>(null);
  const flipperRef = useRef<HTMLSpanElement>(null);

  const totalPhases = stagesOf(enemy);
  const bossPhased = enemy.isBoss && totalPhases > 1;
  const actualPhase = bossPhased ? phaseIndexOf(enemy, currentHp) : 0;
  const [displayPhase, setDisplayPhase] = useState(actualPhase);
  /** The same, for the flip to read. It turns the card's face halfway through, which must not start it over. */
  const facing = useRef(actualPhase);
  const face = (phase: number) => {
    facing.current = phase;
    setDisplayPhase(phase);
  };
  const [flipping, setFlipping] = useState(false);
  /** A new bar is full as the card turns, and what was left of the blow bites into it as it lands. */
  const [unhurt, setUnhurt] = useState(false);

  // Reset displayed phase whenever a fresh opponent arrives.
  useEffect(() => {
    face(actualPhase);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enemy.id, introKey]);

  // Every opponent is dealt onto the table. A boss looms over it first, then drops into place.
  // One already seen in the shop sets out from its picture there, so it is plainly the same one.
  useLayoutEffect(() => {
    if (prefersReducedMotion()) return;
    // While it is larger than its place, its name would lie over the words beneath, so that is set down after it lands.
    const nameAfter = (ms: number) => released(stageRef.current?.querySelector('.enemy-intro')?.animate(
      [{ opacity: 0, translate: '0 -6px' }, { opacity: 1, translate: '0 0' }],
      { duration: 240 * speedScale, delay: ms * speedScale, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' }
    ));
    const seen = rehearsing ? null : takeKept(`foe-${enemy.id}`);
    const stage = stageRef.current?.getBoundingClientRect();
    const card = stageRef.current?.querySelector('.monster-card')?.getBoundingClientRect();
    if (seen && stage && card?.width) {
      const size = seen.width / card.width;
      const middle = (box: DOMRect): [number, number] => [box.left + box.width / 2, box.top + box.height / 2];
      const [sx, sy] = middle(stage);
      const [cx, cy] = middle(card);
      const [fx, fy] = middle(seen);
      const start = `translate(${fx - sx - size * (cx - sx)}px, ${fy - sy - size * (cy - sy)}px) scale(${size})`;
      const { isBoss } = enemy;
      const [length, lands] = isBoss ? [1000, 0.8] : [540, 0.76];
      // It swells no wider than the window, which it nearly fills on a phone.
      const loom = Math.min(isBoss ? 1.3 : 1.07, Math.max(1, (window.innerWidth - 8) / card.width));
      const crossing = released(stageRef.current!.animate(
        [
          { transform: start, zIndex: 40, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' },
          { transform: `translate(0, ${isBoss ? 0 : -10}px) scale(${loom})`, offset: isBoss ? 0.5 : 0.56, easing: 'cubic-bezier(0.6, 0, 0.9, 0.5)' },
          { transform: 'translate(0, 0) scale(0.985)', zIndex: 40, offset: lands, easing: 'ease-out' },
          { transform: 'none' },
        ],
        { duration: length * speedScale }
      ));
      const nameAnim = nameAfter(length * lands);
      const landing = window.setTimeout(() => (isBoss ? bossLands() : sfx.opponentArrive()), length * lands * speedScale);
      return () => {
        crossing.cancel();
        nameAnim?.cancel();
        window.clearTimeout(landing);
      };
    }
    if (!enemy.isBoss) {
      const arrival = released(stageRef.current?.animate(
        [
          { transform: 'translateY(-26px) scale(1.06)', opacity: 0, easing: 'cubic-bezier(0.5, 0, 0.8, 0.5)' },
          { transform: 'translateY(2px) scale(0.99)', opacity: 1, offset: 0.62, easing: 'ease-out' },
          { transform: 'none' },
        ],
        { duration: 440 * speedScale }
      ));
      const landing = window.setTimeout(() => !rehearsing && sfx.opponentArrive(), 265 * speedScale);
      return () => {
        arrival?.cancel();
        window.clearTimeout(landing);
      };
    }
    const nameAnim = nameAfter(800);
    const arrival = released(stageRef.current?.animate(
      [
        { transform: 'scale(1.55)', opacity: 0, easing: 'ease-out' },
        { transform: 'scale(1.4)', opacity: 1, offset: 0.4, easing: 'cubic-bezier(0.6, 0, 0.9, 0.5)' },
        { transform: 'scale(0.98)', offset: 0.8, easing: 'ease-out' },
        { transform: 'scale(1)' },
      ],
      { duration: 1000 * speedScale }
    ));
    const landing = window.setTimeout(() => !rehearsing && bossLands(), 800 * speedScale);
    return () => {
      arrival?.cancel();
      nameAnim?.cancel();
      window.clearTimeout(landing);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [introKey]);

  // The Duelist sent word ahead. It lands with the health it would have had, then gathers the rest where it can be seen.
  const warned = Boolean(enemy.wary) && currentHp >= enemy.maxHp && !rehearsing;
  const [gather, setGather] = useState<'due' | 'shown' | null>(warned ? 'due' : null);
  useLayoutEffect(() => {
    setGather(warned ? 'due' : null);
    if (!warned) return;
    const gathers = window.setTimeout(() => {
      setGather('shown');
      sfx.gather();
      haptic.hit(0.2, false);
      swell(stageRef.current?.querySelector('.monster-card'), 1.05);
    }, WARY_MS * speedScale);
    const done = window.setTimeout(() => setGather(null), (WARY_MS + WARY_READ_MS) * speedScale);
    return () => {
      window.clearTimeout(gathers);
      window.clearTimeout(done);
    };
    // It does this once, as it arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [introKey]);

  // A hand that doesn't finish it brings it a step closer.
  const lastMenace = useRef(menace);
  useEffect(() => {
    const closer = menace > lastMenace.current;
    lastMenace.current = menace;
    if (!closer || prefersReducedMotion()) return;
    released(stageRef.current?.animate(
      [
        { scale: '1' },
        { scale: '0.985', offset: 0.2, easing: 'cubic-bezier(0.5, 0, 0.8, 0.4)' },
        { scale: String(1.04 + 0.03 * menace), offset: 0.5, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        { scale: '1' },
      ],
      { duration: 620 * speedScale }
    ));
  }, [menace, speedScale]);

  // Ease into the centered scoring layout independently of the hit recoil.
  const previousTop = useRef<number | null>(null);
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const top = stage.getBoundingClientRect().top;
    const delta = (previousTop.current ?? top) - top;
    previousTop.current = top;
    if (!delta || prefersReducedMotion()) return;
    const movement = released(stage.animate(
      [{ translate: `0 ${delta}px` }, { translate: '0 0' }],
      { duration: 260 * speedScale, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    ));
    return () => movement.cancel();
  }, [casting, speedScale]);

  // The hand's total flies from the felt, lands here, holds long enough to read, and lifts away.
  const burstRef = useRef<HTMLDivElement>(null);
  const bounds = bossPhased ? phaseBounds(enemy, displayPhase) : { floor: 0, top: enemy.maxHp, max: enemy.maxHp };
  const phaseHp = bossPhased ? Math.max(0, Math.min(bounds.max, currentHp - bounds.floor)) : Math.max(0, currentHp);
  const damage = impactDamage?.toLocaleString();
  const hitWeight = impactDamage === null ? 0 : Math.min(1, impactDamage / bounds.max);
  useLayoutEffect(() => {
    const burst = burstRef.current;
    if (!burst || prefersReducedMotion()) return;
    const source = document.querySelector('[data-score-total]')?.getBoundingClientRect();
    const rest = burst.getBoundingClientRect();
    const dx = source ? source.left + source.width / 2 - (rest.left + rest.width / 2) : 0;
    const dy = source ? source.top + source.height / 2 - (rest.top + rest.height / 2) : 60;
    const total = STRIKE_FLIGHT_MS + 760 * impactRest;
    const land = STRIKE_FLIGHT_MS / total;
    burst.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(0.7)`, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
        { transform: 'translate(0, 0) scale(1.22)', offset: land, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        { transform: 'translate(0, 0) scale(1)', offset: land + 0.2 },
        { transform: 'translate(0, 0) scale(1)', opacity: 1, offset: 0.8, easing: 'ease-in' },
        { transform: 'translate(0, -18px) scale(1)', opacity: 0 },
      ],
      { duration: total * hitScale, fill: 'forwards' }
    );
    // Runs once as a number appears, and not as it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [impactDamage === null]);

  // It bristles as the count climbs. This follows the numbers on the felt and never its own health, so it says nothing about the outcome.
  const braceRef = useRef<HTMLSpanElement>(null);
  const shudder = useRef<Animation>(undefined);
  const tension = count > 0 ? reachOf(count) : 0;
  useEffect(() => {
    // One at a time: a fast count would cut the last one short, and the picture would jump.
    if (tension < 0.12 || impactDamage !== null || shudder.current || prefersReducedMotion()) return;
    const swell = 1 + 0.09 * tension;
    const shiver = 1.6 * tension;
    const shake = released(braceRef.current?.animate(
      [
        { transform: 'scale(1)', easing: 'ease-in-out' },
        { transform: `scale(${swell}) translateX(${-shiver}%)`, offset: 0.2, easing: 'ease-in-out' },
        { transform: `scale(${swell}) translateX(${shiver}%)`, offset: 0.4, easing: 'ease-in-out' },
        { transform: `scale(${swell}) translateX(${-shiver * 0.5}%)`, offset: 0.6, easing: 'ease-in-out' },
        { transform: 'scale(1)' },
      ],
      { duration: 300 * hitScale }
    ));
    if (!shake) return;
    shudder.current = shake;
    // Letting go of it is announced a frame late, when the next one may have begun.
    shake.onfinish = shake.oncancel = () => { if (shudder.current === shake) shudder.current = undefined; };
  }, [tension, impactDamage, hitScale]);

  // Recoil and flash without remounting the opponent, so the health bar glides across every hit.
  // Heavier hits throw it further.
  const flashRef = useRef<HTMLSpanElement>(null);
  const ringRef = useRef<HTMLSpanElement>(null);
  const scarRef = useRef<HTMLSpanElement>(null);
  const sparksRef = useRef<HTMLSpanElement>(null);
  const shardsRef = useRef<HTMLSpanElement>(null);
  const cracksRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => { cracksRef.current?.replaceChildren(); }, [enemy.id, introKey]);
  const over = impactDamage === null ? 0 : overkill(impactDamage, enemy);
  useEffect(() => {
    if (impactDamage === null) return;
    // What went past the end of a stage shows on the picture. A boss turns over instead.
    if (cracksRef.current && impactTag === 'Broken' && !enemy.isBoss && !vanquished) crackAhead(cracksRef.current, { art: enemy.art, over, pace: hitScale });
    if (prefersReducedMotion()) return;
    // A heavy hit hangs where it struck before anything gives. One that finishes has a longer hold of its own.
    const held = !vanquished && hitWeight >= HEAVY ? HELD_MS : 0;
    released(flashRef.current?.animate(
      vanquished
        ? [{ opacity: 0.75 }, { opacity: 0.6, offset: 0.25 }, { opacity: 0 }]
        : [{ opacity: 0.35 + hitWeight * 0.35 }, { opacity: 0.35 + hitWeight * 0.35, offset: held / (240 + held) }, { opacity: 0 }],
      { duration: (vanquished ? 380 : 240 + held) * hitScale, easing: 'ease-out' }
    ));
    // They outlast the recoil, so they are left to finish by themselves.
    if (vanquished && shardsRef.current) {
      const picture = braceRef.current?.firstElementChild ?? null;
      shatter(shardsRef.current, { art: enemy.art, picture, boss: enemy.isBoss, over, pace: hitScale });
    }
    if (sparksRef.current) throwSparks(sparksRef.current, { weight: hitWeight, element: impactElement, final: vanquished, pace: hitScale, held });
    // The element bites in with the blow and fades before the table moves on. A light hit leaves a faint mark.
    const bite = Math.min(1, 0.4 + hitWeight * 1.2);
    released(scarRef.current?.animate(
      [
        { opacity: 0, transform: 'scale(0.55)', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        { opacity: bite, transform: 'scale(1)', offset: 0.18, easing: 'linear' },
        { opacity: bite, transform: 'scale(1.02)', offset: 0.6, easing: 'ease-in' },
        { opacity: 0, transform: 'scale(1.05)' },
      ],
      { duration: 700 * impactRest * hitScale }
    ));
    if (vanquished) {
      // The finishing blow: the number punches, and a ring of light leaves the card.
      released(burstRef.current?.animate(
        [{ scale: '1' }, { scale: String(1.3 + 0.2 * over), offset: 0.25 }, { scale: '1' }],
        { duration: 420 * hitScale, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      ));
      released(ringRef.current?.animate(
        [{ transform: 'scale(1)', opacity: 0.9 }, { transform: `scale(${(enemy.isBoss ? 1.5 : 1.3) + 0.35 * over})`, opacity: 0 }],
        { duration: (enemy.isBoss ? 760 : 520) * hitScale, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      ));
    } else if (impactTag === 'Broken') {
      released(ringRef.current?.animate(
        [{ transform: 'scale(1)', opacity: 0.8 }, { transform: `scale(${1.18 + 0.22 * over})`, opacity: 0 }],
        { duration: 460 * hitScale, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      ));
    }
    if (!stageRef.current) return;
    // Only a heavy hit or the last one is felt through the whole table.
    const jolt = screenShake ? (vanquished ? (enemy.isBoss ? 7 : 5) + 7 * over : hitWeight >= HEAVY ? 1 + hitWeight * 3 + 4 * over : 0) : 0;
    if (jolt) {
      released(stageRef.current.closest('.felt-arena')?.animate(
        [
          { translate: '0 0' },
          { translate: `0 ${jolt}px`, offset: 0.2 },
          { translate: `0 ${-jolt * 0.5}px`, offset: 0.5 },
          { translate: '0 0' },
        ],
        { duration: 280 * hitScale, delay: held * hitScale, easing: 'ease-out' }
      ));
    }
    if (vanquished) {
      const blown = `translate(${-6 - 6 * over}px, ${-16 - 18 * over}px) scale(${0.95 - 0.04 * over}) rotate(${1.5 + 3 * over}deg)`;
      // Struck, it hangs for a moment at the far end of the blow before it gives way.
      const blow = released(stageRef.current.animate(
        [
          { transform: 'translate(0, 0) scale(1)' },
          { transform: blown, offset: 0.14 },
          { transform: blown, offset: 0.5 },
          { transform: 'translate(0, 0) scale(1)' },
        ],
        { duration: (enemy.isBoss ? 520 : 360) * hitScale, easing: 'ease-out' }
      ));
      return () => blow.cancel();
    }
    const k = 0.5 + hitWeight * 1.5 + over * 0.8;
    const struck = `translate(${-4 * k}px, ${-9 * k}px) scale(${1 - 0.02 * k})`;
    const at = (ms: number) => (ms + held) / (340 + held);
    const recoil = released(stageRef.current.animate(
      [
        { transform: 'translate(0, 0) scale(1)' },
        // It is thrown back faster when it is about to hang there.
        ...(held ? [{ transform: struck, offset: 25 / (340 + held) }] : []),
        { transform: struck, offset: at(61) },
        { transform: `translate(${5 * k}px, ${3 * k}px) scale(${1 + 0.01 * k})`, offset: at(153) },
        { transform: `translate(${-2 * k}px, 0) scale(1)`, offset: at(238) },
        { transform: 'translate(0, 0) scale(1)' },
      ],
      { duration: (340 + held) * hitScale, easing: 'ease-out' }
    ));
    return () => recoil.cancel();
    // Runs once for each hit, as it lands.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [damageFlashKey]);

  // When a boss phase bar empties, pause briefly at 0% then flip the boss card over into its awakened phase.
  useEffect(() => {
    if (!bossPhased || actualPhase === facing.current) return;
    if (actualPhase < facing.current || vanquished) {
      face(actualPhase);
      return;
    }
    if (prefersReducedMotion()) {
      if (!rehearsing) sfx.bossPhaseFlip();
      face(actualPhase);
      return;
    }
    let flipAnim: Animation | undefined;
    let swapTimer = 0;
    let landTimer = 0;
    let endTimer = 0;
    const startTimer = window.setTimeout(() => {
      if (!rehearsing) sfx.bossPhaseFlip();
      setFlipping(true);
      const dur = Math.round(760 * hitScale);
      flipAnim = released(flipperRef.current?.animate(
        [
          { transform: 'rotateY(0deg) scale(1) translateY(0)', easing: 'cubic-bezier(0.45, 0, 0.8, 0.5)' },
          { transform: 'rotateY(180deg) scale(1.08) translateY(-12px)', offset: 0.5, easing: 'cubic-bezier(0.2, 0.55, 0.3, 1)' },
          { transform: 'rotateY(360deg) scale(1) translateY(0)' },
        ],
        { duration: dur }
      ));
      swapTimer = window.setTimeout(() => {
        setUnhurt(true);
        face(actualPhase);
      }, Math.round(dur * 0.5));
      landTimer = window.setTimeout(() => {
        setUnhurt(false);
        if (!rehearsing) haptic.hit(0.4, false);
        released(ringRef.current?.animate(
          [{ transform: 'scale(1)', opacity: 0.9 }, { transform: 'scale(1.26)', opacity: 0 }],
          { duration: Math.round(520 * hitScale), easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        ));
      }, Math.round(dur * 0.92));
      endTimer = window.setTimeout(() => setFlipping(false), dur + 20);
    }, Math.round(340 * hitScale));
    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(swapTimer);
      window.clearTimeout(landTimer);
      window.clearTimeout(endTimer);
      flipAnim?.cancel();
      setFlipping(false);
      setUnhurt(false);
    };
    // Runs once for each phase broken, at the speed it began with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bossPhased, actualPhase, vanquished]);

  // Nearly beaten, it sags in its frame until the next hand is played. Only a hit that has landed can show it.
  const [seenHit, setSeenHit] = useState(damageFlashKey);
  if (!casting && seenHit !== damageFlashKey) setSeenHit(damageFlashKey);
  const reeling = !vanquished && (!casting || seenHit !== damageFlashKey) && isReeling(enemy, currentHp);

  const hpPct = unhurt ? 100 : gather === 'due' ? 100 / DUEL_HEALTH : Math.max(0, Math.min(100, (phaseHp / bounds.max) * 100));
  /** How much of the bar that comes to. It never heals past the stage it stands in. */
  const ahead = casting || vanquished ? 0 : mending < 0 ? Math.min(hpPct, -mending * 100)
    : (Math.min(mending * enemy.maxHp, stageTop(enemy, currentHp) - currentHp) / bounds.max) * 100;
  const weak = ELEMENTS[enemy.weakness];
  const resist = ELEMENTS[enemy.resistance];
  const rates = affinityRates(bitterResistance);
  const deedRule = threat && moveRule(threat, enemy, { overdue, holding });
  /** The stage it stands in, whose last part may hold. */
  const stand = phaseBounds(enemy, phaseIndexOf(enemy, currentHp));
  const ability = abilityOf(enemy.id)?.id;

  return (
    <section
      ref={stageRef}
      className={`enemy-card-stage ${enemy.isBoss ? 'is-boss' : ''} ${vanquished ? 'is-vanquished' : ''} ${reeling ? 'is-reeling' : ''}`}
      data-boss-phase={bossPhased ? displayPhase : undefined}
      data-struck={impactElement ?? undefined}
      data-keep={lastStand && !vanquished ? 'last-foe' : undefined}
      style={{ '--over': over, ...(impactElement && { '--struck': ELEMENTS[impactElement].color }) } as React.CSSProperties}
      aria-label={`Enemy: ${enemy.name}`}
    >
      <span ref={ringRef} className="monster-ring" aria-hidden="true" />
      <span ref={cracksRef} className="foe-shards foe-cracks" aria-hidden="true" />
      <span ref={shardsRef} className="foe-shards" aria-hidden="true" />
      <span ref={sparksRef} className="hit-sparks" data-element={impactElement ?? undefined} aria-hidden="true" />
      {/* The hit, as it lands */}
      {impactDamage !== null && (
        <div
          ref={burstRef}
          className={`enemy-impact ${impactTag ? 'is-stopped' : ''}`}
          style={{ '--hit': hitWeight, '--digits': damage?.length } as React.CSSProperties}
          aria-live="polite"
        >
          <span>{damage}</span>
          {impactTag && (
            <span className="enemy-impact-tag">
              {impactTag === 'Broken' ? (bloodMoon(enemy, omen) ? 'Staggered' : 'Staggered. +1 Discard') : impactTag}
            </span>
          )}
        </div>
      )}
      {gather === 'shown' && !answer && (
        <div className="enemy-impact-float is-heal" aria-live="polite"><span>+{Math.round(enemy.maxHp - enemy.maxHp / DUEL_HEALTH).toLocaleString()}</span></div>
      )}
      {answer && (
        <div key={`answer-${answer.key}`} className="enemy-impact-float is-heal" aria-live="polite">
          {answer.healed !== 0 && <span>{answer.healed > 0 ? '+' : '−'}{Math.abs(answer.healed).toLocaleString()}</span>}
          {answer.deed && <span className="enemy-deed">{answer.undone ? THREATS[answer.deed].undone : answer.burned ? 'Burned to ash' : THREATS[answer.deed].done}</span>}
        </div>
      )}

      {/* Full-art 4:3 landscape monster card (hover to quick-peek, click to inspect) */}
      <Tooltip
        preferred="right"
        triggerMode="hover"
        disabled={casting || vanquished}
        content={
          <TooltipText title={enemy.name}>
            <div className="curiosa-tooltip-health">
              {bossPhased && <span className="curiosa-tooltip-phase">Health bar {displayPhase + 1} of {totalPhases}</span>}
              <span>{Math.ceil(phaseHp).toLocaleString()} of {bounds.max.toLocaleString()} health</span>
            </div>
            <div className="curiosa-tooltip-chips">
              <span
                className="enemy-intro-chip is-weak"
                style={{ color: weak.color, borderColor: weak.border }}
              >
                <ElementSvg element={enemy.weakness} size={16} />
                <span>Weak to {weak.name}, the whole hand {rates.weak} per card</span>
              </span>
              <span className="enemy-intro-chip is-resist" style={{ color: resist.color }}>
                <ElementSvg element={enemy.resistance} size={16} />
                <span>Resists {resist.name}, the whole hand {rates.resist} per card</span>
              </span>
            </div>
            {(enemy.traits.length > 0 || threat || totalPhases > 1) && (
              <ul className="curiosa-tooltip-traits">
                {enemy.traits.map((t) => (
                  <li key={t} className="curiosa-tooltip-trait">
                    <strong>{TRAITS[t].name}</strong>
                    <span><RichEffectText text={TRAITS[t].rule(enemy)} /></span>
                  </li>
                ))}
                {enemy.isBoss && <li className="curiosa-tooltip-trait"><strong>Boss</strong><span>{bossRule(enemy, omen)}</span></li>}
                {totalPhases > 1 && <li className="curiosa-tooltip-trait"><strong>Stagger</strong><span>{stagesRule(enemy, omen, nextResistance)}</span></li>}
                {threat && <li className="curiosa-tooltip-trait"><strong>Next</strong><span><RichEffectText text={deedRule!} /></span></li>}
              </ul>
            )}
          </TooltipText>
        }
      >
        <button
          type="button"
          className="monster-card is-full-art"
          disabled={casting || vanquished}
          onClick={onInspect}
          aria-label={`Inspect ${enemy.name}${bossPhased ? `, Health bar ${displayPhase + 1} of ${totalPhases}` : ''}, ${Math.ceil(phaseHp).toLocaleString()} of ${bounds.max.toLocaleString()} health${enemy.traits.length ? `, ${enemy.traits.map((t) => TRAITS[t].name).join(', ')}` : ''}${threat ? `. ${stripEffectMarkup(threatRule(threat, enemy))}` : ''}`}
        >
          <span ref={flipperRef} className={`monster-flipper ${flipping ? 'is-flipping' : ''}`}>
            <span className="monster-face is-front">
              <span className="monster-art-window">
                <span className="monster-lean" style={{ '--menace': menace } as React.CSSProperties}>
                  <span ref={braceRef} className="monster-brace">
                    {bossMoves(enemy.id) ? <BossPainting boss={enemy.id} />
                      : ability === 'offer' ? <HungryIdol art={enemy.art} element={vanquished ? undefined : wanted} pleased={pleased} fed={fed} />
                      : ability === 'burrow' ? <DivingWyrm under={under} />
                      : ability === 'blades' && blades ? <FourBlades {...blades} />
                      : ability === 'bite' ? <SerpentSkin art={enemy.art} color={weak.color} />
                      : <img className="monster-full-art" src={enemy.art} alt="" decoding="sync" draggable={false} style={ability === 'creep' ? { scale: 1 + steps * 0.34, translate: `0 ${steps * 4}%`, transformOrigin: '50% 12%' } : undefined} data-near={ability === 'creep' || undefined} />}
                  </span>
                </span>
                {enemy.isBoss && displayPhase > 0 && !vanquished && (
                  <span className="monster-phase-aura" aria-hidden="true" />
                )}
                {ability === 'camouflage' && <span key={enemy.resistance} className="monster-camouflage" style={{ '--skin': resist.color } as React.CSSProperties} aria-hidden="true" />}
                {swallowed?.length && !vanquished ? <ToadBelly cards={swallowed} /> : null}
                {aboard?.length && !vanquished ? <BoatSeats cards={aboard} /> : null}
                {alight && !vanquished && <WickerFire />}
                {ability === 'stoke' && !vanquished && <HearthFire fed={answer?.deed === 'stoke' ? answer.key : undefined} out={doused} />}
                {ability === 'rise' && currentHp === 0 && !vanquished && <span className="knight-fallen" aria-hidden="true" />}
                {(risen || answer?.deed === 'rise') && !vanquished && <KnightRising />}
                {called && !vanquished && <CantorCall key={`${called}-${currentHp}`} hand={called} heeded={heeded} />}
                {accused && !vanquished && <AccusingFlame key={accused} element={accused} />}
                {boxed && !vanquished && <BoxedCurio relic={boxed} />}
                {answer?.deed === 'crumble' && !vanquished && <WingFalls key={answer.key} />}
                {answer?.deed === 'sting' && !vanquished && <TailStrike key={answer.key} />}
                {duel && !vanquished && <DuelCard key={`duel-${currentHp}`} rank={duel} beaten={parried} />}
                <span className="monster-pall" aria-hidden="true" />
                {lyrics && enemy.isBoss && !vanquished && <BossLyrics key={enemy.id} bossId={enemy.id} />}
                <span ref={flashRef} className="monster-flash" aria-hidden="true" />
                <span ref={scarRef} className="monster-scar" aria-hidden="true">{impactElement && <ElementScar element={impactElement} />}</span>
              </span>
              <span className="monster-embedded-hp" aria-hidden="true">
                <span className="hp-trail" style={{ transform: `scaleX(${hpPct / 100})` }} />
                <span className="hud-hp-fill" style={{ transform: `scaleX(${hpPct / 100})` }} />
                {/* What it will give itself, or what will burn away, already on the bar. */}
                {ahead > 0 && <span className={`hp-ahead ${mending < 0 ? 'is-loss' : ''}`} style={{ left: `${mending < 0 ? hpPct - ahead : hpPct}%`, width: `${ahead}%` }} />}
                {threat === 'rise' && !risen && <span className="hp-ahead is-reserve" style={{ left: 0, width: `${RISE_SHARE * 100}%` }} />}
                {holding && !vanquished && <span className="hp-ahead is-reserve" style={{ left: `${((stand.floor - bounds.floor) / bounds.max) * 100}%`, width: `${((GRIT * stand.max) / bounds.max) * 100}%` }} />}
                {!enemy.isBoss && stageMarks(enemy).map((mark) => (
                  <span key={mark} className={`hp-notch ${currentHp <= mark ? 'is-broken' : ''}`} style={{ left: `${(mark / enemy.maxHp) * 100}%` }} />
                ))}
              </span>
            </span>
            {enemy.isBoss && flipping && <BossCardBack />}
          </span>
        </button>
      </Tooltip>

      <div className={`enemy-intro ${casting ? '' : 'is-visible'}`} aria-hidden={casting}>
        <div className="enemy-intro-name">
          <span>{enemy.name}</span>
          {bossPhased && (
            <span className="boss-phase-pips" aria-label={`Health bar ${displayPhase + 1} of ${totalPhases}`}>
              {Array.from({ length: totalPhases }, (_, i) => (
                <span
                  key={i}
                  className={`boss-phase-pip ${i < displayPhase ? 'is-spent' : i === displayPhase ? 'is-active' : ''}`}
                  aria-hidden="true"
                />
              ))}
            </span>
          )}
        </div>
        <div className="enemy-intro-affinities">
          <span
            key={`weak-${enemy.weakness}`}
            className={`enemy-intro-chip is-weak ${meets?.weakness ? 'is-met' : ''}`}
            style={{ color: weak.color }}
            title={`Weak to ${weak.name} (${rates.weak})`}
            aria-label={`Weak to ${weak.name}, ${rates.weak}`}
          >
            <ElementSvg element={enemy.weakness} size={17} />
            <span>Weak to {weak.name}</span>
          </span>
          <span
            key={`resist-${enemy.resistance}`}
            className={`enemy-intro-chip is-resist ${meets?.resistance ? 'is-met' : ''}`}
            style={{ color: resist.color }}
            title={`Resists ${resist.name} (${rates.resist})${nextResistance ? `, then ${ELEMENTS[nextResistance].name} once Staggered` : ''}`}
            aria-label={`Resists ${resist.name}, ${rates.resist}${nextResistance ? `, then ${ELEMENTS[nextResistance].name} once Staggered` : ''}`}
          >
            <ElementSvg element={enemy.resistance} size={17} />
            <span>Resists {resist.name}</span>
            {stageFloor(enemy, currentHp) > 0 && (
              <span className={`resist-next ${nextResistance ? '' : 'is-open'}`} style={{ color: nextResistance && ELEMENTS[nextResistance].color }} aria-hidden="true">
                <svg width="7" height="11" viewBox="0 0 7 11" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="m1.5 1.5 4 4-4 4" /></svg>
                <ElementSvg element={nextResistance ?? enemy.resistance} size={16} />
              </span>
            )}
          </span>
          {enemy.traits.length > 0 && (
            <span className="enemy-intro-traits">
              {enemy.traits.map((t) => (
                <Tooltip key={t} preferred="bottom" triggerMode="hover" disabled={casting} content={<TooltipText title={TRAITS[t].name} rule={TRAITS[t].rule(enemy)} />}>
                  <button type="button" className="enemy-intro-chip is-trait" disabled={casting} onClick={onInspect}>
                    <TraitSigil id={t} />
                    <span>{TRAITS[t].name}</span>
                  </button>
                </Tooltip>
              ))}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
