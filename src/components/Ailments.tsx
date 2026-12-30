import type { CSSProperties } from 'react';
import { ELEMENTS } from '../game/data';
import type { Ailment, CardRank } from '../game/types';
import { CardFace } from './CardFace';
import './ailments.css';

/**
 * What an enemy has done to a card or a Curio, drawn over it.
 *
 * A card can already carry a treatment, a pin and a red outline, so these keep to one rule: an ailment is an object
 * lying on the lower two thirds. The corner index and the pin always stay clear, and it never recolors the face or
 * outlines the card. A fight holds one kind at a time. Check a new one against every treatment at /?specimens.
 */

const FLAMES = 'M-5.0 142.0C-12.5 118.4 15.2 111.0 7.6 96.1C5.8 88.7 11.4 84.3 17.0 80.0C14.9 89.9 21.2 97.4 24.2 111.0C30.2 123.4 28.0 134.6 25.0 142.0ZM23.0 142.0C16.0 126.0 41.9 121.0 39.1 110.9C40.6 105.9 35.8 102.9 31.0 100.0C32.8 106.7 47.5 111.8 50.3 121.0C55.9 129.4 53.8 137.0 51.0 142.0ZM47.0 142.0C39.0 115.4 68.6 107.0 60.2 90.2C58.2 81.8 64.6 76.9 71.0 72.0C68.6 83.2 75.0 91.6 78.2 107.0C84.6 121.0 82.2 133.6 79.0 142.0ZM75.0 142.0C67.5 123.0 95.2 117.0 92.5 105.0C94.2 99.0 88.6 95.5 83.0 92.0C85.1 100.0 101.2 106.0 104.2 117.0C110.2 127.0 108.0 136.0 105.0 142.0Z';
const EMBERS = 'M4.0 142.0C0.0 129.1 14.8 125.0 10.6 116.8C9.6 112.8 12.8 110.4 16.0 108.0C14.8 113.4 18.0 117.5 19.6 125.0C22.8 131.8 21.6 137.9 20.0 142.0ZM30.0 142.0C26.0 132.9 40.8 130.0 39.4 124.2C40.4 121.4 37.2 119.7 34.0 118.0C35.2 121.8 44.0 124.7 45.6 130.0C48.8 134.8 47.6 139.1 46.0 142.0ZM56.0 142.0C51.5 126.8 68.2 122.0 63.2 112.4C62.0 107.6 66.0 104.8 70.0 102.0C68.5 108.4 71.8 113.2 73.5 122.0C77.2 130.0 75.8 137.2 74.0 142.0ZM82.0 142.0C78.0 131.4 92.8 128.0 91.4 121.3C92.4 117.9 89.2 116.0 86.0 114.0C87.2 118.5 96.0 121.8 97.6 128.0C100.8 133.6 99.6 138.6 98.0 142.0Z';
const SHARDS = 'M-6 142L-3 114L4 92L17 122L24 142ZM12 142L19 88L30 66L38 96L40 142ZM34 142L38 122L45 100L56 130L60 142ZM52 142L60 76L72 54L81 84L84 142ZM74 142L84 106L97 84L106 114L108 142Z';
const FACETS = 'M4 92L9 142L24 142L17 122ZM30 66L26 142L40 142L38 96ZM45 100L47 142L60 142L56 130ZM72 54L68 142L84 142L81 84ZM97 84L91 142L108 142L106 114Z';
const ARMS = 'M14 144C30 124 2 110 16 92C24 80 18 70 10 72M48 144C34 126 64 112 50 90C42 76 50 62 62 66M84 144C98 128 72 114 86 96C92 86 88 76 80 78';
const BARS = [9, 29.5, 50, 70.5, 91];
const WEB_SPOKES = 'M-2 142L20 44M-2 142L58 54M-2 142L94 80M-2 142L103 118';
const WEB_RINGS = 'M4 116C10 114 14 115 18 120C22 120 25 123 26 130C28 132 28 135 27 142M9 92C18 91 25 95 30 101C38 102 43 109 45 116C49 120 50 126 49 134M14 68C28 68 38 74 44 78C54 82 63 90 68 96C73 102 76 109 78 122';

function Drawing({ kind }: { kind: Ailment }) {
  switch (kind) {
    case 'burning':
      // The fire thins toward its base, so what lies under it still shows.
      return (
        <>
          <defs>
            <linearGradient id="ail-fire" x1="0" y1="0" x2="0" y2="1">
              <stop className="fire-tip" offset="0" /><stop className="fire-body" offset="0.45" /><stop className="fire-base" offset="1" />
            </linearGradient>
            <linearGradient id="ail-ember" x1="0" y1="0" x2="0" y2="1">
              <stop className="ember-tip" offset="0" /><stop className="ember-base" offset="1" />
            </linearGradient>
          </defs>
          <path className="ail-flame" d={FLAMES} fill="url(#ail-fire)" />
          <path className="ail-ember" d={EMBERS} fill="url(#ail-ember)" />
        </>
      );
    case 'caged':
      return (
        <>
          {BARS.map((x) => <path key={x} className="ail-bar" d={`M${x} 46V134`} />)}
          {BARS.map((x) => <path key={x} className="ail-shine" d={`M${x - 1} 48V132`} />)}
          <path className="ail-bar is-rail" d="M-2 46H102M-2 134H102" />
          <path className="ail-shine" d="M-2 44.5H102M-2 132.5H102" />
        </>
      );
    case 'webbed':
      return (
        <>
          <path className="ail-web is-under" d={WEB_SPOKES + WEB_RINGS} />
          <path className="ail-web" d={WEB_SPOKES + WEB_RINGS} />
        </>
      );
    case 'frozen':
      return <g transform="translate(0 13)"><path className="ail-ice" d={SHARDS} /><path className="ail-ice-facet" d={FACETS} /></g>;
    case 'tangled':
      return <><path className="ail-arm is-under" d={ARMS} /><path className="ail-arm" d={ARMS} /><path className="ail-arm is-lit" d={ARMS} /></>;
    // The iron leaves nothing behind: the card simply is Fire now, and looks it. So does the snow.
    case 'branded': case 'snowed': return null;
  }
}

export function CardAilment({ kind }: { kind: Ailment }) {
  if (kind === 'branded' || kind === 'snowed') return null;
  return (
    <svg className={`card-ailment is-${kind}`} viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">
      <Drawing kind={kind} />
    </svg>
  );
}

/** The card the Duelist has laid down at his feet. It falls over when the chosen cards would beat it. */
export function DuelCard({ rank, beaten }: { rank: number; beaten: boolean }) {
  const { color, ink, bg } = ELEMENTS.frost;
  return (
    <span className={`duel-card ${beaten ? 'is-beaten' : ''}`} style={{ '--el-color': color, '--el-ink': ink, '--el-bg': bg } as CSSProperties} aria-hidden="true">
      <span><CardFace card={{ uid: 'duel', element: 'frost', rank: rank as CardRank }} /></span>
    </span>
  );
}

/** The Hook Hunter's chain over a Curio. */
export function CurioHook() {
  return (
    <svg className="curio-hook" viewBox="0 0 60 80" aria-hidden="true">
      <path className="hook-iron is-edge" d="M30 -14V30M30 30V46A11 11 0 1 1 13 50" />
      <path className="hook-iron" d="M30 30V46A11 11 0 1 1 13 50" />
      {[-10, 0, 10, 20].map((y, i) => <ellipse key={y} className="hook-link" cx="30" cy={y} rx={i % 2 ? 1.6 : 4} ry="6" />)}
    </svg>
  );
}

/** The Smoke Wraith's own painted smoke, lying over a Curio. */
export function CurioSmoke() {
  return <span className="curio-smoke" aria-hidden="true"><span /></span>;
}
