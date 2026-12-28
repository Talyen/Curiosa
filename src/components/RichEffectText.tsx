import { Fragment, type CSSProperties } from 'react';
import { ELEMENTS } from '../game/data';
import type { ElementType } from '../game/types';

const TOKEN_RE = /(\{[brgek]:[^}]+\})/g;

/** Short plain-English definitions for the 7 Curiosa keywords shown in tooltip footnotes. */
export const KEYWORD_GLOSSARY: Record<string, string> = {
  Solo: 'A Play of exactly 1 card.',
  Court: 'A Play of 2+ Face cards (J, Q, K), no others.',
  Kindred: '3+ scoring cards of one rank.',
  Pure: 'Every card shares one element.',
  Run: '3+ consecutive ranks played.',
  Held: 'Cards kept in your hand when you Play.',
  Streak: 'Consecutive Plays meeting the condition.',
};

/** Returns unique glossary entries for any new keywords referenced in a rule string. */
export function extractGlossary(text: string): { term: string; note: string }[] {
  const seen = new Set<string>();
  const out: { term: string; note: string }[] = [];
  for (const match of text.matchAll(/\{k:([^}]+)\}/g)) {
    const term = match[1];
    if (term in KEYWORD_GLOSSARY && !seen.has(term)) {
      seen.add(term);
      out.push({ term, note: KEYWORD_GLOSSARY[term] });
    }
  }
  return out;
}

/** Plain-text version of effect copy for screen readers and aria-live announcements. */
export function stripEffectMarkup(text: string): string {
  return text.replace(/\{([brgek]):([^}]+)\}/g, (_, kind: string, val: string) => {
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
 *   {k:Solo}      -> highlighted keyword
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
          if (kind === 'k') return <span key={idx} className="tt-kw">{val}</span>;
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
