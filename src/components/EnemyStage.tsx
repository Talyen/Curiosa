import { bossMoves } from '../bossArt';
import { BossPainting } from './BossPainting';
import { takeKept } from '../flight';
import { prefersReducedMotion, released } from '../motion';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import { ELEMENTS } from '../game/data';
import { abilityOf, bloodMoon, isReeling, phaseBounds, phaseIndexOf, stageFloor, stageMarks, stagesOf, stagesRule, OVERDUE, threatRule, THREATS } from '../game/threats';
import { affinityRates, TRAITS } from '../game/traits';
import type { ArcanaCard, ElementType, Enemy, HandKind, Relic, ThreatId } from '../game/types';
import { TraitSigil } from './TraitSigil';
import { ElementSvg } from './FantasyArt';
import { BossLyrics } from './BossLyrics';
import { AccusingFlame, BoxedCurio, CantorCall, DivingWyrm, DuelCard, FourBlades, HungryIdol, KnightRising, TailStrike, SerpentSkin, ToadBelly, WickerFire, HearthFire, WingFalls } from './Ailments';
import { ElementScar } from './ElementScar';
import { reachOf } from '../climb';
import { throwSparks } from '../sparks';
import { crackAhead, shatter } from '../shatter';
import { Settle } from './Settle';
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

/** Engraved sigil stamped inside the enemy's wax omen seal. */
export function ThreatSigil({ id }: { id: ThreatId | 'braced' }) {
  return (
    <svg className="omen-sigil" viewBox="0 0 20 20" width={15} height={15} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {id === 'snatch' && (
        <>
          <path d="M4.5 14.5c2.2-1.5 3.6-4.2 3.8-8.2" />
          <path d="M8.8 15.5c2.1-1.6 3.7-4.4 4.1-8.8" />
          <path d="M13.2 14.2c1.4-1.3 2.3-3.4 2.6-6.2" />
        </>
      )}
      {id === 'steal' && (
        <>
          <circle cx="10" cy="10" r="6.2" />
          <path d="M10 6.4v7.2M12.2 8.2c0-.9-1-1.4-2.2-1.4s-2.2.5-2.2 1.4 1 1.4 2.2 1.6 2.2.7 2.2 1.6-1 1.4-2.2 1.4-2.2-.5-2.2-1.4" />
        </>
      )}
      {id === 'sap' && (
        <>
          <rect x="4.5" y="3.5" width="11" height="13" rx="1.6" />
          <path d="M7.5 12.5l5-5M7.5 7.5l5 5" />
        </>
      )}
      {(id === 'brace' || id === 'braced') && (
        <>
          <path d="M10 3.2L15.8 5.6v4.6c0 3.5-2.4 5.7-5.8 6.8-3.4-1.1-5.8-3.3-5.8-6.8V5.6L10 3.2z" />
          <path d="M10 6.5v6.8" />
        </>
      )}
      {id === 'mend' && (
        <>
          <path d="M10 3.4c2.8 3.6 4.8 6.2 4.8 8.6a4.8 4.8 0 0 1-9.6 0c0-2.4 2-5 4.8-8.6z" />
          <path d="M10 9.6v4.2M7.9 11.7h4.2" />
        </>
      )}
      {id === 'hush' && (
        <>
          <path d="M2.8 10c1.9-3.1 4.4-4.6 7.2-4.6s5.3 1.5 7.2 4.6c-1.9 3.1-4.4 4.6-7.2 4.6S4.7 13.1 2.8 10z" />
          <circle cx="10" cy="10" r="2.2" />
          <path d="M4.2 15.8L15.8 4.2" />
        </>
      )}
      {id === 'root' && (
        <>
          <path d="M10 3v5.5" />
          <path d="M10 8.5c0 3.4-1.2 5.2-5.2 7.8" />
          <path d="M10 8.5c0 3.4 1.2 5.2 5.2 7.8" />
          <path d="M10 8.5v8.3M7.6 13.2l-3.4-.6M12.4 13.2l3.4-.6" />
        </>
      )}
      {id === 'heat' && (
        <path d="M10 2.8c.6 3 4.8 4.8 4.8 9a4.8 4.8 0 0 1-9.6 0c0-2 1-3.3 2.2-4.4.2 1.5.9 2.2 1.6 2.5C8.7 7.2 8.9 4.8 10 2.8z" />
      )}
      {id === 'thirst' && (
        <>
          <path d="M5 3.5h10l-1 4.6a4 4 0 0 1-8 0z" />
          <path d="M10 12v4.5M6.8 16.5h6.4" />
        </>
      )}
      {id === 'freeze' && (
        <path d="M10 2.8v14.4M3.8 6.4l12.4 7.2M16.2 6.4L3.8 13.6M7.9 3.9L10 6l2.1-2.1M7.9 16.1L10 14l2.1 2.1" />
      )}
      {id === 'maul' && (
        <>
          <path d="M5.2 13.2c0-2.6 2.2-4.4 4.8-4.4s4.8 1.8 4.8 4.4c0 2.2-2 3.3-4.8 3.3s-4.8-1.1-4.8-3.3z" />
          <path d="M4 8.6V7.2M8 5.6V3.8M12 5.6V3.8M16 8.6V7.2" />
        </>
      )}
      {id === 'purify' && (
        <>
          <circle cx="10" cy="10" r="3.2" />
          <path d="M10 2.8v2M10 15.2v2M2.8 10h2M15.2 10h2M4.9 4.9l1.4 1.4M13.7 13.7l1.4 1.4M15.1 4.9l-1.4 1.4M6.3 13.7l-1.4 1.4" />
        </>
      )}
      {id === 'hook' && <path d="M10 2.5v7.5M10 10v2.2a3.6 3.6 0 1 1-5.6-3M4.4 9.2l-.4 3.2M4.4 9.2l2.7 1.4" />}
      {id === 'smother' && <path d="M3 13.5c2.2-2.4 4.2 1.8 7 0s4.2-1.4 7 0M4 9.5c2-2.2 3.8 1.6 6 0s3.8-1.3 6 0M6 5.5c1.4-1.6 2.6 1.2 4 0s2.6-1 4 0" />}
      {id === 'ignite' && <path d="M6 16.5c-2.6-3.6.6-6 .4-9 1.7.9 2.2 2.3 2.2 3.5 1.6-1.8 2-4.4 1.2-7.5 3.8 2 6.2 8.6 4 13" />}
      {id === 'cage' && <path d="M4 16.5V9a6 6 0 0 1 12 0v7.5zM8 16.5V4M12 16.5V4M10 3V1.5" />}
      {id === 'web' && <path d="M10 2.5v15M2.5 10h15M4.7 4.7l10.6 10.6M15.3 4.7L4.7 15.3M10 6l2.8 1.2L14 10l-1.2 2.8L10 14l-2.8-1.2L6 10l1.2-2.8z" />}
      {id === 'ice' && <path d="M10 2.5v15M3.5 6.25l13 7.5M16.5 6.25l-13 7.5M7.8 3.8L10 6l2.2-2.2M7.8 16.2L10 14l2.2 2.2" />}
      {id === 'camouflage' && <path d="M3 11.5c2-5 12-5 14 0-2 5-12 5-14 0zM10 8.5v6M5.5 5.5L4 3.5M14.5 5.5L16 3.5" />}
      {id === 'duel' && <path d="M4 3.5l10.5 10.5M16 3.5L5.5 14M12.5 16l4-4M7.5 16l-4-4" />}
      {id === 'tangle' && <path d="M4 8.5a6 5.5 0 0 1 12 0zM6 8.5c-2 3 2 4 0 8.5M10 8.5c-2 3 2 5 0 9M14 8.5c-2 3 2 4 0 8.5" />}
      {id === 'snow' && <path d="M10 6.5v11M10 9C8 3.5 3 3.5 2.5 6c0 4 4 5.5 7.5 5M10 9c2-5.5 7-5.5 7.5-3 0 4-4 5.5-7.5 5" />}
      {id === 'gale' && <path d="M2.5 8h9.5a2.5 2.5 0 1 0-2.3-3.5M2.5 11.5h12.5a2.5 2.5 0 1 1-2.3 3.5M2.5 15h6" />}
      {id === 'spores' && <path d="M3 10.5c0-9 14-9 14 0zM8.2 10.5L7.5 17h5l-.7-6.5M7 7.2h.1M11 6h.1M13.5 8.3h.1" />}
      {id === 'spear' && <path d="M3.5 6.5a3.5 3.5 0 0 1 6.5 1.5L17 11l-7.5.5C8.5 14 6.5 16 4 17M6.8 6.8h.1" />}
      {id === 'regrow' && <path d="M10 17.5V8M10 12c-4 0-5.5-2-5.5-5C8 7 10 9 10 12zM10 9.5c0-3.5 2-5.5 5.5-6 .3 3.5-1.5 6-5.5 6z" />}
      {id === 'smolder' && <path d="M10 2.8c.6 3 4.8 4.8 4.8 9a4.8 4.8 0 0 1-9.6 0c0-2 1-3.3 2.2-4.4.2 1.5.9 2.2 1.6 2.5C8.7 7.2 8.9 4.8 10 2.8z" />}
      {id === 'gulp' && <path d="M2.5 11c2.5 1.5 12.5 1.5 15 0-.5 4-3.5 6-7.5 6s-7-2-7.5-6zM3.5 8.5a2.5 2.5 0 0 1 5 0M11.5 8.5a2.5 2.5 0 0 1 5 0" />}
      {id === 'gnaw' && <path d="M7.5 9.5C4 8 3.5 4.5 6 2.5c-.3 2.5 1 3.5 2.5 4M12.5 9.5c3.5-1.5 4-5 1.5-7 .3 2.5-1 3.5-2.5 4M6 13.5a4 4 0 0 1 8 0c0 2.5-1.5 4-4 4s-4-1.5-4-4zM10 9.5v8" />}
      {id === 'fog' && <path d="M3 6.5c2.3-2 4.7 2 7 0s4.7 2 7 0M3 10.5c2.3-2 4.7 2 7 0s4.7 2 7 0M3 14.5c2.3-2 4.7 2 7 0s4.7 2 7 0" />}
      {id === 'shed' && <path d="M4 15.5c4 2.5 12 1.5 12-1.5s-11-1.5-11-5 9-4.5 9-1M14 8.5l-1.5-2.5M14 8.5l2-2" />}
      {id === 'creep' && <path d="M10 6.6a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM7.8 17.2L10 9l2.2 8.2zM8.8 10.2C5 10.6 2.6 8 2.3 4.8 5 5.2 8 6.8 9.2 9.2M11.2 10.2c3.8.4 6.2-2.2 6.5-5.4C15 5.2 12 6.8 10.8 9.2" />}
      {id === 'wed' && <path d="M10 8.5C7 4 3 4.5 3 7.2S7.5 11 10 8.5c2.5 2.5 7 1.4 7-1.3S13 4 10 8.5zM9.5 9.5L6.5 16.5M10.5 9.5l3 7" />}
      {id === 'snuff' && <path d="M10 6v9.5M10 8.5C7 3.5 2.5 3.5 2.5 6c0 3 3.5 4.5 7.5 4M10 8.5c3-5 7.5-5 7.5-2.5 0 3-3.5 4.5-7.5 4M10 11c-3.5 0-5 1.5-4.5 3.5S9 15.5 10 12.5M10 11c3.5 0 5 1.5 4.5 3.5S11 15.5 10 12.5" />}
      {id === 'rise' && <path d="M10 17V7M5.5 11L10 6.5l4.5 4.5M4 3h12" />}
      {id === 'hunt' && <path d="M3.5 4l3 2.2c2.2-.9 4.8-.9 7 0l3-2.2v6.5a6.5 6.5 0 0 1-13 0zM7.2 10h.1M12.8 10h.1M10 12v1.5" />}
      {id === 'saw' && <path d="M2.5 6.5h15v4l-1.9 2.5-1.9-2.5-1.9 2.5-1.9-2.5-1.9 2.5-1.9-2.5-1.9 2.5-1.9-2.5z" />}
      {id === 'aim' && <path d="M10 15.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM10 2v4.5M10 13.5V18M2 10h4.5M13.5 10H18" />}
      {id === 'fetch' && <path d="M7 11.5l4.5-4.5c-1-2 1-4 2.7-2.7.2.9.6 1.3 1.5 1.5 1.3 1.7-.7 3.7-2.7 2.7L8.5 13c1 2-1 4-2.7 2.7-.2-.9-.6-1.3-1.5-1.5C3 12.5 5 10.5 7 11.5z" />}
      {id === 'stoke' && <path d="M4 17V8.5L10 3l6 5.5V17zM10 8.5c.4 1.6 2.6 2.4 2.6 4.3a2.6 2.6 0 0 1-5.2 0c0-1.7 1.8-2.3 2.6-4.3z" />}
      {id === 'net' && <path d="M2.5 4.5c5 2.5 10 2.5 15 0M4 5.5l9 11M8.5 6.3l6.5 7M16 5.5l-9 11M11.5 6.3l-6.5 7M7 16.5h6" />}
      {id === 'lock' && <path d="M4.5 9h11v7.5h-11zM6.5 9V6.5a3.5 3.5 0 0 1 7 0V9M10 12v1.8" />}
      {id === 'brand' && <path d="M10 2.5v7M5 9.5h10v3H5zM6.5 15.5v1.5M10 15.5v1.5M13.5 15.5v1.5" />}
      {id === 'call' && <path d="M10 2.5v1.7M4 14.5c1.8-1.6 1.6-3.4 1.9-5.6a4.1 4.1 0 0 1 8.2 0c.3 2.2.1 4 1.9 5.6zM8.4 17a1.8 1.8 0 0 0 3.2 0" />}
      {id === 'tithe' && <path d="M10 9.5a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8zM2.5 12.5c3-.8 4.5 1.5 7 1.5h2.5M2.5 16.5c5 1.5 9.5 1 15-3.5-1.3-1.2-2.8-.6-5.5 1" />}
      {id === 'accuse' && <path d="M10 17c-2-1.6-4.5-2-7.5-1.7V8.5c3-.3 5.5.1 7.5 1.7 2-1.6 4.5-2 7.5-1.7v6.8c-3-.3-5.5.1-7.5 1.7zM10 10v7M10 7.5c-2.2-1.4-1-3 .2-5 1.6 2 2.4 3.4-.2 5z" />}
      {id === 'stain' && <path d="M10 17.2a7.2 7.2 0 1 0 0-14.4 7.2 7.2 0 0 0 0 14.4zM10 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4zM10 2.8v5M10 12.2v5M2.8 10h5M12.2 10h5" />}
      {id === 'lend' && <path d="M3 10.5h14v6H3zM3.6 7.5C3.8 4.6 5.5 3 8 3h4c2.5 0 4.2 1.6 4.4 4.5zM10 9.5v3" />}
      {id === 'crumble' && <path d="M8.5 2.5l5 1.5 1 4.5-4.5 1.5-3-3zM3 12.5l4-1 2.5 3-2 2.8H3.5zM12 13l4-.5 1.5 3-2 2H12z" />}
      {id === 'burrow' && <path d="M2.5 15.5c3 0 4-4.5 7.5-4.5s4.5 4.5 7.5 4.5M10 2.5v5M7.5 5.2L10 7.7l2.5-2.5" />}
      {id === 'offer' && <path d="M3 12c.8 3 3.5 4.7 7 4.7s6.2-1.7 7-4.7zM10 9.5c-2.6-1.7-1.3-3.6.2-6.5 1.9 2.5 2.9 4.6-.2 6.5z" />}
      {id === 'sting' && <path d="M5 16.5c5 .8 9.5-1.5 9.5-6.5 0-3.5-2-5.5-4.7-5.5-2.3 0-3.8 1.5-3.8 3.3 0 1.5 1 2.5 2.3 2.5M8.3 10.3L5 12.5" />}
      {id === 'blades' && <path d="M3.5 3c1 5 4.5 9 9.5 11M11 16l4-4M14 14.5l2.5 2.5M16.5 3c-1 5-4.5 9-9.5 11M9 16l-4-4M6 14.5L3.5 17" />}
      {id === 'gaze' && <path d="M2.5 10C5 6.2 7.3 4.8 10 4.8S15 6.2 17.5 10C15 13.8 12.7 15.2 10 15.2S5 13.8 2.5 10zM10 7c-1.4 1.9-1.4 4.1 0 6 1.4-1.9 1.4-4.1 0-6z" />}
      {id === 'bloom' && <path d="M10 9.5C7 7 7.5 3.5 10 2.5c2.5 1 3 4.5 0 7zM10 9.5c-3.5 1-6-.5-6.5-3.3M10 9.5c3.5 1 6-.5 6.5-3.3M10 9.5v4M10 13.5c-1.5 0-3 1.2-3.5 3.5M10 13.5c1.5 0 3 1.2 3.5 3.5" />}
      {id === 'petrify' && (
        <>
          <polygon points="10,2.8 15.8,6.6 14.4,15.8 5.6,15.8 4.2,6.6" />
          <path d="M10 2.8l-1.4 5.4 3.2 2.4-1.8 5.2" />
        </>
      )}
    </svg>
  );
}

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
  impactTag?: 'Armored' | 'Broken' | null;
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
  /** What it will do after the next play, and whether it is braced against that play. */
  threat?: ThreatId | null;
  /** A broken phase has put it off already, so the next won't. */
  overdue?: boolean;
  braced?: boolean;
  /** The rank the Duelist has laid down, and whether the chosen cards beat it. */
  duel?: number;
  /** What is in the Mire Toad's belly, and whether the Wicker Sentinel burns. */
  swallowed?: ArcanaCard[];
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
  braced = false,
  duel,
  swallowed,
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
      nameAfter(length * lands);
      const landing = window.setTimeout(() => (isBoss ? sfx.bossArrive() : sfx.opponentArrive()), length * lands * speedScale);
      return () => {
        crossing.cancel();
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
    nameAfter(800);
    const arrival = released(stageRef.current?.animate(
      [
        { transform: 'scale(1.55)', opacity: 0, easing: 'ease-out' },
        { transform: 'scale(1.4)', opacity: 1, offset: 0.4, easing: 'cubic-bezier(0.6, 0, 0.9, 0.5)' },
        { transform: 'scale(0.98)', offset: 0.8, easing: 'ease-out' },
        { transform: 'scale(1)' },
      ],
      { duration: 1000 * speedScale }
    ));
    const landing = window.setTimeout(() => !rehearsing && sfx.bossArrive(), 800 * speedScale);
    return () => {
      arrival?.cancel();
      window.clearTimeout(landing);
    };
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

  const hpPct = unhurt ? 100 : Math.max(0, Math.min(100, (phaseHp / bounds.max) * 100));
  const weak = ELEMENTS[enemy.weakness];
  const resist = ELEMENTS[enemy.resistance];
  const rates = affinityRates(bitterResistance);
  // A normal enemy's move is crossed out as its stage breaks. A boss's darkens and stays, and the next break won't hold it.
  // One the hand itself set off is on its way whatever breaks, so it shows neither.
  const provoked = Boolean(threat && THREATS[threat].answers);
  const putOff = casting && impactTag === 'Broken' && enemy.isBoss && !provoked && !bloodMoon(enemy, omen);
  const deedRule = threat && `${threatRule(threat, enemy)}${overdue ? `\n${OVERDUE}` : ''}`;
  const ability = abilityOf(enemy.id)?.id;
  const showOmen = casting ? Boolean(threat && impactTag === 'Broken' && !overdue && !provoked) : Boolean(threat || braced);

  return (
    <section
      ref={stageRef}
      className={`enemy-card-stage ${enemy.isBoss ? 'is-boss' : ''} ${vanquished ? 'is-vanquished' : ''} ${braced && !casting ? 'is-braced' : ''} ${reeling ? 'is-reeling' : ''}`}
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
      {answer && (
        <div key={`answer-${answer.key}`} className="enemy-impact-float is-heal" aria-live="polite">
          {answer.healed !== 0 && <span>{answer.healed > 0 ? '+' : '−'}{Math.abs(answer.healed).toLocaleString()}</span>}
          {answer.deed && answer.deed !== 'mend' && <span className="enemy-deed">{answer.undone ? THREATS[answer.deed].undone : answer.burned ? 'Burned to ash' : THREATS[answer.deed].done}</span>}
        </div>
      )}

      {/* Thematic wax-sealed omen crest perched on the top frame edge, keeping the portrait unobstructed */}
      <Settle host={stageRef} things=".monster-omen-bar" />
      {showOmen && (
        <div className="monster-omen-bar" data-stopped={(casting && !putOff) || undefined}>
          {threat && (
            <Tooltip
              preferred="top"
              triggerMode="hover"
              disabled={casting || vanquished}
              content={
                <TooltipText title={`Next: ${THREATS[threat].short}`} rule={deedRule!} />
              }
            >
              <button
                type="button"
                key={threat}
                className={`monster-omen-seal ${overdue || putOff ? 'is-overdue' : ''}`}
                disabled={casting || vanquished}
                onClick={onInspect}
                aria-label={`Next enemy move: ${THREATS[threat].short}. ${stripEffectMarkup(deedRule!)}`}
              >
                <span className="omen-wax" aria-hidden="true">
                  <ThreatSigil id={threat} />
                </span>
                <span className="omen-label">{THREATS[threat].short}</span>
              </button>
            </Tooltip>
          )}
          {braced && !casting && (
            <Tooltip
              preferred="top"
              triggerMode="hover"
              disabled={vanquished}
              content={
                <TooltipText title="Braced" rule="This play deals 25% less damage." />
              }
            >
              <button
                type="button"
                className="monster-omen-seal is-braced"
                disabled={vanquished}
                onClick={onInspect}
                aria-label="Braced. This play deals 25% less damage."
              >
                <span className="omen-wax" aria-hidden="true">
                  <ThreatSigil id="braced" />
                </span>
                <span className="omen-label">Braced 25%</span>
              </button>
            </Tooltip>
          )}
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
                <span>Weak to {weak.name}, {rates.weak}</span>
              </span>
              <span className="enemy-intro-chip is-resist" style={{ color: resist.color }}>
                <ElementSvg element={enemy.resistance} size={16} />
                <span>Resists {resist.name}, {rates.resist}</span>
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
          aria-label={`Inspect ${enemy.name}${bossPhased ? `, Health bar ${displayPhase + 1} of ${totalPhases}` : ''}, ${Math.ceil(phaseHp).toLocaleString()} of ${bounds.max.toLocaleString()} health${enemy.traits.length ? `, ${enemy.traits.map((t) => TRAITS[t].name).join(', ')}` : ''}${threat ? `. ${stripEffectMarkup(threatRule(threat, enemy))}` : ''}${braced ? '. This play deals 25% less' : ''}`}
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
                      : ability === 'shed' ? <SerpentSkin art={enemy.art} color={weak.color} />
                      : <img className="monster-full-art" src={enemy.art} alt="" decoding="sync" draggable={false} style={ability === 'creep' ? { scale: 1 + steps * 0.34, translate: `0 ${steps * 4}%`, transformOrigin: '50% 12%' } : undefined} data-near={ability === 'creep' || undefined} />}
                  </span>
                </span>
                {enemy.isBoss && displayPhase > 0 && !vanquished && (
                  <span className="monster-phase-aura" aria-hidden="true" />
                )}
                {ability === 'camouflage' && <span key={enemy.resistance} className="monster-camouflage" style={{ '--skin': resist.color } as React.CSSProperties} aria-hidden="true" />}
                {swallowed?.length && !vanquished ? <ToadBelly cards={swallowed} /> : null}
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
