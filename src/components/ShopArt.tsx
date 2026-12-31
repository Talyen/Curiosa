import { useId } from 'react';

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
