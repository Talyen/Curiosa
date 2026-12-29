import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef } from 'react';
import { swatchArt } from '../preload';

/**
 * The graphics card needs a separate program for each shape, by how the piece of picture it lies in is drawn:
 * plainly, smoothed because a drawn line shares it, or patched where something in it changed. Which one a card or
 * a button gets depends on what happens to be near it, so playing scenes finds them only by luck. This
 * sheet lays every shape in every setting instead. `npm run perf -- --built` lists any it still misses.
 */
const gradient = (stops: number, shape = 'linear') => (
  `${shape}-gradient(${Array.from({ length: stops }, (_, i) => `rgb(${40 * i % 255} 120 90 / ${i % 2 ? 0.9 : 0.5})`).join(', ')})`
);
const FILTERS = [
  'brightness(0.7)', 'brightness(0.74) saturate(0.8)', 'grayscale(1) brightness(1.7)', 'sepia(0.9) saturate(5) hue-rotate(-25deg) brightness(1.3)',
  'blur(1px) sepia(0.6) brightness(1.2)', 'blur(3px)', 'blur(9px) sepia(1)', 'blur(14px) saturate(1.25)', 'brightness(0) opacity(0.55)',
  'drop-shadow(0 0 1px black)', 'drop-shadow(1px 3px 2px rgb(0 0 0 / 0.5))', 'drop-shadow(0 0 3px red) drop-shadow(0 0 7px red)', 'brightness(1.5) drop-shadow(0 0 7px gold)',
  'drop-shadow(0 8px 24px black)', 'drop-shadow(0 2px 60px black)',
];
const Box = ({ children, ...style }: CSSProperties & { children?: ReactNode }) => <i style={style}>{children}</i>;
const Line = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <path d="M2 4C9 20 14 1 22 19" strokeWidth="2" />
    <path d="M3 3 21 5 12 21Z M8 7 16 8 12 15Z" fill="currentColor" fillRule="evenodd" stroke="none" />
    <path d="M4 12a8 8 0 0 1 16 0c0 6-9 2-16 0" fill="currentColor" opacity="0.5" />
    <path d="M1 9 9 8 12 1 15 8 23 9 17 14 19 23 12 18 5 23 7 14Z" fill="currentColor" fillOpacity="0.4" stroke="none" />
    <path d="M1 9 23 9 5 23 12 1 19 23Z" fill="currentColor" fillOpacity="0.4" fillRule="evenodd" stroke="none" />
    <circle cx="12" cy="12" r="6" /><rect x="4" y="4" width="9" height="7" rx="2" />
  </svg>
);

/** A rounded edge that cuts across what is in it. One that only surrounds it needs nothing special. */
const Cut = ({ children, ...style }: CSSProperties & { children?: ReactNode }) => (
  <Box borderRadius={9} overflow="hidden"><Box inset="-4px 8px 8px -4px" {...style}>{children}</Box></Box>
);

function shapes(art: string, shared: boolean): ReactNode[] {
  const picture = <img src={art} alt="" />;
  const fills = ['rgb(200 90 40)', 'rgb(200 90 40 / 0.5)', gradient(3), gradient(4, 'radial'), `center / cover url("${art}")`];
  const effects = [<b key="fill" />, <b key="picture">{picture}</b>, <b key="line"><Line /></b>];
  return [
    ...fills.flatMap((background) => [
      <Box background={background} />,
      <Box background={background} borderRadius={8} />,
      <Cut background={background} />,
      <Cut background={background} borderRadius={7} />,
      <Cut background={background} borderRadius="50% 30%" />,
    ]),
    // Gradients of many colors are only ever drawn plainly.
    ...(shared ? [] : [gradient(7), gradient(12), gradient(7, 'radial')]).flatMap((background) => [<Box background={background} />, <Box background={background} borderRadius={8} />]),
    <Box background={fills[0]} opacity={0.6} borderRadius={8} />,
    <Box>{picture}</Box>,
    <Box opacity={0.6}>{picture}</Box>,
    <Cut>{picture}</Cut>,
    <Cut transform="rotate(5deg)">{picture}</Cut>,
    <Cut transform="rotate(5deg)" background={fills[0]} />,
    <Cut transform="rotate(5deg)" background={fills[1]} />,
    <Cut transform="rotate(5deg)" background={fills[2]} />,
    <Cut borderRadius={7} border="2px solid rgb(240 230 200 / 0.6)" />,
    <Cut borderRadius="8px 3px" border="2px solid" borderColor="red blue" />,
    <Cut><Line /></Cut>,
    <Cut fontSize={60}>g</Cut>,
    <Box borderRadius={8} overflow="hidden" opacity={0.6}>{picture}<Line />A</Box>,
    <Box borderRadius={8} border="2px solid rgb(240 230 200 / 0.6)" />,
    <Box borderRadius={8} border="2px dashed rgb(240 230 200 / 0.6)" />,
    <Box borderRadius="8px 3px" border="2px solid" borderColor="red blue" />,
    <Box borderRadius={8} boxShadow="0 4px 9px rgb(0 0 0 / 0.5), 0 0 0 2px white" />,
    <Box borderRadius={8} boxShadow="inset 0 0 12px 3px white, 0 0 20px red" />,
    <Box borderRadius={8} overflow="hidden"><Box boxShadow="0 4px 9px rgb(0 0 0 / 0.5)" inset={9} borderRadius={4} /></Box>,
    ...['rgb(200 90 40)', gradient(4), 'none'].flatMap((background) => ['0 4px 9px rgb(0 0 0 / 0.5)', '0 0 0 2px white', 'inset 0 0 9px white'].flatMap((boxShadow) => [
      <Box background={background} boxShadow={boxShadow} inset={7} />,
      <Box background={background} boxShadow={boxShadow} inset={7} borderRadius={5} />,
      <Cut background={background} boxShadow={boxShadow} borderRadius={5} />,
      <Cut background={background} boxShadow={boxShadow} />,
    ])),
    ...[2, 14, 40, 90].flatMap((blur) => [7, '50% 20%', '2px 9px'].flatMap((borderRadius) => [
      <Box borderRadius={borderRadius} boxShadow={`0 4px ${blur}px rgb(0 0 0 / 0.5)`} inset={6} />,
      <Box borderRadius={borderRadius} boxShadow={`inset 0 0 ${blur}px rgb(0 0 0 / 0.5)`} />,
      <Box textShadow={`0 2px ${blur}px black`}>Ag</Box>,
    ])),
    <Box>Ag</Box>,
    <Box opacity={0.5}>Ag</Box>,
    <Box fontSize={90} textShadow="0 2px 6px black">A</Box>,
    <Box fontSize={320}>g</Box>,
    <Box borderRadius={8} overflow="hidden">Ag<Box fontSize={320}>g</Box></Box>,
    <Line />,
    <Box borderRadius="50% 20% 60%" overflow="hidden">{picture}<Line /></Box>,
    ...effects.flatMap((inside) => [
      ...FILTERS.flatMap((filter) => [<Box filter={filter}>{inside}</Box>, <Box filter={filter} opacity={0.6} inset={5}>{inside}</Box>]),
      <Box filter={FILTERS[1]} opacity={0.6} borderRadius={8} overflow="hidden">{inside}</Box>,
      ...[undefined, 'rotate(5deg)'].flatMap((transform) => [
        <Box transform={transform} opacity={0.6}>{inside}<Line /></Box>,
        <Cut transform={transform}>{inside}</Cut>,
        <Cut transform={transform} filter={FILTERS[1]}>{inside}</Cut>,
        <Cut transform={transform} opacity={0.6}>{inside}<Line /></Cut>,
        <Cut transform={transform} opacity={0.6} filter={FILTERS[4]}>{inside}</Cut>,
        <Cut transform={transform} mixBlendMode="color">{inside}<Line /></Cut>,
        <Cut transform={transform} mixBlendMode="lighten">{inside}<Line /></Cut>,
      ]),
      // A group is drawn apart and laid back, which goes differently for a whole number of dots and for part of one.
      ...[1, 0.6].flatMap((opacity) => ['1px', '5px 9px', '1.3px 2.7px', '6.4px 3.2px 1.1px 0.6px'].flatMap((inset) => [
        <Box inset={inset} opacity={opacity} isolation="isolate">{inside}<Line /></Box>,
        <Box inset={inset} opacity={opacity} borderRadius={6} overflow="hidden" isolation="isolate">{inside}<Line /></Box>,
        <Cut opacity={opacity} isolation="isolate"><Box inset={inset} opacity={0.8} borderRadius={6} overflow="hidden">{inside}<Line /></Box></Cut>,
      ])),
      <Box mixBlendMode="color" borderRadius={8} overflow="hidden">{inside}</Box>,
      <Box mixBlendMode="lighten" borderRadius={8}>{inside}</Box>,
      <Box clipPath="inset(0 0 40% 0)">{inside}</Box>,
      <Box clipPath="inset(0 0 40% 0)" filter={FILTERS[2]}>{inside}</Box>,
      <Box maskImage="linear-gradient(to top, transparent 0 48%, black 55%)">{inside}</Box>,
      <Box padding={3} mask="linear-gradient(black 0 0) content-box exclude, linear-gradient(black 0 0)">{inside}</Box>,
      <Box padding={3} mask="linear-gradient(black, black) content-box, linear-gradient(black, rgb(0 0 0 / 0.5))" maskComposite="exclude">{inside}</Box>,
      <Box mask="linear-gradient(black, black) no-clip subtract, linear-gradient(to right, black, transparent) 0 0 / 9px 100% no-repeat no-clip, linear-gradient(to right, transparent, black) 100% 0 / 9px 100% no-repeat no-clip">{inside}</Box>,
    ]),
    ...['color', 'lighten'].flatMap((mixBlendMode) => [fills[0], fills[2]].map((background) => (
      <Box borderRadius={8} overflow="hidden">{picture}<Box background={background} mixBlendMode={mixBlendMode as 'color'} borderRadius={4} /></Box>
    ))),
  ];
}

/** Tall strips that run off every tile they cross, since what is cut short is laid back differently. */
function strips(art: string): ReactNode[] {
  const inside = <><b /><img src={art} alt="" /><Line /></>;
  return [
    ...[1, 0.6].flatMap((opacity) => [undefined, FILTERS[0], FILTERS[1], FILTERS[9], FILTERS[13]].map((filter) => (
      <Box opacity={opacity} filter={filter} isolation="isolate">{inside}</Box>
    ))),
    <Box opacity={0.6} borderRadius={8} overflow="hidden">{inside}</Box>,
    <Box borderRadius={8} overflow="hidden"><Box opacity={0.6} inset="-4px 8px 8px -4px">{inside}</Box></Box>,
    <Box borderRadius={8} overflow="hidden"><Box opacity={0.6} inset="-4px 8px 8px -4px" rotate="1deg">{inside}</Box></Box>,
    <Box borderRadius={8} overflow="hidden"><Box background="rgb(200 90 40 / 0.5)" inset="-4px 8px 8px -4px" rotate="1deg" /></Box>,
    <Box mixBlendMode="color">{inside}</Box>,
    <Box mixBlendMode="lighten">{inside}</Box>,
    <Box writingMode="vertical-rl" fontSize={32} textShadow="0 2px 10px black">{'Flush '.repeat(20)}</Box>,
    <Box writingMode="vertical-rl" fontSize={32} textShadow="0 4px 16px black, 0 0 22px red">{'Flush '.repeat(20)}</Box>,
  ];
}

/** Shapes in layers of their own, as anything that moves is. */
function moving(art: string): ReactNode[] {
  const picture = <img src={art} alt="" />;
  return [
    ...[1, 0.6].flatMap((opacity) => [undefined, 'translate(0.4px, 0.3px)', 'scale(1.1)', 'rotate(4deg)'].flatMap((transform) => [
      <Box borderRadius={8} overflow="hidden" opacity={opacity} willChange="opacity"><Box willChange="transform" transform={transform}>{picture}</Box></Box>,
      <Box borderRadius={8} overflow="hidden"><Box willChange="transform, opacity" opacity={opacity} transform={transform}>{picture}</Box></Box>,
      <Box opacity={opacity} willChange="transform, opacity" transform={transform}>{picture}<Line /></Box>,
      <Box opacity={opacity} willChange="transform, opacity, filter" filter={FILTERS[0]} transform={transform}>{picture}<Line /></Box>,
      <Box opacity={opacity} willChange="transform, opacity, filter" filter={FILTERS[1]} transform={transform}>{picture}<Line /></Box>,
      <Box opacity={opacity} willChange="transform, opacity, filter" filter={FILTERS[9]} transform={transform}>{picture}<Line /></Box>,
    ])),
  ];
}

/** Changes to a shared page, and the frames between them. A tile is only patched once the screen has let go of it. */
const PATCHES = 5;
const PATCH_FRAMES = 3;
const TURNS = [undefined, 'is-scaled', 'is-turned'];
// Group related shapes together. Scattering every filter, clip and shadow
// across the first frame makes the GPU compile almost all of them at once.
// Later passes can reuse those programs. Keep the large layers separate.
const PAGES = [false, true].flatMap((shared) => TURNS.flatMap((turn, angle) => {
  const parts = angle ? 6 : shared ? 12 : 96;
  return Array.from({ length: parts + 1 }, (_, part) => ({ shared, turn, part, parts, angle }));
}));
export const SWATCH_PAGES = PAGES.length;

/** Long enough for the patches, which start once a tile has been drawn a few times. */
export const swatchTime = (page: number) => (PAGES[page]?.shared ? 300 : 65);

/**
 * One page of the sheet: every shape at one angle. On the first pages each is alone in its tile. On the rest they
 * share one large layer with drawn lines, and a dot by each keeps changing, so the tiles are patched. The margin
 * never changes, since a tile that changes all over is drawn afresh.
 */
export function Swatches({ page }: { page: number }) {
  const { shared, turn, part, parts, angle } = PAGES[page]!;
  const art = swatchArt(0);
  const all = useMemo(() => shared ? shapes(art, true) : [...shapes(art, false), ...moving(art)], [art, shared]);
  const from = Math.floor(all.length * part / parts);
  const to = Math.floor(all.length * (part + 1) / parts);
  const extras = part === parts;
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!shared && !extras) return;
    // Counted in frames that were drawn, since a sheet that has to wait for its programs would miss timed changes.
    let left = PATCHES * PATCH_FRAMES;
    let next = 0;
    const touch = () => {
      sheet.current?.style.setProperty('--touch', String(Math.floor(left / PATCH_FRAMES) % 3 / 10));
      if (left-- > 0) next = requestAnimationFrame(touch);
    };
    next = requestAnimationFrame(touch);
    return () => cancelAnimationFrame(next);
  }, [shared, extras, page]);
  return (
    <div key={page} ref={sheet} className={`swatches ${shared ? 'is-shared' : ''}`}>
      {/* Some of these split the drawing of a tile in two. Only what comes after them is drawn in the second part. */}
      {shared && [3, 9, 15, 21, 27, 33, 39].map((i) => <span key={`first-${i}`}><Line /><em>{all[i]}</em><u /></span>)}
      {all.slice(from, to).map((shape, i) => (
        <span key={i}>{shared && <Line />}<em className={turn}>{shape}</em>{shared && <u />}</span>
      ))}
      {/* Glowing words, large enough for the glow to be drawn small and stretched. */}
      {!shared && extras && [18, 30, 44, 64].flatMap((fontSize) => ['0 2px 10px black', '0 4px 16px black, 0 0 22px red'].map((textShadow) => (
        <span key={fontSize + textShadow} className="is-wide"><em className={turn} style={{ fontSize, textShadow }}>Flush {fontSize}</em></span>
      )))}
      {extras && <div className="swatch-strips">
        {strips(art).map((strip, i) => <span key={i}>{shared && <Line />}<em className={turn}>{strip}</em>{shared && <u />}</span>)}
      </div>}
      {/* A picture first drawn large is prepared again when it is drawn small. */}
      {!shared && extras && <img className="swatch-shrinking" src={swatchArt(angle + 1)} alt="" />}
    </div>
  );
}
