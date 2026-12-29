import { KEYWORD_GLOSSARY, type Keyword } from '../game/glossary';
import { ELEMENTS } from '../game/data';
import { getRankShort, POKER_HAND_DEFS } from '../game/pokerEngine';
import { rankPower } from '../game/traits';
import type { CardRank, ElementType, HandKind } from '../game/types';
import { ElementSvg } from './FantasyArt';
import { RichEffectText } from './RichEffectText';
import './guide-figures.css';

type Example = [rank: CardRank, element: ElementType, idle?: boolean];

/** One hand of each kind. Cards that would not score are marked idle. */
const EXAMPLES: Record<HandKind, Example[]> = {
  flush_five: [[14, 'fire'], [14, 'fire'], [14, 'fire'], [14, 'fire'], [14, 'fire']],
  flush_house: [[12, 'arcane'], [12, 'arcane'], [12, 'arcane'], [8, 'arcane'], [8, 'arcane']],
  five_of_a_kind: [[14, 'fire'], [14, 'frost'], [14, 'nature'], [14, 'arcane'], [14, 'fire']],
  straight_flush: [[9, 'frost'], [8, 'frost'], [7, 'frost'], [6, 'frost'], [5, 'frost']],
  four_of_a_kind: [[13, 'fire'], [13, 'frost'], [13, 'nature'], [13, 'arcane'], [4, 'fire', true]],
  full_house: [[12, 'fire'], [12, 'nature'], [12, 'arcane'], [8, 'frost'], [8, 'fire']],
  flush: [[14, 'nature'], [11, 'nature'], [8, 'nature'], [6, 'nature'], [3, 'nature']],
  straight: [[10, 'fire'], [9, 'arcane'], [8, 'frost'], [7, 'nature'], [6, 'fire']],
  three_of_a_kind: [[9, 'fire'], [9, 'frost'], [9, 'arcane'], [6, 'nature', true], [2, 'fire', true]],
  two_pair: [[11, 'frost'], [11, 'arcane'], [5, 'fire'], [5, 'nature'], [3, 'frost', true]],
  pair: [[7, 'fire'], [7, 'frost'], [12, 'nature', true], [8, 'arcane', true], [3, 'fire', true]],
  high_card: [[14, 'arcane'], [10, 'fire', true], [7, 'nature', true], [5, 'frost', true], [2, 'fire', true]],
};

function MiniCard({ rank, element, idle }: { rank: CardRank; element: ElementType; idle?: boolean }) {
  return (
    <span className={`mini-card ${idle ? 'is-idle' : ''}`} style={{ color: ELEMENTS[element].ink }}>
      <span className="mini-card-rank">{getRankShort(rank)}</span>
      <ElementSvg element={element} size={13} />
    </span>
  );
}

/** What a hand looks like, with the cards that score standing out from the rest. */
export function HandFigure({ kind, label }: { kind: HandKind; label: string }) {
  return (
    <span className="hand-figure" role="img" aria-label={label}>
      {EXAMPLES[kind].map(([rank, element, idle], i) => <MiniCard key={i} rank={rank} element={element} idle={idle} />)}
    </span>
  );
}

/** Separate groups show cards played and kept, or successive plays. */
const KEYWORD_EXAMPLES: Record<Keyword, Example[][]> = {
  Solo: [[[14, 'arcane']]],
  Face: [[[11, 'fire'], [12, 'nature'], [13, 'frost']]],
  Pure: [[[3, 'frost'], [7, 'frost'], [12, 'frost']]],
  Held: [[[7, 'fire', true], [7, 'nature', true]], [[14, 'arcane'], [8, 'frost']]],
  Streak: [[[4, 'fire'], [4, 'nature']], [[8, 'arcane'], [8, 'frost']]],
};

export function KeywordFigures() {
  return (
    <div>
      {(Object.keys(KEYWORD_EXAMPLES) as Keyword[]).map((term) => (
        <div key={term} className="guide-row keyword-row">
          <div>
            <span className="guide-row-title">{term}</span>
            <div>{KEYWORD_GLOSSARY[term]}</div>
          </div>
          <div className="keyword-example">
            {KEYWORD_EXAMPLES[term].map((group, i) => (
              <div className="keyword-group" key={i}>
                <span className="hand-figure" aria-hidden="true">
                  {group.map(([rank, element, idle], j) => <MiniCard key={j} rank={rank} element={element} idle={idle} />)}
                </span>
                {term === 'Held' && (i ? 'Kept' : 'Played')}
                {term === 'Streak' && (i ? 'Next play' : 'First play')}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** A Pair worked through, from its base Power and cards to the hit. */
export function ScoringFigure() {
  const { basePower, baseMult } = POKER_HAND_DEFS.pair;
  const each = rankPower(7);
  const dmg = basePower + each * 2;
  return (
    <div className="scoring-figure" role="img" aria-label={`The extra Ace does not score. A Pair starts at ${basePower} Power. Each seven adds ${each}, totaling ${dmg} Power times ${baseMult} Mult for ${dmg * baseMult}.`}>
      <span className="scoring-figure-term val-power">{basePower}<small><RichEffectText text={POKER_HAND_DEFS.pair.name} /></small></span>
      <span className="scoring-figure-sign">+</span>
      <span className="scoring-figure-cards">
        {(['fire', 'frost'] as const).map((el) => (
          <span key={el} className="scoring-figure-card">
            <span className="scoring-figure-add">+{each}</span>
            <MiniCard rank={7} element={el} />
          </span>
        ))}
        <span className="scoring-figure-card"><MiniCard rank={14} element="fire" idle /></span>
      </span>
      <span className="scoring-figure-sign">=</span>
      <span className="scoring-figure-term val-power">{dmg}<small>Power</small></span>
      <span className="scoring-figure-sign">×</span>
      <span className="scoring-figure-term val-mult">{baseMult}<small>Mult</small></span>
      <span className="scoring-figure-sign">=</span>
      <span className="scoring-figure-term is-hit">{dmg * baseMult}<small>Hit</small></span>
    </div>
  );
}

/** What each rank adds. */
export function RankFigure() {
  const rows: [string, string][] = [
    ['2 to 9', `+${rankPower(2)} to +${rankPower(9)}`],
    ['10 J Q K', `+${rankPower(10)}`],
    ['A', `+${rankPower(14)}`],
  ];
  return (
    <dl className="rank-figure">
      {rows.map(([ranks, adds]) => <div key={ranks}><dt>{ranks}</dt><dd className="val-power">{adds}</dd></div>)}
    </dl>
  );
}

/** Who scores when. A multiplier acts only on what came before it. */
export function OrderFigure() {
  return (
    <ol className="rank-figure order-figure">
      {['Played cards', 'Held Talismans', 'Curios, left to right'].map((who, i) => (
        <li key={who}><span className="order-figure-place" aria-hidden="true">{i + 1}</span>{who}</li>
      ))}
    </ol>
  );
}

/** Three acts of three fights, each ending in a boss. */
export function RunFigure() {
  return (
    <div className="run-path" role="img" aria-label="Three acts of three fights. The last fight of each act is a boss.">
      {['Act I', 'Act II', 'Act III'].map((act) => (
        <span key={act} className="run-path-act">
          <span className="run-path-nodes">
            <span className="run-path-node" />
            <span className="run-path-node" />
            <span className="run-path-node is-boss" />
          </span>
          <span className="run-act-label">{act}</span>
        </span>
      ))}
    </div>
  );
}
