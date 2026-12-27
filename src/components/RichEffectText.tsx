import { Fragment, type CSSProperties } from 'react';
import { ELEMENTS } from '../game/data';
import type { ElementType } from '../game/types';

const TOKEN_RE = /(\{[brge]:[^}]+\})/g;

/** Plain-text version of effect copy for screen readers and aria-live announcements. */
export function stripEffectMarkup(text: string): string {
  return text.replace(/\{([brge]):([^}]+)\}/g, (_, kind: string, val: string) => {
    if (kind === 'e' && val in ELEMENTS) return ELEMENTS[val as ElementType].name;
    return val;
  });
}

/**
 * Renders inline color-coded visual tokens:
 *   {b:+18 Power} -> indigo Power
 *   {r:+5 Mult}   -> rose +Mult
 *   {g:$3}        -> gold currency
 *   {e:fire}      -> the element's name in its own color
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
          if (kind === 'g') return <strong key={idx} className="tt-gold">{val}</strong>;
          if (kind === 'e' && val in ELEMENTS) {
            const el = ELEMENTS[val as ElementType];
            return (
              <span key={idx} className="tt-el" style={{ '--el-color': el.color, '--el-ink': el.ink } as CSSProperties}>{el.name}</span>
            );
          }
        }
        return <Fragment key={idx}>{part}</Fragment>;
      })}
    </>
  );
}
