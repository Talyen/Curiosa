import { useId } from 'react';
import type { Relic } from '../game/types';
import { RelicIcon } from './RelicIcon';

// Stable game IDs predate several of the Curios' current names.
const portraits: Partial<Record<string, string>> = {
  'ember-signet': new URL('../assets/curios/pyre-heart.webp', import.meta.url).href,
  'glacial-prism': new URL('../assets/curios/frostbite-prism.webp', import.meta.url).href,
  'thornwood-idol': new URL('../assets/curios/overgrowth-idol.webp', import.meta.url).href,
  'astral-astrolabe': new URL('../assets/curios/astral-astrolabe.webp', import.meta.url).href,
  'dragonscale-brooch': new URL('../assets/curios/archmages-signet.webp', import.meta.url).href,
  'sovereign-crown': new URL('../assets/curios/royal-decree.webp', import.meta.url).href,
  'twin-fang-dagger': new URL('../assets/curios/twin-fang.webp', import.meta.url).href,
  'runic-compass': new URL('../assets/curios/wayfarer-compass.webp', import.meta.url).href,
  'elemental-chalice': new URL('../assets/curios/elemental-chalice.webp', import.meta.url).href,
  'prismatic-lens': new URL('../assets/curios/prismatic-lens.webp', import.meta.url).href,
  'alchemist-flask': new URL('../assets/curios/hoarders-satchel.webp', import.meta.url).href,
  'empty-quiver': new URL('../assets/curios/empty-quiver.webp', import.meta.url).href,
  'obsidian-hourglass': new URL('../assets/curios/hourglass.webp', import.meta.url).href,
  'gilded-coinpurse': new URL('../assets/curios/gilded-purse.webp', import.meta.url).href,
  'bloodstone-ring': new URL('../assets/curios/bane-signet.webp', import.meta.url).href,
  'lone-wolf': new URL('../assets/curios/lone-wolf.webp', import.meta.url).href,
  'ward-breaker': new URL('../assets/curios/ward-breaker.webp', import.meta.url).href,
  'hunters-ledger': new URL('../assets/curios/hunters-ledger.webp', import.meta.url).href,
  'winnowing-fan': new URL('../assets/curios/winnowing-fan.webp', import.meta.url).href,
  'sundial': new URL('../assets/curios/sundial.webp', import.meta.url).href,
  'mimics-tooth': new URL('../assets/curios/mimics-tooth.webp', import.meta.url).href,
  'collectors-loupe': new URL('../assets/curios/collectors-loupe.webp', import.meta.url).href,
  'curators-seal': new URL('../assets/curios/curators-seal.webp', import.meta.url).href,
  'pincushion': new URL('../assets/curios/pincushion.webp', import.meta.url).href,
  'assayers-scale': new URL('../assets/curios/assayers-scale.webp', import.meta.url).href,
  'glaziers-kiln': new URL('../assets/curios/glaziers-kiln.webp', import.meta.url).href,
  'amber-matrix': new URL('../assets/curios/amber-matrix.webp', import.meta.url).href,
  'chimera-crest': new URL('../assets/curios/chimera-crest.webp', import.meta.url).href,
  'velvet-cord': new URL('../assets/curios/velvet-cord.webp', import.meta.url).href,
};

export function OwnedCurio({ relic }: { relic: Relic }) {
  const art = portraits[relic.id];
  return (
    <div className="relic-art-inner">
      {art ? (
        <img className="card-illustration" src={art} alt="" draggable={false} />
      ) : (
        <div className="relic-art-frame">
          <RelicIcon name={relic.icon} size={36} />
        </div>
      )}
      <div className="relic-art-name">{relic.name}</div>
    </div>
  );
}

// Small enamel illustrations, sharing a brass setting and a cut-stone palette.
function Specimen({ relic, enamel }: { relic: Relic; enamel: string }) {
  const ivory = '#fff2cf';
  const ink = '#372733';
  const gem = <path fill={enamel} d="M50 27 64 43 50 59 36 43Z" />;
  switch (relic.id) {
    case 'obsidian-hourglass':
      return <g transform="rotate(12 50 50)">
        <path d="M24 18h6v64h-6zm46 0h6v64h-6z" />
        <path fill="#a2dcd5" d="M32 18h36c0 26-15 25-15 32s15 6 15 32H32c0-26 15-25 15-32S32 44 32 18Z" />
        <path fill={enamel} stroke="none" d="M37 31h26L50 49ZM35 78l15-13 15 13Z" />
        <path d="M50 48v19" stroke={relic.accent} strokeDasharray="2 3"/>
        <path d="M19 12h62v8l-8 3H27l-8-3zm0 76h62v-8l-8-3H27l-8 3z" />
        <path d="M37 26q1 8 5 11m-5 32 4-7" stroke={ivory} />
      </g>;
    case 'dragonscale-brooch':
      return <>
        <circle cx="50" cy="53" r="33" />
        <circle cx="50" cy="53" r="24" fill={ink} />
        <path d="M16 49 8 27l25 10L50 8l17 29 25-10-8 22-13 10-21 33-21-33Z" />
        <path fill={enamel} d="m50 22 12 25-12 30-12-30Z" />
        <path fill={ink} d="m20 37 13 6 4 13zm60 0-13 6-4 13Z" />
        <path stroke={ivory} d="m50 32-7 15 6 9" fill="none" />
      </>;
    case 'bloodstone-ring':
      return <g transform="rotate(-24 50 50)">
        <path fillRule="evenodd" d="M19 56a31 33 0 1 0 62 0 31 33 0 1 0-62 0M31 58a19 23 0 1 1 38 0 19 23 0 1 1-38 0" />
        <path d="m15 31 12-2 8-16h30l8 16 12 2-10 26-14-11H39L25 57Z"/>
        <path fill={enamel} d="M29 29 39 12h22l10 17-11 20H40Z"/>
        <path fill="none" strokeWidth="1.5" d="m29 29 12-6 18 1 12 5-14 7H43zm12-6-2-11m20 12 2-12m-4 24 3 13M43 36l-3 13"/>
        <path stroke={ivory} d="m38 26 6-7h9"/>
      </g>;
    case 'twin-fang-dagger':
      return <g>{[1,-1].map(dir=><g key={dir} transform={dir===1?'':'translate(100 0) scale(-1 1)'}>
        <path d="M24 17 41 10l5 14-7 10-18 4Z"/>
        <path fill={ivory} d="m22 36 20-6q-4 33 18 52Q19 71 22 36Z"/>
        <path fill="#cd976b" strokeWidth="1" d="M24 36q4 32 36 46Q21 68 22 36Z"/>
        <path fill={enamel} d="m25 26 7-10 9 5-5 10Z"/>
      </g>)}</g>;
    case 'alchemist-flask':
      return <g transform="rotate(10 50 50)">
        <path d="M31 33Q35 3 50 11q18-8 19 22h-9q-4-19-10-15-8-4-10 15Z" />
        <path fill="#834324" d="m21 32-8 45q35 15 74 0l-8-45Z" />
        <path fill={enamel} d="M15 28Q50 18 85 28l-5 22-30 15-30-15Z" />
        <path d="M41 46h18v21l-9 6-9-6Z" /><circle cx="50" cy="57" r="4" fill={ink}/>
        <path d="m25 57-2 16m52-16 2 16" stroke={ivory} strokeDasharray="2 4" />
      </g>;
    case 'gilded-coinpurse':
      return <g transform="rotate(-8 50 50)">
        <path fill={enamel} d="M38 31 28 11l15 5 7-7 9 7 12-5-9 21q35 36 11 50-23 12-46 0-24-14 11-51Z"/>
        <path d="M33 26h34v9H33Zm5 9Q10 54 19 63M62 35q29 16 21 23" fill="none"/>
        <circle cx="50" cy="60" r="17"/><path fill={ink} d="m50 49 8 11-8 11-8-11Z"/>
        <ellipse cx="72" cy="83" rx="16" ry="5"/><ellipse cx="75" cy="77" rx="16" ry="5"/>
      </g>;
    case 'ember-signet':
      return <>
        <path fill={enamel} d="M50 90C2 66 24 40 27 31l9 12Q49 32 44 8q25 10 20 35l11-14q19 37-25 61Z"/>
        <path d="M50 80Q19 57 40 49l10 6 10-6Q81 57 50 80Z"/>
        <path fill={ivory} stroke="none" d="m52 22 6 16-8 8Z"/>
      </>;
    case 'prismatic-lens':
      return <>
        <path d="M52 61 62 51 90 79Q92 92 79 89Z" />
        <path fill={ink} d="M57 69 69 57l6 6-12 12Z" />
        <circle cx="40" cy="40" r="31" />
        <circle cx="40" cy="40" r="24" fill={enamel} />
        <path d="m39 21 5 14 15 5-15 5-5 14-5-14-14-5 14-5Z" fill={ivory} strokeWidth="1.5" />
        <path d="M22 31q4-7 10-9" fill="none" stroke={ivory} />
      </>;
    case 'glacial-prism':
      return <g transform="rotate(14 50 50)">
        <path fill={enamel} d="M50 5 78 34 69 73 50 95 31 73 22 34Z"/>
        <path fill="none" strokeWidth="1.5" d="M50 5 38 36l12 59 12-59ZM22 34l16 2 24 0 16-2M31 73l10-15 28 15"/>
        <path fill={ivory} stroke="none" d="m27 31 19-18-10 19Z"/>
        <path d="M17 42q33 16 66 0l-3 11q-30 13-60 0Z"/>
      </g>;
    case 'astral-astrolabe':
    case 'runic-compass':
      return <g transform="rotate(22 50 50)">
        <circle cx="50" cy="11" r="7"/><circle cx="50" cy="55" r="36"/>
        <circle cx="50" cy="55" r="29" fill={ink}/>
        <circle cx="50" cy="55" r="25" fill="none" stroke={ivory} strokeDasharray="1 5.54"/>
        <path fill={ivory} d="m50 24 6 25 19 6-19 6-6 25-6-25-19-6 19-6Z"/>
        <path fill={enamel} d="m50 24 6 31H44Z"/><circle cx="50" cy="55" r="5"/>
        {relic.icon==='sparkles' && <ellipse cx="50" cy="55" rx="46" ry="14" transform="rotate(-50 50 55)" fill="none" stroke={ivory}/>}
      </g>;
    case 'sovereign-crown':
      return <g transform="rotate(-15 50 50)">
        <path fill={ivory} d="M22 19h55l-4 58H19q10-29 3-58Z"/>
        <path d="M16 15h63q11 4 2 11H19q-6-3-3-11ZM15 72h59l4 10H17q-9-3-2-10Z"/>
        <path fill={enamel} d="M57 60 53 92l11-7 7 7 2-32Z"/>
        <path d="M31 38h35M31 46h29M31 54h15" strokeWidth="2"/>
        <circle fill={enamel} cx="65" cy="60" r="13"/><path d="m57 56 5 3 3-6 3 6 5-3-2 9H59Z" strokeWidth="1"/>
      </g>;
    case 'thornwood-idol':
      return <>
        <path fill={enamel} d="M49 48Q4 52 13 16q30 1 36 32Q36 16 68 6q10 26-19 42 13-34 41-26 0 33-41 26Z"/>
        <path d="M24 40h52L65 80 50 91 35 80Z"/>
        <path fill={ink} d="m31 50 15 6-8 7zm38 0-15 6 8 7zM43 75l7-6 7 6Z"/>
        <path fill={enamel} d="m50 33 7 9-7 10-7-10Z"/>
      </>;
    case 'elemental-chalice':
      return <>
        <path d="M23 21H8q0 35 30 31m39-31h15q0 35-30 31" fill="none" strokeWidth="6"/>
        <path d="M20 15h60q-1 40-25 44v15l18 8v5H27v-5l18-8V59Q21 55 20 15Z"/>
        <ellipse cx="50" cy="16" rx="30" ry="6" fill={ink}/>{gem}
      </>;
    case 'empty-quiver':
      return <g transform="rotate(25 50 50)">
        <path fill={enamel} d="M30 18h40L64 85H36Z"/>
        <path d="M26 13h48v12H26Zm7 63h34v11H33Z"/><ellipse cx="50" cy="13" rx="24" ry="6" fill={ink}/>
        <path d="m35 32 15 14 15-14v10L50 56 35 42Z"/>
      </g>;
    case 'lone-wolf':
      return <>
        <path fill={enamel} d="m14 10 21 15 15-6 15 6 21-15-6 36 6 19-15-6-21 31-21-31-15 6 6-19Z"/>
        <path d="m20 24 13 11-10 4zm60 0L67 35l10 4zM31 57l10-3 9 11 9-11 10 3-19 27Z"/>
        <path fill={ink} d="m27 44 15 4-3 4zm46 0-15 4 3 4zM43 68h14l-7 7Z"/>
      </>;
    case 'amber-matrix':
      return <g transform="rotate(-10 50 50)">
        <path fill={enamel} d="M50 10 82 28 84 68 50 90 16 68 18 28Z"/>
        <path fill="none" stroke={ivory} strokeWidth="2.4" d="M52 50c0-4-4-7-8-6-6 1-9 8-7 14 3 8 12 11 20 7 10-4 13-16 8-26-5-11-19-14-30-8"/>
        <path fill={ivory} stroke="none" d="m26 28 18-11-8 14Z" opacity=".75"/>
      </g>;
    case 'chimera-crest':
      return <>
        <path d="M22 14h56v36c0 22-28 38-28 38S22 72 22 50Z"/>
        <path fill="#ff5e42" stroke="none" d="M26 18h24v30H26Z"/>
        <path fill="#38bdf8" stroke="none" d="M50 18h24v30H50Z"/>
        <path fill="#34d399" stroke="none" d="M26 48h24v34C36 74 26 62 26 48Z"/>
        <path fill="#c084fc" stroke="none" d="M50 48h24c0 14-10 26-24 34Z"/>
        <path fill="none" d="M22 14h56v36c0 22-28 38-28 38S22 72 22 50ZM50 14v74M22 48h56"/>
        <circle cx="50" cy="48" r="9" fill={ivory}/>
      </>;
    case 'velvet-cord':
      return <>
        <path fill="none" stroke={enamel} strokeWidth="7" d="M30 16c0 20 40 20 40 0M24 34c0 26 52 26 52 0"/>
        <circle cx="50" cy="54" r="18" fill={enamel}/>
        <circle cx="50" cy="54" r="10" fill={ink}/>
        <path fill={ivory} stroke="none" d="m50 45 4 9-4 9-4-9Z"/>
        <path d="M44 72 38 90h8l4-12 4 12h8l-6-18Z" fill={enamel}/>
      </>;
    default: return <g transform="translate(24 24)"><RelicIcon name={relic.icon} size={52}/></g>;
  }
}

export function CurioArt({ relic }: { relic: Relic }) {
  const id = useId();
  const art = portraits[relic.id];
  if (art) return <img className="card-illustration" src={art} alt="" draggable={false} />;
  const brass = `url(#${id}-brass)`;
  const enamel = `url(#${id}-enamel)`;
  return (
    <svg aria-hidden="true" className="curio-art" viewBox="0 0 120 100">
      <defs>
        <linearGradient id={id+'-brass'} x2="0.85" y2="0.55">
          <stop stopColor="#97552d"/><stop offset=".35" stopColor="#ffe3a2"/>
          <stop offset=".68" stopColor="#d9983f"/><stop offset="1" stopColor="#8c4828"/>
        </linearGradient>
        <linearGradient id={id+'-enamel'} x2=".55" y2="1">
          <stop stopColor="#fff3dd"/><stop offset=".38" stopColor={relic.accent}/>
          <stop offset="1" stopColor="#3a2033"/>
        </linearGradient>
      </defs>
      <g fill="currentColor">
        <circle cx="60" cy="50" r="42" opacity=".17"/>
        <circle cx="60" cy="50" r="46" stroke="currentColor" fill="none" opacity=".55"/>
        <path d="m14 24 2 6 5 2-5 2-2 6-2-6-5-2 5-2zm95 34 2 6 5 2-5 2-2 6-2-6-5-2 5-2z"/>
      </g>
      <g transform="translate(10 0)" fill={brass} stroke="#352528" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">
        <Specimen relic={relic} enamel={enamel} />
      </g>
    </svg>
  );
}
