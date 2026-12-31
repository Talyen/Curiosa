import { Fragment, type CSSProperties } from 'react';
import { ELEMENTS } from '../game/data';
import { meaningOf, splitAtHands } from '../game/glossary';
import type { ElementType } from '../game/types';

const TOKEN_RE = /(\{[brgekf]:[^}]+\})/g;

/** What each marked word in a rule means, once each. */
export function extractGlossary(text: string): { term: string; note: string }[] {
  const seen = new Set<string>();
  const out: { term: string; note: string }[] = [];
  for (const match of text.matchAll(/\{k:([^}]+)\}/g)) {
    const meaning = match[1] ? meaningOf(match[1]) : null;
    if (meaning && !seen.has(meaning.term)) {
      seen.add(meaning.term);
      out.push(meaning);
    }
  }
  return out;
}

/** Plain-text version of effect copy for screen readers and aria-live announcements. */
export function stripEffectMarkup(text: string): string {
  return text
    .replace(/\n+/g, ' ')
    .replace(/\{([brgekf]):([^}]+)\}/g, (_, kind: string, val: string) => {
      if (kind === 'e' && val in ELEMENTS) return ELEMENTS[val as ElementType].name;
      return val;
    });
}

/** Words with any poker hand among them in the hand color. */
const withHands = (text: string) => splitAtHands(text).map((piece, i) =>
  i % 2 ? <span key={i} className="tt-hand">{piece}</span> : piece);

/** A finish's name, moving as its picture does. Weightless letters each hang on their own. */
function FinishWord({ name }: { name: string }) {
  const id = name.toLowerCase();
  if (id !== 'weightless') return <span className={`finish-word is-${id}`} data-word={name}>{name}</span>;
  return (
    <span className="finish-word is-weightless">
      <span className="sr-only">{name}</span>
      <span aria-hidden="true">{name.split('').map((letter, i) => <i key={i} style={{ '--i': i } as CSSProperties}>{letter}</i>)}</span>
    </span>
  );
}

function renderTokens(line: string) {
  return line.split(TOKEN_RE).map((part, idx) => {
    if (part.length > 4 && part.startsWith('{') && part.endsWith('}') && part[2] === ':') {
      const kind = part[1];
      const val = part.slice(3, -1);
      if (kind === 'b') return <strong key={idx} className="tt-blue">{val}</strong>;
      if (kind === 'r') return <strong key={idx} className={val.startsWith('×') ? 'tt-red is-xmult' : 'tt-red'}>{val}</strong>;
      if (kind === 'g') return <strong key={idx} className="tt-gold">{val}</strong>;
      if (kind === 'f') return <FinishWord key={idx} name={val} />;
      // Only a word that can be looked up takes the keyword color, and Crystal is cut from its own material.
      if (kind === 'k') return val === 'Crystal'
        ? <span key={idx} className="tt-kw finish-word is-crystal" data-word={val}>{val}</span>
        : <span key={idx} className={meaningOf(val) ? 'tt-kw is-told' : 'tt-kw'}>{withHands(val)}</span>;
      if (kind === 'e' && val in ELEMENTS) {
        const el = ELEMENTS[val as ElementType];
        return (
          <span key={idx} className="tt-el" style={{ '--el-color': el.color, '--el-ink': el.ink } as CSSProperties}>{el.name}</span>
        );
      }
    }
    return <Fragment key={idx}>{withHands(part)}</Fragment>;
  });
}

/**
 * Renders inline color-coded visual tokens:
 *   {b:+18 Power} -> indigo Power
 *   {r:+5 Mult}   -> rose +Mult
 *   {g:$3}        -> gold currency
 *   {e:fire}      -> the element's name in its own color
 *   {k:Solo}      -> keyword, colored where a tooltip explains it
 *   {f:Lustrous}  -> a Curio's finish, in its own material
 * A poker hand's name takes the hand color wherever it stands, marked or not.
 */
export function RichEffectText({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <>
      {lines.map((line, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          {renderTokens(line)}
        </Fragment>
      ))}
    </>
  );
}
