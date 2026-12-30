import type { CSSProperties, Ref } from 'react';
import { ELEMENT_LIST } from '../game/data';
import type { DeckId, ElementType } from '../game/types';
import { setupArt } from '../preload';

/** Where each deck's name ends in color. */
export const DECK_BRIGHT: Record<DeckId, string> = {
  vellum: '#d9a5ff', lodestone: '#ff8f7a', reliquary: '#76e0e6', marginalia: '#ff9a86', nacre: '#a6ecec', iron: '#b3a2ff', porcelain: '#9fc0ff',
};

export const SetupImg = ({ name, ref }: { name: string; ref?: Ref<HTMLImageElement> }) => <img ref={ref} src={setupArt(name)} alt="" draggable={false} />;

/** The painting on a deck's back, in the parts it moves by. */
export function DeckBack({ deck, element }: { deck: DeckId; element: ElementType }) {
  switch (deck) {
    case 'iron': return <><SetupImg name="iron-bg" /><span className="nr-glow"><SetupImg name="iron-glow" /></span><span className="nr-bolt"><SetupImg name="iron-star" /></span></>;
    case 'vellum': return (
      <><SetupImg name="vellum-bg" /><span className="nr-wreath"><SetupImg name="vellum-outer" /></span><span className="nr-wreath is-inner"><SetupImg name="vellum-inner" /></span>
        <span className="nr-needle"><span><SetupImg name="vellum-star" /></span></span></>
    );
    case 'lodestone': return <><SetupImg name="lodestone-bare" />{[...ELEMENT_LIST.filter((e) => e !== element), element].map((e, i) => <span key={e} className={`nr-vein is-${e} ${e === element ? 'is-kept' : ''}`} style={{ '--i': i } as CSSProperties}><i /></span>)}</>;
    case 'reliquary': return <><SetupImg name="reliquary-whole" /><span className="nr-dial"><SetupImg name="reliquary-glass" /><span className="nr-glow"><SetupImg name="reliquary-glow" /></span></span></>;
    case 'marginalia': return <><SetupImg name="marginalia-bare" /><span className="nr-stamp"><SetupImg name="marginalia-star" /></span></>;
    case 'nacre': return <><SetupImg name="nacre-whole" />{[0, 1, 2].map((i) => <span key={i} className="nr-sheen"><i style={{ '--i': i } as CSSProperties} /></span>)}</>;
    case 'porcelain': return <><SetupImg name="porcelain-bare" />{['a', 'b', 'c'].map((p, i) => <span key={p} className="nr-bloom" style={{ '--i': i } as CSSProperties}><SetupImg name={`porcelain-${p}`} /></span>)}</>;
  }
}
