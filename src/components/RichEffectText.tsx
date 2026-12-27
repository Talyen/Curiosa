import { Fragment, type CSSProperties } from 'react';
import { ELEMENTS } from '../game/data';
import type { ElementType } from '../game/types';
import { ElementSvg } from './FantasyArt';

const TOKEN_RE = /(\{[brxgke]:[^}]+\})/g;

/** Plain-text version of effect copy for screen readers and aria-live announcements. */
export function stripEffectMarkup(text: string): string {
  return text.replace(/\{([brxgke]):([^}]+)\}/g, (_, kind: string, val: string) => {
    if (kind === 'e' && val in ELEMENTS) return ELEMENTS[val as ElementType].name;
    return val;
  });
}

/**
 * Renders inline color-coded visual tokens:
 *   {b:+18 Power} -> indigo Power
 *   {r:+5 Mult}   -> rose +Mult
 *   {x:×2 Mult}   -> solid rose ×Mult pill
 *   {g:$3}        -> gold currency
 *   {k:Face}      -> highlighted keyword
 *   {e:fire}      -> inline element sigil (accessible element name for screen readers)
 */
export function RichEffectText({ text }: { text: string }) {
  const parts = text.split(TOKEN_RE);
  return (
    <>
      {parts.map((part, idx) => {
        if (part.length > 4 && part.startsWith('{') && part.endsWith('}') && part[2] === ':') {
          const kind = part[1];
          const val = part.slice(3, -1);
          if (kind === 'b') return <strong key={idx} className="tt-blue">{val}</strong>;
          if (kind === 'r') return <strong key={idx} className="tt-red">{val}</strong>;
          if (kind === 'x') return <strong key={idx} className="tt-xmult">{val}</strong>;
          if (kind === 'g') return <strong key={idx} className="tt-gold">{val}</strong>;
          if (kind === 'k') return <strong key={idx} className="tt-kw">{val}</strong>;
          if (kind === 'e' && val in ELEMENTS) {
            const el = ELEMENTS[val as ElementType];
            return (
              <span
                key={idx}
                className="tt-el"
                title={el.name}
                style={{ '--el-color': el.color, '--el-ink': el.ink } as CSSProperties}
              >
                <ElementSvg element={el.id} size={16} />
                <span className="sr-only">{el.name}</span>
              </span>
            );
          }
        }
        return <Fragment key={idx}>{part}</Fragment>;
      })}
    </>
  );
}
