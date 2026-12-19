import { Fragment } from 'react';

/** Plain-text version of effect copy for screen readers and aria-live announcements. */
export function stripEffectMarkup(text: string): string {
  return text.replace(/\{[br]:([^}]+)\}/g, '$1');
}

/**
 * Renders inline color-coded bold damage tokens:
 *   {b:+18 Damage} -> bold blue (base damage)
 *   {r:+5 Damage}  -> bold red (multiplier damage)
 */
export function RichEffectText({ text }: { text: string }) {
  const parts = text.split(/(\{[br]:[^}]+\})/g);
  return (
    <>
      {parts.map((part, idx) => {
        if (part.startsWith('{b:') && part.endsWith('}')) {
          return (
            <strong key={idx} className="tt-blue">
              {part.slice(3, -1)}
            </strong>
          );
        }
        if (part.startsWith('{r:') && part.endsWith('}')) {
          return (
            <strong key={idx} className="tt-red">
              {part.slice(3, -1)}
            </strong>
          );
        }
        return <Fragment key={idx}>{part}</Fragment>;
      })}
    </>
  );
}
