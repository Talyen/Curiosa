import type { ReactNode } from 'react';
import type { Relic } from '../game/types';
import { extractGlossary, RichEffectText } from './RichEffectText';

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

/** What every rich tooltip says, in the same order: a name, then its rule. */
export function TooltipText({ title, rule, rarity, tag, children }: TooltipTextProps) {
  const glossary = rule ? extractGlossary(rule) : [];
  return (
    <>
      <div className="curiosa-tooltip-head">
        <strong className="curiosa-tooltip-title"><RichEffectText text={title} /></strong>
        {rarity && <span className={`rarity-pill rarity-${rarity}`}>{rarity}</span>}
        {tag && <span className="cabinet-tier-pill">{tag}</span>}
      </div>
      {rule && <p><RichEffectText text={rule} /></p>}
      {glossary.length > 0 && (
        <ul className="curiosa-tooltip-traits curiosa-tooltip-glossary">
          {glossary.map(({ term, note }) => (
            <li key={term} className="curiosa-tooltip-trait">
              <strong>{term}</strong><RichEffectText text={note} />
            </li>
          ))}
        </ul>
      )}
      {children}
    </>
  );
}
