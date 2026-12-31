import type { ReactNode } from 'react';
import { extractGlossary, RichEffectText, stripEffectMarkup } from './RichEffectText';

interface TooltipTextProps {
  title: string;
  /** What it does, in the marked-up words of the rules. */
  rule?: string;
  /** A quiet word beside the title. */
  tag?: string;
  /** Anything a sentence can't say. */
  children?: ReactNode;
}

/** What the special words in a rule mean. */
export function Meanings({ rule }: { rule: string }) {
  const glossary = extractGlossary(rule);
  return glossary.length > 0 && (
    <ul className="curiosa-tooltip-traits curiosa-tooltip-glossary">
      {glossary.map(({ term, note }) => (
        <li key={term}>
          {term}: {stripEffectMarkup(note)}
        </li>
      ))}
    </ul>
  );
}

/** What a thing does, then what its special words mean. */
export function RuleText({ rule }: { rule?: string }) {
  return rule ? (
    <>
      <p className="curiosa-tooltip-effect"><RichEffectText text={rule} /></p>
      <Meanings rule={rule} />
    </>
  ) : null;
}

/** What every rich tooltip says, in the same order: a name, then its rule. */
export function TooltipText({ title, rule, tag, children }: TooltipTextProps) {
  return (
    <>
      <div className="curiosa-tooltip-head">
        <strong className="curiosa-tooltip-title"><RichEffectText text={title} /></strong>
        {tag && <span className="cabinet-tier-pill">{tag}</span>}
      </div>
      <RuleText rule={rule} />
      {children}
    </>
  );
}
