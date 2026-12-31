import type { ReactNode } from 'react';
import { KeywordCards } from './KeywordCards';
import { extractGlossary, RichEffectText } from './RichEffectText';

interface TooltipTextProps {
  title: string;
  /** What it does, in the marked-up words of the rules. */
  rule?: string;
  /** A quiet word beside the title. */
  tag?: string;
  /** Anything a sentence can't say. */
  children?: ReactNode;
}

/** What the special words in a rule mean, each shown on real cards unless there is picture enough already. */
export function Meanings({ rule, plain = false }: { rule: string; plain?: boolean }) {
  const glossary = extractGlossary(rule);
  return glossary.length > 0 && (
    <ul className="curiosa-tooltip-glossary">
      {glossary.map(({ term, note }) => (
        <li key={term}>
          {!plain && <KeywordCards term={term} />}
          <span className="meaning-words"><strong><RichEffectText text={`{k:${term}}`} /></strong> <RichEffectText text={note} /></span>
        </li>
      ))}
    </ul>
  );
}

/** What a thing does, then what its special words mean. */
export function RuleText({ rule, plain }: { rule?: string; plain?: boolean }) {
  return rule ? (
    <>
      <p className="curiosa-tooltip-effect"><RichEffectText text={rule} /></p>
      <Meanings rule={rule} plain={plain} />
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
