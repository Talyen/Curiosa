import { memo, type CSSProperties, type ReactNode } from 'react';
import { bossLayer, bossLayerPlace } from '../bossArt';
import './boss-painting.css';

type Vars = Record<`--${string}`, string | number>;
const vars = (v: Vars & CSSProperties) => v as CSSProperties;
const px = (n: number) => `calc(var(--unit) * ${n})`;

/** One depth of the scene. Far things slide against the view and near things with it. */
const View = ({ depth, children }: { depth: number; children: ReactNode }) => (
  <span className="boss-across" style={vars({ '--depth': depth })}><span className="boss-along">{children}</span></span>
);

/** Something that moves in its own way, carrying whatever is inside it. */
const Way = ({ is, children }: { is: string; children: ReactNode }) => <span className={`boss-way ${is}`}>{children}</span>;

const placeOf = (boss: string, layer: string) => {
  const [left, top, width, height] = bossLayerPlace(boss, layer);
  return { left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` };
};

const Cut = ({ boss, layer, is = '', style }: { boss: string; layer: string; is?: string; style?: CSSProperties }) => (
  <img className={is} src={bossLayer(boss, layer)} alt="" decoding="sync" draggable={false} style={{ ...placeOf(boss, layer), ...style }} />
);

/** Cloud shadow and then sun, crossing one layer and nothing behind it. */
function Cast({ boss, layer }: { boss: string; layer: string }) {
  const place = placeOf(boss, layer);
  const mask = `url(${bossLayer(boss, layer)})`;
  return (
    <span className="boss-cast" style={{ ...place, maskImage: mask, WebkitMaskImage: mask }}>
      <i style={{ left: px(-16 * bossLayerPlace(boss, layer)[0]) }} />
    </span>
  );
}

interface TileProps {
  of: string;
  top?: number;
  /** One tile, in the painting's own 1600 by 900. */
  size?: [number, number];
  /** Which way it goes, in whole tiles, so it always meets itself. */
  go: [number, number];
  secs: number;
  opacity?: number;
}

/** Mist, cloud, rain or motes: one picture repeated, going past without an end. */
function Tile({ of, top = 0, size = [1800, 330], go: [x, y], secs, opacity = 1 }: TileProps) {
  const [w, h] = size;
  const across = Math.ceil(1800 / w) + Math.abs(x);
  const down = y ? Math.ceil(1000 / h) + Math.abs(y) : 1;
  return (
    <span className="boss-tile" style={vars({
      left: px(-100 - (x > 0 ? x * w : 0)), top: px(top - (y > 0 ? y * h : 0) - (y ? 50 : 0)), width: px(across * w), height: px(down * h),
      backgroundImage: `url(${of})`, backgroundSize: `${px(w)} ${px(h)}`, opacity,
      '--x': px(x * w), '--y': px(y * h), '--secs': `${secs}s`,
    })} />
  );
}

const Ray = ({ from, to, late, strength = 1 }: { from: number; to: number; late: number; strength?: number }) => (
  <span className="boss-ray" style={{ opacity: strength }}><i style={vars({ '--from': px(from), '--to': px(to), animationDelay: `${late}s` })} /></span>
);

interface WavesProps {
  boss: string;
  layer: string;
  /** How far it swings at its left (or top) end and at the other. */
  swing: [number, number];
  /** How much of a whole wave it holds. A minus sign sends the wave the other way. */
  length: number;
  secs: number;
  strips?: number;
  /** Rows that sway sideways, for what rises, instead of columns that rise and fall. */
  rows?: boolean;
}

/** Cloth, hair or smoke: strips that lean to meet their neighbors, so one unbroken wave runs along it. */
function Waves({ boss, layer, swing: [near, far], length, secs, strips = 8, rows = false }: WavesProps) {
  const [, , width, height] = bossLayerPlace(boss, layer);
  const span = (rows ? height * 9 : width * 16) / strips;
  /** Where one join stands, as so much of a sine and so much of a cosine. */
  const join = (n: number) => {
    const at = n / strips;
    const reach = near + (far - near) * at;
    const turn = 2 * Math.PI * length * at;
    return [reach * Math.cos(turn), -reach * Math.sin(turn)] as const;
  };
  return (
    <span style={placeOf(boss, layer)}>
      {Array.from({ length: strips }, (_, n) => {
        const [a, b] = [join(n), join(n + 1)];
        const lean = (i: 0 | 1) => `${((b[i] - a[i]) / span) * (180 / Math.PI)}deg`;
        const share = 100 / strips;
        return (
          <span key={n} className={`boss-strip${rows ? ' is-row' : ''}`} style={vars({
            ...(rows ? { top: `${n * share}%`, height: `calc(${share}% + 2px)`, width: '100%' } : { left: `${n * share}%`, width: `calc(${share}% + 2px)`, height: '100%' }),
            '--a': px((a[0] + b[0]) / 2), '--b': px((a[1] + b[1]) / 2), '--c': lean(0), '--d': lean(1), '--secs': `${secs}s`,
          })}>
            <img src={bossLayer(boss, layer)} alt="" decoding="sync" draggable={false} style={rows
              ? { width: '100%', height: px(height * 9), top: px(-n * span), left: 0 }
              : { height: '100%', width: px(width * 16), left: px(-n * span), top: 0 }} />
          </span>
        );
      })}
    </span>
  );
}

const Glow = ({ at: [x, y, w, h], is }: { at: [number, number, number, number]; is: string }) => (
  <span className={`boss-glow ${is}`} style={{ left: px(x), top: px(y), width: px(w), height: px(h) }} />
);

const FLOCK = [[60, 78, 0.9, 0.5], [16, 92, 1.05, 0.64], [-34, 118, 0.8, 0.8], [104, 104, 0.95, 0.64], [142, 132, 0.75, 0.5], [-78, 150, 0.7, 0.8], [186, 168, 0.85, 0.64]] as const;
const Flock = () => (
  <span className="boss-flock">
    {FLOCK.map(([x, y, scale, beat], n) => (
      <span key={x} className="boss-bird" style={vars({ left: px(x), top: px(y), scale, animationDelay: `${n * -0.37}s` })}>
        <i style={vars({ '--beat': `${beat}s`, animationDelay: `${n * -0.23}s` })} /><i className="is-right" style={vars({ '--beat': `${beat}s`, animationDelay: `${n * -0.23}s` })} />
      </span>
    ))}
  </span>
);

const STONES = [[-90, -420, 0], [-40, 310, 0.18], [20, 260, 0.3], [-30, -330, 0.42], [-130, -600, 0.1]] as const;
const all = (name: string) => bossLayer('all', name);

function StoneTitan({ boss }: { boss: string }) {
  const fall = `url(${bossLayer(boss, 'fall')})`;
  return (
    <>
      <View depth={-1.3}><Cut boss={boss} layer="sky" /><Ray from={180} to={420} late={0} /><Ray from={520} to={330} late={-5} /></View>
      <View depth={-1}><Flock /></View>
      <View depth={-0.8}><Tile of={all('mist0')} top={300} go={[-1, 0]} secs={16} opacity={0.7} /></View>
      <View depth={-0.35}>
        <Way is="is-leaning"><Way is="is-heaving">
          <Cut boss={boss} layer="body" />
          <Cast boss={boss} layer="body" />
          <span className="boss-fall" style={{ ...placeOf(boss, 'fall'), maskImage: fall, WebkitMaskImage: fall }}><i style={{ backgroundImage: `url(${all('water')})` }} /></span>
          <span className="boss-spray" />
          <Way is="is-looking"><Cut boss={boss} layer="head" /><Cast boss={boss} layer="head" /></Way>
        </Way></Way>
      </View>
      <View depth={0.3}><Tile of={all('mist1')} top={470} size={[1800, 300]} go={[1, 0]} secs={16} opacity={0.75} /></View>
      <View depth={0.8}><Cut boss={boss} layer="ridge" /></View>
      <View depth={1.5}>
        <Way is="is-jolted">
          <Cut boss={boss} layer="rock" />
          <span className="boss-under" />
          {STONES.map(([x, turn, late], n) => <Cut key={x} boss={boss} layer={`stone${n}`} is="boss-stone" style={vars({ '--x': px(x), '--turn': `${turn}deg`, animationDelay: `${late - 2}s` })} />)}
          <Way is="is-gripping"><Cut boss={boss} layer="hand" /></Way>
          <Cut boss={boss} layer="near" />
        </Way>
      </View>
      <View depth={1.7}><Ray from={-60} to={150} late={-3} strength={0.3} /><Tile of={all('motes')} size={[800, 450]} go={[1, -1]} secs={16} opacity={0.6} /></View>
      <View depth={2.6}><Tile of={all('mist0')} top={640} size={[1800, 400]} go={[-1, 0]} secs={8} opacity={0.55} /></View>
    </>
  );
}

function Seraph({ boss }: { boss: string }) {
  const stream = bossLayer(boss, 'stream');
  return (
    <>
      <View depth={-1.6}><Cut boss={boss} layer="sky" /><Ray from={420} to={700} late={0} /><Ray from={900} to={680} late={-5} /></View>
      <View depth={-1}><Tile of={stream} top={330} size={[1600, 480]} go={[1, 0]} secs={16} opacity={0.6} /></View>
      <View depth={-0.7}><Cut boss={boss} layer="clouds" /></View>
      <View depth={-0.2}>
        <Way is="is-hovering"><Way is="is-tilting">
          {['high', 'low', 'mid'].map((pair) => ['left', 'right'].map((side) => (
            <Way key={pair + side} is={`is-wing is-${pair} is-${side}`}><Cut boss={boss} layer={`${pair}-${side}`} /><Cast boss={boss} layer={`${pair}-${side}`} /></Way>
          )))}
          <Way is="is-braced"><Cut boss={boss} layer="figure" /><Cast boss={boss} layer="figure" /></Way>
        </Way></Way>
      </View>
      <View depth={1.4}><Tile of={all('motes')} size={[800, 450]} go={[-1, 1]} secs={8} opacity={0.75} /></View>
      <View depth={2.2}><Tile of={stream} top={700} size={[1600, 400]} go={[-1, 0]} secs={8} opacity={0.85} /></View>
    </>
  );
}

function IronBear({ boss }: { boss: string }) {
  return (
    <>
      <View depth={-1.3}><Cut boss={boss} layer="sky" /><Ray from={330} to={620} late={-2} strength={0.5} /></View>
      <View depth={-0.9}><Tile of={all('cold1')} top={330} size={[1800, 330]} go={[1, 0]} secs={16} opacity={0.6} /></View>
      <View depth={-0.6}><Tile of={all('rain')} size={[800, 450]} go={[-1, 7]} secs={4} opacity={0.5} /></View>
      <View depth={0.3}>
        <Cut boss={boss} layer="ground" />
        <Way is="is-shouldering"><Way is="is-chesting">
          <Cut boss={boss} layer="body" /><Cast boss={boss} layer="body" />
          <Way is="is-lowering">
            <Cut boss={boss} layer="head" /><Cast boss={boss} layer="head" />
            <span className="boss-breath" /><span className="boss-breath is-right" />
          </Way>
        </Way></Way>
      </View>
      <View depth={1.4}><Tile of={all('cold0')} top={690} size={[1800, 330]} go={[-1, 0]} secs={16} opacity={0.6} /></View>
      <View depth={2}><Tile of={all('rain')} size={[1200, 675]} go={[-1, 7]} secs={4} opacity={0.75} /></View>
    </>
  );
}

function BloodCountess({ boss }: { boss: string }) {
  return (
    <>
      <View depth={-1.3}><Cut boss={boss} layer="sky" /></View>
      <View depth={-1}><Flock /></View>
      <View depth={-0.8}><Tile of={all('cold0')} top={420} size={[1800, 420]} go={[-1, 0]} secs={16} opacity={0.6} /></View>
      <View depth={-0.2}>
        <Way is="is-swaying"><Way is="is-drawing">
          <Waves boss={boss} layer="cape-left" swing={[26, 3]} length={-0.9} secs={4} />
          <Waves boss={boss} layer="cape-right" swing={[3, 26]} length={0.9} secs={4} />
          <Waves boss={boss} layer="hair-left" swing={[20, 1]} length={-1} secs={4} />
          <Waves boss={boss} layer="hair-right" swing={[1, 20]} length={1} secs={4} />
          <Cut boss={boss} layer="body" /><Cast boss={boss} layer="body" />
          <Waves boss={boss} layer="ribbon" swing={[13, 16]} length={1.5} secs={4} strips={16} />
        </Way></Way>
      </View>
      <View depth={2}><Tile of={all('cold1')} top={690} size={[1800, 330]} go={[1, 0]} secs={8} opacity={0.6} /></View>
    </>
  );
}

const ARMS = ['high-left', 'low-left', 'high-right', 'low-right'];
function ForgeGolem({ boss }: { boss: string }) {
  return (
    <>
      <View depth={-1}>
        <Cut boss={boss} layer="sky" />
        <Glow at={[330, 180, 940, 860]} is="is-furnace" /><Glow at={[480, 360, 640, 560]} is="is-furnace is-core" />
      </View>
      <View depth={-0.7}><Tile of={all('embers')} size={[800, 450]} go={[1, -2]} secs={8} /></View>
      <View depth={0.2}>
        <Cut boss={boss} layer="bench" />
        <Way is="is-stoking">
          <Waves boss={boss} layer="smoke" swing={[30, 2]} length={-1} secs={4} rows />
          {ARMS.map((arm) => <Way key={arm} is={`is-arm is-${arm}`}><Way is="is-tool"><Cut boss={boss} layer={`${arm}-tool`} /></Way><Cut boss={boss} layer={`${arm}-arm`} /></Way>)}
          <Cut boss={boss} layer="body" /><Cast boss={boss} layer="body" />
        </Way>
        <Glow at={[400, 700, 760, 230]} is="is-hot" />
        <Cut boss={boss} layer="sword" /><Cast boss={boss} layer="sword" />
      </View>
      <View depth={1.6}><Tile of={all('embers')} size={[1200, 675]} go={[-1, -1]} secs={8} /></View>
      <View depth={2.2}><Tile of={all('mist1')} top={740} size={[1800, 300]} go={[1, 0]} secs={16} opacity={0.3} /></View>
    </>
  );
}

function Frostwarden({ boss }: { boss: string }) {
  return (
    <>
      <View depth={-1.3}><Cut boss={boss} layer="sky" /></View>
      <View depth={-0.8}><Tile of={all('snow')} size={[800, 450]} go={[-1, 1]} secs={16} opacity={0.7} /></View>
      <View depth={-0.5}><Cut boss={boss} layer="ice" /><Cast boss={boss} layer="ice" /></View>
      <View depth={0.1}>
        <Way is="is-waking"><Cut boss={boss} layer="torso" /><Cast boss={boss} layer="torso" /><Way is="is-watching"><Cut boss={boss} layer="helm" /><Cast boss={boss} layer="helm" /></Way></Way>
      </View>
      <View depth={0.5}><Tile of={all('cold0')} top={560} size={[1800, 330]} go={[-1, 0]} secs={16} opacity={0.5} /></View>
      <View depth={0.8}><Way is="is-gathering"><Cut boss={boss} layer="arms" /><Cast boss={boss} layer="arms" /></Way></View>
      <View depth={1.6}><Tile of={all('snow')} size={[1200, 675]} go={[-1, 1]} secs={8} /></View>
      <View depth={2.4}><Tile of={all('cold1')} top={680} size={[1800, 340]} go={[1, 0]} secs={8} opacity={0.7} /></View>
    </>
  );
}

const MOSS = { left: ['a', 'b'], right: ['c', 'd'], trunk: ['e', 'f', 'g'] };
const Moss = ({ boss, on }: { boss: string; on: keyof typeof MOSS }) => MOSS[on].map((n) => <Way key={n} is={`is-moss is-moss-${n}`}><Cut boss={boss} layer={`moss-${n}`} /></Way>);
function BlightTreant({ boss }: { boss: string }) {
  return (
    <>
      <View depth={-1.3}><Cut boss={boss} layer="sky" /><Ray from={300} to={560} late={0} /><Ray from={760} to={560} late={-5} strength={0.7} /></View>
      <View depth={-0.9}><Tile of={all('cold1')} top={420} size={[1800, 380]} go={[1, 0]} secs={16} opacity={0.5} /></View>
      <View depth={-0.6}><Tile of={all('fireflies')} size={[640, 360]} go={[-1, 0]} secs={16} opacity={0.8} /></View>
      <View depth={0.2}>
        <Cut boss={boss} layer="ground" />
        <Way is="is-creaking"><Way is="is-rooted">
          <Way is="is-crown is-crown-left"><Cut boss={boss} layer="crown-left" /><Moss boss={boss} on="left" /></Way>
          <Way is="is-crown is-crown-right"><Cut boss={boss} layer="crown-right" /><Moss boss={boss} on="right" /></Way>
          <Cut boss={boss} layer="trunk" /><Cast boss={boss} layer="trunk" /><Moss boss={boss} on="trunk" />
          <Way is="is-peering"><Cut boss={boss} layer="mask" /></Way>
        </Way></Way>
      </View>
      <View depth={1.3}><Tile of={all('fireflies')} size={[800, 450]} go={[1, -1]} secs={16} /></View>
      <View depth={2.2}><Tile of={all('cold0')} top={680} size={[1800, 360]} go={[-1, 0]} secs={8} opacity={0.5} /></View>
    </>
  );
}

const PAINTINGS: Record<string, typeof Seraph> = {
  'stone-titan': StoneTitan, seraph: Seraph, 'iron-bear': IronBear, 'blood-countess': BloodCountess,
  'forge-golem': ForgeGolem, frostwarden: Frostwarden, 'blight-treant': BlightTreant,
};

/** A boss in battle: its painting in layers, each moving at its own depth. */
export const BossPainting = memo(function BossPainting({ boss }: { boss: string }) {
  const Painting = PAINTINGS[boss];
  return Painting ? <span className={`boss-painting is-${boss}`}><span className="boss-scene"><Painting boss={boss} /></span></span> : null;
});
