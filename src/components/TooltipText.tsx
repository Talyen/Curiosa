import type { ReactNode } from 'react';
import type { Relic } from '../game/types';
import { extractGlossary, RichEffectText, stripEffectMarkup } from './RichEffectText';

interface TooltipTextProps {
  title: string;
  /** What it does, in the marked-up words of the rules. */
  rule?: string;
  rarity?: Relic['rarity'];
  /** A quiet word beside the title, where there is no rarity. */
  tag?: string;
  /** Anything a sentence can't say. */
  children?: ReactNode;
}

/** What a thing does, then what its special words mean. */
export function RuleText({ rule }: { rule?: string }) {
  const glossary = rule ? extractGlossary(rule) : [];
  return (
    <>
      {rule && <p className="curiosa-tooltip-effect"><RichEffectText text={rule} /></p>}
      {glossary.length > 0 && (
        <ul className="curiosa-tooltip-traits curiosa-tooltip-glossary">
          {glossary.map(({ term, note }) => (
            <li key={term}>
              {term}: {stripEffectMarkup(note)}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** What every rich tooltip says, in the same order: a name, then its rule. */
export function TooltipText({ title, rule, rarity, tag, children }: TooltipTextProps) {
  return (
    <>
      <div className="curiosa-tooltip-head">
        <strong className="curiosa-tooltip-title"><RichEffectText text={title} /></strong>
        {rarity && <span className={`rarity-pill rarity-${rarity}`}>{rarity}</span>}
        {tag && <span className="cabinet-tier-pill">{tag}</span>}
      </div>
      <RuleText rule={rule} />
      {children}
    </>
  );
}
