import { type ReactNode, useId } from 'react';
import type { CharterId } from '../game/types';

const CARD = 'M-7 -10h14a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2h-14a2 2 0 0 1-2-2v-16a2 2 0 0 1 2-2z';

/** What each Charter grants, engraved in the middle of its deed. Drawn around 0,0 within 40 units. */
const EMBLEMS: Record<CharterId, ReactNode> = {
  'extra-hand': <>
    <path d={CARD} transform="translate(-10 2) rotate(-20)" />
    <path d={CARD} transform="translate(10 2) rotate(20)" />
    <path d={CARD} transform="translate(0 -2)" />
    <path d="M0 -6l3 4-3 4-3-4z" fill="currentColor" />
  </>,
  'extra-satchel': <>
    <path d="M-14 -4h28l-2 17h-24z" />
    <path d="M-8 -4c0-13 16-13 16 0" fill="none" />
    <path d="M-14 -4c4 9 24 9 28 0" />
    <circle cy="4" r="2" fill="currentColor" />
  </>,
  'extra-curio-offer': <>
    <path d="M-19 -9h11v16h-11zM-5.500 -13h11v20h-11zM8 -9h11v16h-11z" />
    <path d="M-21 11h42" />
    <path d="M0 -8l2.500 5-2.500 5-2.500-5z" fill="currentColor" />
  </>,
  'high-interest': <>
    <circle r="14" />
    <circle r="10.500" fill="none" strokeDasharray="1.500 2.500" />
    <circle cy="-2.500" r="3" fill="currentColor" />
    <path d="M-1.600 -1h3.200l1.400 8h-6z" fill="currentColor" />
  </>,
  'free-reroll': <>
    <rect x="-15" y="-7" width="16" height="16" rx="3" transform="rotate(-12 -7 1)" />
    <rect x="1" y="-10" width="16" height="16" rx="3" transform="rotate(14 9 -2)" />
    <g fill="currentColor" stroke="none">
      <circle cx="-10" cy="-2" r="1.600" /><circle cx="-4" cy="4" r="1.600" />
      <circle cx="9" cy="-2" r="1.600" /><circle cx="5" cy="-6" r="1.600" /><circle cx="13" cy="2" r="1.600" />
    </g>
  </>,
  'extra-discard': <>
    <path d={CARD} transform="translate(-7 1) rotate(-14)" />
    <path d={CARD} transform="translate(8 -2) rotate(24)" />
    <path d="M-19 14c10 5 24 4 32-3M13 11l-1-5M13 11l-5 1" fill="none" />
  </>,
  'pinned-specimens': <>
    <path d={CARD} transform="translate(0 3)" />
    <path d="M0 -7v9" />
    <circle cy="-10" r="4" fill="currentColor" />
    <path d="M-5 5c2-5 8-5 10 0-2 5-8 5-10 0z" fill="none" />
  </>,
  'deep-tomes': <>
    <path d="M0 -8c-5-4-12-4-18-2v19c6-2 13-2 18 2 5-4 12-4 18-2v-19c-6-2-13-2-18 2z" />
    <path d="M0 -8v19M-14 -4c3-1 7-1 10 1M-14 1c3-1 7-1 10 1M4 -3c3-2 7-2 10-1" fill="none" />
    <path d="M7 -10v13l3-3 3 3v-13" fill="currentColor" />
  </>,
};

/** A deed on laid paper, ruled twice, with its grant engraved and a wax seal over the ribbon. */
export function CharterArt({ id }: { id: CharterId }) {
  const deed = useId();
  const seal = useId();
  return (
    <svg className="charter-art" viewBox="0 0 100 133.300" aria-hidden="true">
      <defs>
        <linearGradient id={deed} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fdf6e0" /><stop offset="0.6" stopColor="#efdfba" /><stop offset="1" stopColor="#d5b987" />
        </linearGradient>
        <radialGradient id={seal} cx="0.36" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#e2605a" /><stop offset="0.5" stopColor="#a52a33" /><stop offset="1" stopColor="#5f121d" />
        </radialGradient>
      </defs>
      <rect width="100" height="134" fill={`url(#${deed})`} />
      <rect width="100" height="134" fill="none" stroke="#472e17" strokeWidth="6" opacity="0.14" />
      <g stroke="#a98855" strokeWidth="0.5" opacity="0.32">
        {Array.from({ length: 16 }, (_, i) => <path key={i} d={`M0 ${8 * i + 7}h100`} />)}
      </g>
      <g fill="none" stroke="#7a5a30">
        <rect x="4.500" y="4.500" width="91" height="124.300" strokeWidth="1.200" />
        <rect x="7" y="7" width="86" height="119.300" strokeWidth="0.500" />
        <path d="M4.500 16q11.500 0 11.500-11.500M84 4.500q0 11.500 11.500 11.500M4.500 117.300q11.500 0 11.500 11.500M84 128.800q0-11.500 11.500-11.500" strokeWidth="0.900" />
      </g>
      <g className="charter-emblem" transform="translate(50 41) scale(1.450)" color="#5a3a1c" fill="#f8edd0" stroke="currentColor" strokeWidth="1.300" strokeLinejoin="round" strokeLinecap="round">
        {EMBLEMS[id]}
      </g>
      <g transform="translate(-62 33)">
        <path d="M108 82l-6 18h7l3-6 4 6h7l-7-18z" fill="#7c1b26" />
        <path d="M112 71c4-1 6 1 8 3s5 4 4 8-2 6-5 8-6 3-10 1-7-4-7-8 1-8 4-10z" fill={`url(#${seal})`} />
        <path d="M112 76l1.800 4.200 4.200 1.800-4.200 1.800-1.800 4.200-1.800-4.200-4.200-1.800 4.200-1.800z" fill="#f0a08e" opacity="0.75" />
      </g>
    </svg>
  );
}

const SEAL_COLORS = {
  curio: ['#e2605a', '#a52a33', '#5f121d', '#6d1722', '#f0a08e'],
  apothecary: ['#4ade80', '#16804a', '#0c3f26', '#104e30', '#a7f3d0'],
  tome: ['#818cf8', '#4338ca', '#241e6b', '#2e2680', '#c7d2fe'],
} as const;

/** A nailed box, roped both ways, with wax where the ropes cross. Seal color names what kind of goods lie inside. */
export function CrateArt({ kind = 'curio' }: { kind?: 'curio' | 'apothecary' | 'tome' }) {
  const wood = useId();
  const frame = useId();
  const seal = useId();
  const shade = useId();
  const [s0, s1, s2, ring, star] = SEAL_COLORS[kind];
  return (
    <svg className="crate-art" viewBox="0 0 100 133.300" aria-hidden="true">
      <defs>
        <linearGradient id={wood} x1="0" y1="0" x2="0.300" y2="1">
          <stop offset="0" stopColor="#b9814a" /><stop offset="0.55" stopColor="#8a5630" /><stop offset="1" stopColor="#54301c" />
        </linearGradient>
        <linearGradient id={frame} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d9a566" /><stop offset="0.5" stopColor="#a46c3b" /><stop offset="1" stopColor="#643a20" />
        </linearGradient>
        <radialGradient id={seal} cx="0.36" cy="0.3" r="0.8">
          <stop offset="0" stopColor={s0} /><stop offset="0.5" stopColor={s1} /><stop offset="1" stopColor={s2} />
        </radialGradient>
        <radialGradient id={shade} cx="0.35" cy="0.25" r="0.95">
          <stop offset="0.35" stopColor="#1d0d08" stopOpacity="0" /><stop offset="1" stopColor="#1d0d08" stopOpacity="0.6" />
        </radialGradient>
      </defs>
      <rect width="100" height="134" fill={`url(#${wood})`} />
      <g stroke="#3a1f12" strokeWidth="1.600">
        <path d="M0 31h100M0 49h100M0 67h100M0 85h100M0 103h100" />
      </g>
      <g fill="none" stroke="#4b2917" strokeWidth="0.700" opacity="0.7">
        <path d="M14 21q18-5 34 0t38-1M14 40q26 5 40 0t32 2M14 59q14-4 30 1t42-2M14 79q24 5 38 0t34 1" />
        <path d="M22 25q12-3 22 0M60 44q10-3 20 0M20 64q12 3 24 0M58 80q12-3 22 0M14 95q20 5 36 0t34 2M14 112q24-5 38 0t34-1" />
      </g>
      <path d="M0 0h100v134h-100zM13 13v107.300h74v-107.300z" fillRule="evenodd" fill={`url(#${frame})`} />
      <path d="M0 0l13 13M100 0l-13 13M0 133.300l13-13M100 133.300l-13-13M13 13h74v107.300h-74z" fill="none" stroke="#3a1f12" strokeWidth="1.200" />
      <g fill="#2f2a2c" stroke="#7d7470" strokeWidth="0.800">
        <path d="M0 0h20l-4 7h-9v9l-7 4zM100 0v20l-7-4v-9h-9l-4-7zM0 133.300v-20l7 4v9h9l4 7zM100 133.300h-20l4-7h9v-9l7-4z" />
      </g>
      <g stroke="#e3c790" strokeWidth="5">
        <path d="M50 0v134M0 66.600h100" />
      </g>
      <g stroke="#94713f" strokeWidth="5" strokeDasharray="1.200 3.400">
        <path d="M50 0v134M0 66.600h100" />
      </g>
      <rect width="100" height="134" fill={`url(#${shade})`} />
      <g transform="translate(0 16.600)">
      <path d="M50 35c7-2 10 2 13 5s6 7 4 13-3 9-8 12-10 4-16 1-10-6-10-13 1-12 6-15 6-2 11-3z" fill="#1a0b07" opacity="0.45" />
      <path d="M50 33c7-2 10 2 13 5s6 7 4 13-3 9-8 12-10 4-16 1-10-6-10-13 1-12 6-15 6-2 11-3z" fill={`url(#${seal})`} />
      <circle cx="50" cy="50" r="11.500" fill="none" stroke={ring} strokeWidth="1.300" />
      <path d="M50 40l2.600 7.400 7.400 2.600-7.400 2.600-2.600 7.400-2.600-7.400-7.400-2.600 7.400-2.600z" fill={star} opacity="0.85" />
      </g>
    </svg>
  );
}
