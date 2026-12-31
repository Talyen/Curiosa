import type { CSSProperties } from 'react';
import { ELEMENTS } from '../game/data';
import { POKER_HAND_DEFS } from '../game/pokerEngine';
import type { ArcanaCard, Ailment, CardRank, ElementType, HandKind, Relic } from '../game/types';
import canyonEmpty from '../assets/enemies/parts/canyon-wyrm-empty.webp';
import wyrmBody from '../assets/enemies/parts/canyon-wyrm-body.webp';
import sentinelUnarmed from '../assets/enemies/parts/jade-sentinel-unarmed.webp';
import { CardFace } from './CardFace';
import { CurioArt } from './CurioArt';
import { ElementSvg } from './FantasyArt';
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
const STEMS = 'M15.9 112C16.6 125.6 13.2 132.4 11.2 146.0H22.8C23.4 132.4 25.1 125.6 24.1 112ZM77.9 107C78.6 120.6 75.2 127.4 79.2 141.0H90.8C85.4 127.4 87.1 120.6 86.1 107ZM44.9 125C45.4 135.4 42.8 140.6 43.6 151.0H52.4C50.6 140.6 51.9 135.4 51.1 125ZM95.6 127C96.0 135.0 94.0 139.0 94.6 147.0H101.4C100.0 139.0 101.0 135.0 100.4 127ZM-0.4 130C0.0 138.0 -2.0 142.0 -1.4 150.0H5.4C4.0 142.0 5.0 138.0 4.4 130Z';
const CAPS = 'M3 115.4C4.7 106.0 14.1 101.5 21.7 101.8C30.2 102.5 37.0 108.6 37 114.4C28.5 118.1 11.5 118.8 3 115.4ZM65 110.4C66.7 101.0 76.0 96.5 83.7 96.8C92.2 97.5 99.0 103.6 99 109.4C90.5 113.1 73.5 113.8 65 110.4ZM35 127.6C36.3 120.5 43.5 116.9 49.3 117.2C55.8 117.7 61.0 122.4 61 126.8C54.5 129.7 41.5 130.2 35 127.6ZM88 129.0C89.0 123.5 94.5 120.8 99.0 121.0C104.0 121.4 108.0 125.0 108 128.4C103.0 130.6 93.0 131.0 88 129.0ZM-8 132.0C-7.0 126.5 -1.5 123.8 3.0 124.0C8.0 124.4 12.0 128.0 12 131.4C7.0 133.6 -3.0 134.0 -8 132.0Z';
const SPOTS = 'M8.1 110.6C13.2 104.9 20.0 103.5 26.8 104.9C20.0 105.9 13.2 108.6 8.1 110.6ZM70.1 105.6C75.2 99.9 82.0 98.5 88.8 99.9C82.0 100.9 75.2 103.6 70.1 105.6ZM38.9 124.0C42.8 119.5 48.0 118.5 53.2 119.5C48.0 120.3 42.8 122.4 38.9 124.0ZM91.0 126.2C94.0 122.8 98.0 122.0 102.0 122.8C98.0 123.4 94.0 125.0 91.0 126.2ZM-5.0 129.2C-2.0 125.8 2.0 125.0 6.0 125.8C2.0 126.4 -2.0 128.0 -5.0 129.2Z';
const FOG_BANKS = ['M-60 150V40H-41c15 -16 33 -16 54 -0c15 -13 32 -13 52 -1c15 -14 32 -14 52 1c11 -11 25 -11 41 -1V150Z', 'M-60 150V68H-42c16 -14 35 -14 56 -1c11 -11 24 -11 38 -0c17 -14 38 -14 61 0c15 -14 33 -14 54 -1V150Z', 'M-60 150V94H-36c16 -14 35 -14 57 1c12 -10 27 -10 43 -1c12 -15 27 -15 44 -1c15 -10 33 -10 53 -0V150Z', 'M-60 150V118H-33c16 -14 36 -14 58 1c13 -10 28 -10 46 0c16 -11 35 -11 56 0c14 -15 30 -15 49 -1V150Z'];
const RIBBON = 'M-4 104C20 98 34 96 50 97C66 96 82 98 104 104';
const BOW = 'M50 97C40 78 14 76 15 90C16 102 38 106 50 97ZM50 97C60 78 86 76 85 90C84 102 62 106 50 97ZM46 98C42 112 34 122 26 134L36 131L41 138C46 124 50 112 50 99ZM54 98C58 112 66 122 74 134L64 131L59 138C54 124 50 112 50 99ZM44 91H56V104H44Z';
const FOLDS = 'M44 95C36 89 28 87 22 89M56 95C64 89 72 87 78 89';
const NET = 'M-104 58Q-74 96 -50 146M0 58Q-30 96 -54 146M-70 58Q-40 96 -16 146M34 58Q4 96 -20 146M-36 58Q-6 96 18 146M68 58Q38 96 14 146M-2 58Q28 96 52 146M102 58Q72 96 48 146M32 58Q62 96 86 146M136 58Q106 96 82 146M66 58Q96 96 120 146M170 58Q140 96 116 146M100 58Q130 96 154 146M204 58Q174 96 150 146';
const NET_HEM = 'M-4 60Q8 67 20 60T44 60T68 60T92 60T116 60';
const CORKS = [20, 44, 68, 92];
/** A mouthful gone from the lower left corner, which the next card in the hand never covers. */
const BITE = 'M-2 98C5 96 11 99 11 105C19 103 25 108 24 115C33 114 38 120 36 127C42 128 45 135 44 142H-2Z';
/** The Cobra's tail, wound round the foot of a card and out on both sides. */
const COIL = 'M-4 106C22 121 72 124 104 108L104 122C74 138 30 138 -4 122Z';
const TAIL = 'M104 90C86 98 66 98 52 88C42 80 32 74 24 79C19 82 20 87 25 88C31 88 36 92 44 98C62 111 86 112 104 104Z';
const SCALES = 'M4 113L10 119L4 125M18 117L24 124L18 131M33 120L39 127L33 134M49 121L55 128L49 135M65 120L71 127L65 133M81 117L87 123L81 129M95 112L101 118L95 124M50 90L52 97L46 98M66 97L67 103L61 105M82 98L82 104L76 107M97 95L97 101L91 105';
/** The Orchid's pale roots, and the flower they feed. */
const PALE_ROOTS = 'M-4 137C10 133 16 126 24 112M-4 143C22 143 40 128 56 131C72 134 86 128 104 133M25 112C32 122 40 128 56 131M64 131C72 138 82 139 90 143M8 133C12 138 14 141 14 144M44 129C46 135 44 140 46 144';
const PETAL = 'M0 -3C-11 -9 -12 -23 -3 -27C7 -30 13 -15 0 -3Z';
const BARS = [9, 29.5, 50, 70.5, 91];
const WEB_SPOKES = 'M-2 142L20 44M-2 142L58 54M-2 142L94 80M-2 142L103 118';
const WEB_RINGS = 'M4 116C10 114 14 115 18 120C22 120 25 123 26 130C28 132 28 135 27 142M9 92C18 91 25 95 30 101C38 102 43 109 45 116C49 120 50 126 49 134M14 68C28 68 38 74 44 78C54 82 63 90 68 96C73 102 76 109 78 122';

const FireInk = () => (
  <defs>
    <linearGradient id="ail-fire" x1="0" y1="0" x2="0" y2="1">
      <stop className="fire-tip" offset="0" /><stop className="fire-body" offset="0.45" /><stop className="fire-base" offset="1" />
    </linearGradient>
    <linearGradient id="ail-ember" x1="0" y1="0" x2="0" y2="1">
      <stop className="ember-tip" offset="0" /><stop className="ember-base" offset="1" />
    </linearGradient>
  </defs>
);

function Drawing({ kind }: { kind: Ailment }) {
  switch (kind) {
    case 'burning':
      // The fire thins toward its base, so what lies under it still shows.
      return (
        <>
          <FireInk />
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
    case 'spored':
      return <><path className="ail-stem" d={STEMS} /><path className="ail-cap" d={CAPS} /><path className="ail-spot" d={SPOTS} /></>;
    case 'wedded':
      return <><path className="ail-ribbon is-under" d={RIBBON} /><path className="ail-ribbon" d={RIBBON} /><path className="ail-bow" d={BOW} /><path className="ail-fold" d={FOLDS} /></>;
    case 'netted':
      return (
        <>
          <path className="ail-net is-under" d={NET} /><path className="ail-net" d={NET} />
          <path className="ail-net is-under is-hem" d={NET_HEM} /><path className="ail-net is-hem" d={NET_HEM} />
          {CORKS.map((x) => <ellipse key={x} className="ail-cork" cx={x} cy="60" rx="5.5" ry="4" />)}
        </>
      );
    case 'chewed':
      return <><path className="ail-bite" d={BITE} /><path className="ail-bite-edge" d={BITE} /></>;
    case 'charmed':
      return <><path className="ail-coil" d={TAIL} /><path className="ail-coil" d={COIL} /><path className="ail-scales" d={SCALES} /></>;
    case 'blooming':
      return (
        <>
          <path className="ail-pale is-under" d={PALE_ROOTS} /><path className="ail-pale" d={PALE_ROOTS} />
          <g transform="translate(25 112)">
            {[0, 72, 144, 216, 288].map((turn) => <path key={turn} className="ail-petal" d={PETAL} transform={`rotate(${turn}) scale(0.92)`} />)}
            <circle className="ail-heart" r="4.6" />
          </g>
        </>
      );
    // The iron leaves nothing behind: the card simply is Fire now, and looks it. So does the snow, and a gnawed card is gray.
    case 'branded': case 'snowed': case 'gnawed': case 'stained': case 'fogged': return null;
  }
}

export function CardAilment({ kind }: { kind: Ailment }) {
  if (kind === 'branded' || kind === 'snowed' || kind === 'gnawed' || kind === 'stained') return null;
  // The one thing allowed to cover a whole card, because hiding it is the point.
  if (kind === 'fogged') return (
    <svg className="card-fog" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        {/* Each bank is bright along its crest and thins out below, as mist does. */}
        <linearGradient id="ail-mist" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f2f6f4" stopOpacity="0.95" />
          <stop offset="0.3" stopColor="#b9c8c9" stopOpacity="0.6" />
          <stop offset="0.75" stopColor="#6d8590" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="100" height="140" />
      {FOG_BANKS.map((d) => <path key={d} d={d} fill="url(#ail-mist)" />)}
    </svg>
  );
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

/** What the Mire Toad has swallowed, lying in the dark of its belly. */
export function ToadBelly({ cards }: { cards: ArcanaCard[] }) {
  return (
    <span className="toad-belly" aria-hidden="true">
      {cards.map((card, i) => {
        const { color, ink, bg } = ELEMENTS[card.element];
        return (
          <span key={card.id} style={{ '--seat': i - (cards.length - 1) / 2, '--el-color': color, '--el-ink': ink, '--el-bg': bg } as CSSProperties}>
            <span><CardFace card={card} /></span>
          </span>
        );
      })}
    </span>
  );
}

/** Fire climbing the Wicker Sentinel, from the first Fire card to the end of the fight. */
export function WickerFire() {
  return (
    <svg className="wicker-fire" viewBox="0 30 200 110" preserveAspectRatio="none" aria-hidden="true">
      <FireInk />
      {['translate(-4 0)', 'translate(204 0) scale(-1 1)'].map((half) => (
        <g key={half} transform={half}>
          <path className="ail-flame" d={FLAMES} fill="url(#ail-fire)" />
          <path className="ail-ember" d={EMBERS} fill="url(#ail-ember)" />
        </g>
      ))}
    </svg>
  );
}

/** The Blood Serpent, in the color of its Weakness. Each new skin comes out from under the last. */
export function SerpentSkin({ art, color }: { art: string; color: string }) {
  return (
    <span className="serpent">
      <img className="monster-full-art" src={art} alt="" decoding="sync" draggable={false} />
      <span className="serpent-skin" style={{ background: color }} />
      <span key={color} className="serpent-husk" />
    </span>
  );
}

/** The Tomb Knight falls dark, all but the eyes, and is there again. */
export function KnightRising() {
  return <span className="knight-rising" aria-hidden="true"><span /></span>;
}

/** The Death Moth itself, sitting on a Curio. */
export function CurioMoth() {
  return <span className="curio-moth" aria-hidden="true"><span /></span>;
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

/** The Log Reaver's two-man saw, going through a card. */
export function SawBlade() {
  const teeth = Array.from({ length: 16 }, (_, i) => `L${14 + i * 12 + 6} 25L${14 + (i + 1) * 12} 17`).join('');
  return (
    <svg className="saw-blade" viewBox="0 0 220 34" aria-hidden="true">
      <path className="saw-steel" d={`M14 17V7Q110 1 206 7V17${teeth.replace(/L([\d.]+)/g, (_, x) => `L${220 - Number(x)}`)}Z`} />
      <path className="saw-shine" d="M18 8.5Q110 3 202 8.5" />
      <path className="saw-grip" d="M9 -2V30M211 -2V30" />
    </svg>
  );
}

/** The Ridge Scout's bolt, driven through a card. */
export function Bolt() {
  return (
    <svg className="fx-bolt" viewBox="0 0 24 90" aria-hidden="true">
      <path className="bolt-shaft" d="M12 4V70" />
      <path className="bolt-vane" d="M12 4L5 0V16L12 22L19 16V0Z" />
      <path className="bolt-head" d="M12 90L5 68H19Z" />
    </svg>
  );
}

/** A red point of light resting on a card in the Ridge Scout's sights. */
export function CardSight() {
  return <span className="card-sight" aria-hidden="true"><span /></span>;
}

/** The coals in the Hearth Stalker's chest. They flare at whatever it is fed, and Frost ends them in steam. */
export function HearthFire({ fed, out }: { fed?: number; out: boolean }) {
  return out
    ? <span className="hearth is-out" aria-hidden="true"><span className="hearth-dark" />{[0, 1, 2, 3].map((i) => <span key={i} className="hearth-steam" style={{ '--i': i } as CSSProperties} />)}</span>
    : <span className="hearth" aria-hidden="true"><span className="hearth-glow" />{fed ? <span key={fed} className="hearth-flare" /> : null}</span>;
}

/** The Toll-Keeper's padlock on a Curio, with its price on the tag. */
export function CurioLock({ price, open, onOpen }: { price: number; open: boolean; onOpen: () => void }) {
  return (
    <span
      className={`curio-lock ${open ? 'is-open' : ''}`}
      aria-hidden="true"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => { e.stopPropagation(); onOpen(); }}
    >
      <svg viewBox="0 0 60 60">
        <path className="lock-shackle is-edge" d="M17 30V18A13 13 0 0 1 43 18V30" />
        <path className="lock-shackle" d="M17 30V18A13 13 0 0 1 43 18V30" />
        <path className="lock-body" d="M9 27H51V50Q51 56 45 56H15Q9 56 9 50Z" />
        <path className="lock-shine" d="M13 31H47" />
        <path className="lock-hole" d="M30 35A4 4 0 0 1 32 42.5L33.5 50H26.5L28 42.5A4 4 0 0 1 30 35Z" />
      </svg>
      <span className="lock-tag">${price}</span>
    </span>
  );
}

/** The Smoke Wraith's own painted smoke, lying over a Curio. */
export function CurioSmoke() {
  return <span className="curio-smoke" aria-hidden="true"><span /></span>;
}

/** The hand the Veiled Cantor calls, on a ribbon across her robes. It lights up while the chosen cards would answer her. */
export function CantorCall({ hand, heeded }: { hand: HandKind; heeded: boolean }) {
  return (
    <>
      {[0, 1].map((i) => <span key={i} className="bell-ring" style={{ '--i': i } as CSSProperties} aria-hidden="true" />)}
      <span className={`cantor-call ${heeded ? 'is-heeded' : ''}`} aria-hidden="true">
        <span><span>{POKER_HAND_DEFS[hand].name}</span></span>
      </span>
    </>
  );
}

const TONGUE = 'M30 78C12 78 5 63 11 48C15 38 22 33 20 18C30 25 35 33 33 42C38 36 40 27 36 10C50 24 59 43 53 60C49 72 43 78 30 78Z';

/** The flame over the Inquisitor's book, in the color it accuses. */
export function AccusingFlame({ element }: { element: ElementType }) {
  return (
    <span className="accusing-flame" style={{ '--accused': ELEMENTS[element].color } as CSSProperties} aria-hidden="true">
      <svg viewBox="0 0 64 80"><path className="flame-tongue" d={TONGUE} /></svg>
      <ElementSvg element={element} />
    </span>
  );
}

/** The player's own Curio, in the Archivist's box. */
export function BoxedCurio({ relic }: { relic: Relic }) {
  return <span className="boxed-curio" aria-hidden="true"><span className="box-light" /><span className="boxed-face"><CurioArt relic={relic} /></span></span>;
}

/** The Archivist's label, tied to the Curio she lends. */
export function LoanTag() {
  return (
    <svg className="loan-tag" viewBox="0 0 44 56" aria-hidden="true">
      <path className="tag-string" d="M4 2C10 14 16 10 22 20" />
      <path className="tag-card" d="M13 17H31L38 25V54H6V25Z" />
      <circle className="tag-hole" cx="22" cy="24" r="3" />
      <path className="tag-lines" d="M12 34H32M12 40H32M12 46H25" />
    </svg>
  );
}

/** Pieces of the Statue's broken wing, on their way down. */
export function WingFalls() {
  return (
    <span className="wing-falls" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => <span key={i} style={{ '--i': i } as CSSProperties} />)}
    </span>
  );
}

/** The Canyon Wyrm. Under the sand it leaves the canyon empty, but for the ridge it pushes along. */
export function DivingWyrm({ under }: { under: boolean }) {
  return (
    <span className={`wyrm ${under ? 'is-under' : ''}`}>
      <img className="monster-full-art" src={canyonEmpty} alt="" decoding="sync" draggable={false} />
      <span className="wyrm-body"><img className="monster-full-art" src={wyrmBody} alt="" decoding="sync" draggable={false} /></span>
      <svg className="wyrm-ridge" viewBox="0 0 300 80" aria-hidden="true">
        <path className="ridge-sand" d="M0 80C40 78 62 70 86 52C104 38 118 22 142 20C168 18 180 34 198 50C222 70 258 78 300 80Z" />
        <path className="ridge-shade" d="M142 20C168 18 180 34 198 50C222 70 258 78 300 80H176C184 60 166 34 142 20Z" />
        <path className="ridge-line" d="M96 52C112 38 126 28 142 27M110 62C124 50 136 42 150 40M126 72C138 62 148 56 160 54" />
      </svg>
    </span>
  );
}

/** What the Idol wants, lit in the hollow of its brow. It brightens over the right card, and shuts its eyes, content, once it has one. */
export function HungryIdol({ art, element, pleased, fed }: { art: string; element?: ElementType; pleased: boolean; fed: boolean }) {
  return (
    <span className={`idol ${fed ? 'is-fed' : pleased ? 'is-pleased' : ''}`} style={element && { '--wants': ELEMENTS[element].color } as CSSProperties}>
      <img className="monster-full-art" src={art} alt="" decoding="sync" draggable={false} />
      {element && <span className="on-painting">
        <span className="idol-eyes" />
        <span key={element} className="idol-brow"><ElementSvg element={element} /></span>
        {fed && <svg className="idol-content" viewBox="0 0 400 300"><path className="is-shut" d="M130 121L188 113L190 137L132 142ZM212 113L270 121L268 142L210 137Z" /><path className="is-line" d="M136 130C148 142 172 142 184 130M216 130C228 142 252 142 264 130M150 181C172 212 226 212 248 181M142 178L156 183M256 178L242 183" /></svg>}
      </span>}
    </span>
  );
}

/** Light running down to the point of the Scorpion's tail as it strikes. */
export function TailStrike() {
  return <span className="on-painting" aria-hidden="true"><span className="tail-strike"><span /></span></span>;
}

/** Where each of the Sentinel's blades meets its hand, in the painting's own measure. */
const BLADES: { element: ElementType; d: string; shine: string; icon: [number, number] }[] = [
  { element: 'fire', d: 'M45 84C40 132 50 186 74 226C88 248 104 260 120 262L136 244C110 224 86 194 70 160C58 134 50 108 45 84Z', shine: 'M50 124C58 172 84 222 122 252', icon: [128, 262] },
  { element: 'frost', d: 'M675 84C680 132 670 186 646 226C632 248 616 260 600 262L584 244C610 224 634 194 650 160C662 134 670 108 675 84Z', shine: 'M670 124C662 172 636 222 598 252', icon: [592, 262] },
  { element: 'nature', d: 'M70 482C104 486 142 472 170 446C190 426 204 402 216 382L200 370C178 398 156 418 130 434C108 448 88 462 70 482Z', shine: 'M92 476C136 462 172 430 206 382', icon: [212, 372] },
  { element: 'arcane', d: 'M650 482C616 486 578 472 550 446C530 426 516 402 504 382L520 370C542 398 564 418 590 434C612 448 632 462 650 482Z', shine: 'M628 476C584 462 548 430 514 382', icon: [508, 372] },
];
/** The Jade Sentinel and her four blades, each in its element's color. One comes loose while the chosen cards would knock it away. */
export function FourBlades({ held, after }: { held: ElementType[]; after: ElementType[] }) {
  return (
    <span className="sentinel">
      <img className="monster-full-art" src={sentinelUnarmed} alt="" decoding="sync" draggable={false} />
      <svg className="sentinel-blades" viewBox="0 0 720 540" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        {BLADES.map(({ element, d, shine, icon: [x, y] }) => (
          <g key={element} className={`sentinel-blade ${!held.includes(element) ? 'is-gone' : !after.includes(element) ? 'is-loose' : ''}`} style={{ '--blade': ELEMENTS[element].color, '--ink': ELEMENTS[element].ink, transformOrigin: `${x}px ${y}px` } as CSSProperties}>
            <path className="blade-steel" d={d} /><path className="blade-shine" d={shine} />
            <circle className="blade-boss" cx={x} cy={y} r="25" />
            <svg x={x - 16} y={y - 16} width="32" height="32"><ElementSvg element={element} size={32} /></svg>
          </g>
        ))}
      </svg>
    </span>
  );
}
