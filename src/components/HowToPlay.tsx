import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { sfx } from '../audio';
import { ELEMENT_LIST, ELEMENTS } from '../game/data';
import { KEYWORD_GLOSSARY, type Keyword } from '../game/glossary';
import { type Example, HAND_EXAMPLES } from '../handExamples';
import { GUIDE_HAND_ORDER, handAtLevel, levelOf, POKER_HAND_DEFS, SECRET_HAND_ORDER } from '../game/pokerEngine';
import { newProfile } from '../game/progress';
import { enemyOf, MAX_INTEREST, type Move, moveCard, type RunState, scoreCards, startFight, startRun } from '../game/run';
import { stageFloor, stageMarks, stagesOf } from '../game/threats';
import { affinityRates, rankPower } from '../game/traits';
import type { ArcanaCard, DeckId, ElementType, HandKind } from '../game/types';
import { useCombatPresentation } from '../useCombatPresentation';
import { DialogTabs } from './DialogParts';
import { ElementSvg } from './FantasyArt';
import { PokerTable } from './PokerTable';
import './how-to-play.css';

/** The game's own table and rules, with the Queen of Arcane where an opponent sits. Nothing is won or lost. */

const HINTS: Record<HandKind, string> = {
  flush_five: 'Five of the same rank and element',
  flush_house: 'Three of a rank and a pair, same element',
  five_of_a_kind: 'Five cards of the same rank',
  straight_flush: 'Five in sequence, same element',
  four_of_a_kind: 'Four cards of the same rank',
  full_house: 'Three of a rank and a pair',
  flush: 'Five cards of the same element',
  straight: 'Five cards in sequence',
  three_of_a_kind: 'Three cards of the same rank',
  two_pair: 'Two different pairs',
  pair: 'Two cards of the same rank',
  high_card: 'Highest single card scores',
};
/** The cards each keyword is about, which rise from the hand. */
const KEYWORD_CARDS: Record<Keyword, readonly Example[]> = {
  Solo: [[14, 'arcane']],
  Face: [[11, 'fire'], [12, 'nature'], [13, 'frost']],
  Pure: [[3, 'frost'], [7, 'frost'], [12, 'frost']],
  // What rises is played, and what stays down is Held.
  Held: [[7, 'fire'], [7, 'nature']],
};
const KEYWORDS = Object.keys(KEYWORD_CARDS) as Keyword[];

const FIRST: readonly Example[] = [[13, 'fire'], [13, 'frost'], [13, 'nature'], [9, 'arcane'], [9, 'fire'], [7, 'fire'], [4, 'fire'], [2, 'fire']];
const FILLERS: readonly Example[] = [[2, 'arcane'], [4, 'nature'], [6, 'frost'], [12, 'fire'], [10, 'nature'], [8, 'arcane'], [5, 'frost'], [3, 'fire'], [11, 'arcane']];

type Page = 'hands' | 'scoring' | 'elements' | 'stagger' | 'keywords' | 'run';
const PAGES: readonly { id: Page; label: string }[] = [
  { id: 'hands', label: 'Hands' },
  { id: 'scoring', label: 'Scoring' },
  { id: 'elements', label: 'Elements' },
  { id: 'stagger', label: 'Stagger' },
  { id: 'keywords', label: 'Keywords' },
  { id: 'run', label: 'Runs' },
];

let dealt = 0;
/** These cards in hand, taken from the deck where it has them. */
function holding(run: RunState, wanted: readonly Example[]): RunState {
  const deck = [...run.hand, ...run.drawPile, ...(run.discardPile ?? [])];
  const hand = wanted.map(([rank, element]): ArcanaCard => {
    const at = deck.findIndex((c) => c.rank === rank && c.element === element);
    dealt += 1;
    const card = at < 0 ? { uid: `lesson-${dealt}`, rank, element } : deck.splice(at, 1)[0]!;
    return { ...card, id: `lesson-${element}-${rank}-${dealt}` };
  });
  return { ...run, hand: hand.sort((a, b) => b.rank - a.rank), drawPile: deck, discardPile: [] };
}

export interface HowToPlayProps {
  /** The run this was opened from, so its numbers are the ones shown. */
  pokerLevels?: Partial<Record<HandKind, number>>;
  /** How often each hand has been played this run. */
  handsPlayed?: Partial<Record<HandKind, number>>;
  /** The Iron Deck raises every hand's starting Mult. */
  multScale?: number;
  deckId?: DeckId;
  deckElement?: ElementType;
  /** Fifth Omen: resisted cards subtract twice as much. */
  bitterResistance?: boolean;
}

const nothing = () => {};
const NOBODY = 'none' as ElementType;

export function HowToPlay({
  pace, pokerLevels = {}, handsPlayed = {}, multScale = 1, deckId = 'vellum', deckElement, bitterResistance = false,
}: HowToPlayProps & { pace: number }) {
  const kinds = [...SECRET_HAND_ORDER.filter((k) => (handsPlayed[k] ?? 0) > 0), ...GUIDE_HAND_ORDER];
  /** More than any hand can deal here. */
  const health = Math.max(4000, ...kinds.map((k) => {
    const { power, mult } = handAtLevel(k, levelOf(pokerLevels, k), multScale);
    return Math.ceil((power + 55) * mult * 2.5);
  }));
  const begin = (): RunState => {
    const run = startFight(startRun({ deck: multScale > 1 ? 'iron' : 'vellum', omen: bitterResistance ? 5 : 0 }), 0);
    // She is neither weak to anything nor strong against it until Elements makes her so.
    const queen = { ...enemyOf(run), id: 'queen', traits: [], stages: undefined, maxHp: health, weakness: NOBODY, resistance: NOBODY };
    return holding({ ...run, pokerLevels, encounters: [queen, ...run.encounters.slice(1)], enemyHp: health }, FIRST);
  };

  const [page, setPage] = useState<Page>('hands');
  const [term, setTerm] = useState<Keyword>('Solo');
  const [run, setRun] = useState(begin);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const profileRef = useRef(useMemo(newProfile, []));
  const raising = useRef<number[]>([]);
  const stopRaising = () => { raising.current.forEach((t) => window.clearTimeout(t)); raising.current = []; };
  useEffect(() => stopRaising, []);
  const queen = enemyOf(run);
  const rates = affinityRates(bitterResistance);

  // Plays and discards run down as they do in a fight, and after the last play she shuffles and starts again.
  // While Stagger is shown a hit stays on her, so the notch can be seen to give way.
  const commit = ({ run: next }: Move): RunState => {
    if (next.turnsLeft > 0) return { ...next, phase: 'playing', enemyHp: page === 'stagger' ? next.enemyHp : health };
    const again = begin();
    return { ...again, encounters: [enemyOf(next), ...again.encounters.slice(1)], enemyHp: page === 'stagger' ? next.enemyHp : health };
  };
  const combat = useCombatPresentation({
    run, baseHand: run.hand, arrange: (cards) => cards, selectedIds, applying: null, beginner: true, speedScale: pace, leaving: false, profileRef, commit,
    showRun: setRun, setLeaving: nothing, onClearTableControls: () => setSelectedIds([]), onClearSelection: () => setSelectedIds([]),
    onClearApplying: nothing, onFightSettled: ({ settled }) => setRun(settled),
  });
  // Leaving in the middle of a count ends it.
  const stop = useRef(combat.clearTimers);
  stop.current = combat.clearTimers;
  useEffect(() => () => stop.current(), []);

  const preview = scoreCards(run, combat.selectedCards);
  const kind = combat.casting ? kinds.find((k) => POKER_HAND_DEFS[k].name === combat.animScore?.handName) : preview?.patternKey;

  /** Deals these and three more, and the ones that matter rise one by one. */
  const show = (own: readonly Example[], change: Partial<Pick<RunState, 'encounters' | 'enemyHp'>> = {}, fits: (filler: Example) => boolean = () => true) => {
    if (combat.isBusy) return;
    stopRaising();
    const rest = FILLERS.filter((f) => fits(f) && !own.some(([r]) => r === f[0])).slice(0, 8 - own.length);
    const next = holding({ ...run, ...change }, [...own, ...rest]);
    const scoring = own.filter(([, , idle]) => !idle);
    const ids = next.hand.filter((c) => {
      const at = scoring.findIndex(([rank, element]) => rank === c.rank && element === c.element);
      return at >= 0 && scoring.splice(at, 1).length > 0;
    }).map((c) => c.id);
    setSelectedIds([]);
    setRun(next);
    raising.current = ids.map((id, i) => window.setTimeout(() => {
      sfx.cardSelect(true);
      setSelectedIds((was) => (was.includes(id) ? was : [...was, id]));
    }, (760 + i * 100) * pace));
  };

  const unnotched = (was: RunState): RunState =>
    ({ ...was, encounters: [{ ...enemyOf(was), stages: undefined, maxHp: health, resistance: NOBODY }, ...was.encounters.slice(1)], enemyHp: health });
  /** Once the notch has given way, the next hand finds her whole again. */
  const mended = (was: RunState): RunState => {
    const foe = enemyOf(was);
    return stageFloor(foe, was.enemyHp) > 0 || stagesOf(foe) < 2 ? was : { ...was, enemyHp: foe.maxHp };
  };
  const turnTo = (next: Page) => {
    setPage(next);
    stopRaising();
    if (!combat.isBusy) setSelectedIds([]);
    if (page === 'stagger' && next !== 'stagger' && !combat.isBusy) setRun(unnotched);
    if (next === 'scoring') show(HAND_EXAMPLES.pair);
    if (next === 'stagger') {
      // A Flush reaches well past her notch, whatever level it is.
      const flush = holding(run, HAND_EXAMPLES.flush);
      const maxHp = Math.round((scoreCards(unnotched(flush), flush.hand)?.finalDamage ?? health) * 1.4);
      show(HAND_EXAMPLES.flush, { encounters: [{ ...queen, stages: 2, maxHp, weakness: NOBODY, resistance: NOBODY }, ...run.encounters.slice(1)], enemyHp: maxHp });
    }
    if (next === 'keywords') show(KEYWORD_CARDS[term]);
  };
  const face = (which: 'weakness' | 'resistance', element: ElementType) => {
    if (combat.isBusy) return;
    const other = which === 'weakness' ? 'resistance' : 'weakness';
    const now = { ...queen, [which]: element, ...(queen[other] === element ? { [other]: NOBODY } : {}) };
    show([[14, element], [11, element], [8, element], [6, element], [3, element]],
      { encounters: [now, ...run.encounters.slice(1)] }, ([, el]) => el !== element);
  };

  const hands = (from: number, to: number) => kinds.slice(from, to).map((k) => {
    const level = levelOf(pokerLevels, k);
    const { power, mult } = handAtLevel(k, level, multScale);
    return (
      <button key={k} type="button" className={k === kind ? 'is-now' : ''} aria-pressed={k === kind} onClick={() => show(HAND_EXAMPLES[k])}>
        <span>{POKER_HAND_DEFS[k].name}{level > 1 && <i> {level}</i>}</span>
        <small aria-label={`${level > 1 ? `Level ${level}, ` : ''}${power} Power, ${mult} Mult`}><span className="val-power">{power}</span><span className="val-x">×</span><span className="val-mult">{mult}</span></small>
      </button>
    );
  });
  const affinity = (which: 'weakness' | 'resistance') => (
    <>
      <p className="practice-head">{which === 'weakness' ? 'Weak to' : 'Resists'} <small>{which === 'weakness' ? rates.weak : rates.resist} per card</small></p>
      {ELEMENT_LIST.map((el) => (
        <button key={el} type="button" className={queen[which] === el ? 'is-now' : ''} aria-pressed={queen[which] === el}
          aria-label={`${which === 'weakness' ? 'Weak to' : 'Resists'} ${ELEMENTS[el].name}`} style={{ '--bright': ELEMENTS[el].color } as React.CSSProperties} onClick={() => face(which, el)}>
          <span><ElementSvg element={el} size={20} />{ELEMENTS[el].name}</span>
        </button>
      ))}
    </>
  );
  const facts = (head: string, rows: [string, string?][]) => (
    <>
      <p className="practice-head">{head}</p>
      <dl>{rows.map(([what, adds]) => <div key={what}><dt>{what}</dt>{adds && <dd>{adds}</dd>}</div>)}</dl>
    </>
  );

  const half = Math.ceil(kinds.length / 2);
  const times = kind ? handsPlayed[kind] ?? 0 : 0;
  const sides: Record<Page, [ReactNode, ReactNode, string]> = {
    hands: [hands(0, half), hands(half, kinds.length),
      kind ? `${HINTS[kind]}${times ? `. Played ${times === 1 ? 'once' : `${times} times`} this run.` : ''}` : 'Any one to five cards make a hand'],
    scoring: [
      facts('Power per card', [['2 to 9', `+${rankPower(2)} to +${rankPower(9)}`], ['10, J, Q, K', `+${rankPower(10)}`], ['Ace', `+${rankPower(14)}`]]),
      <><p className="practice-head">Order</p><ol>{['Played cards', 'Held Talismans', 'Curios, left to right'].map((who) => <li key={who}>{who}</li>)}</ol></>,
      'Scoring cards add Power. Power times Mult is the hit.'],
    elements: [affinity('weakness'), affinity('resistance'), 'Only cards that score count toward Weak and Resists'],
    stagger: [
      facts('Break the notch', [['Its move', 'Stops'], ['Discards', '+1']]),
      facts('Damage past it', [['Carries over', 'Half'], ['Finishes it', 'Never']]),
      'A boss with several health bars staggers as each one empties'],
    keywords: [
      KEYWORDS.map((k) => <button key={k} type="button" className={k === term ? 'is-now' : ''} aria-pressed={k === term} onClick={() => { setTerm(k); show(KEYWORD_CARDS[k]); }}><span>{k}</span></button>),
      <p key={term} className="practice-meaning" aria-live="polite">{KEYWORD_GLOSSARY[term]}</p>, ''],
    run: [
      facts('Three acts', [['Fights in each', '3'], ['The last of them', 'Boss']]),
      facts('After a fight', [['Unused play', '+$1'], ['Every $5 held', '+$1'], ['Most interest', `$${MAX_INTEREST}`]]),
      'Interest is paid on the gold you keep'],
  };
  const [left, right, said] = sides[page];

  return (
    <div className="felt-table is-proportional practice" data-page={page}>
      <h1>How to Play</h1>
      <DialogTabs className="dealt-tabs" prefix="guide" label="How to Play" tabs={PAGES} active={page} onSelect={turnTo} />
      <PokerTable
        hand={combat.hand} relics={run.relics} selectedIds={selectedIds} discardingIds={combat.discardingIds}
        turnsLeft={run.turnsLeft - (combat.casting ? 1 : 0)} discardsLeft={run.discardsLeft - (combat.discardingIds.length ? 1 : 0)}
        enemy={queen}
        enemyBanner={(
          <div className="practice-top" role="tabpanel" aria-labelledby={`guide-tab-${page}`}>
            <div key={`left-${page}`} className="practice-side is-left">{left}</div>
            <div className="practice-queen dealt-place">
              {combat.impactDamage !== null && <span key={combat.damageFlashKey} className="enemy-impact-float">{combat.impactDamage.toLocaleString()}</span>}
              {page === 'stagger' && stagesOf(queen) > 1 && (
                <span className="practice-foe" aria-hidden="true"><span className="practice-hp">
                  <span className="practice-hp-fill" style={{ transform: `scaleX(${run.enemyHp / queen.maxHp})` }} />
                  {stageMarks(queen).map((mark) => <span key={mark} className={`hp-notch ${run.enemyHp <= mark ? 'is-broken' : ''}`} style={{ left: `${(mark / queen.maxHp) * 100}%` }} />)}
                </span></span>
              )}
            </div>
            <div key={`right-${page}`} className="practice-side is-right">{right}</div>
            <p className="practice-said" aria-live="polite">{said}</p>
          </div>
        )}
        relicFlare={null} curioStanding={() => null}
        scoreDisplay={combat.animScore ?? (preview && {
          handName: preview.patternName, handLevel: preview.patternLevel, power: preview.basePower, mult: preview.baseMult, elementalMult: preview.elementalMult,
          named: true, affinities: combat.affinitiesOf(preview), totalDamage: null, isAnimating: false, pulseKey: 0,
        })}
        preview={preview} casting={combat.casting} speedScale={pace} pace={combat.hurried ? pace * 0.5 : pace}
        onClear={() => { stopRaising(); setSelectedIds([]); }}
        onToggleCard={(id) => {
          if (combat.isBusy) return;
          stopRaising();
          sfx.cardSelect(!selectedIds.includes(id));
          setRun(mended);
          setSelectedIds((was) => (was.includes(id) ? was.filter((x) => x !== id) : was.length < 5 ? [...was, id] : was));
        }}
        onMoveCard={(id, to) => { if (!combat.isBusy) setRun(moveCard(run, id, to).run); }}
        onMoveCurio={nothing} onPlayHand={(origins) => { stopRaising(); combat.playHand(origins); }} onDiscard={() => { stopRaising(); combat.discard(); }}
        onSort={() => { if (!combat.isBusy) { sfx.sort(); setRun({ ...run, hand: [...run.hand].sort((a, b) => b.rank - a.rank) }); } }}
        deckId={deckId} deckElement={deckElement} satchel={run.satchel} applying={null} cardFx={null} onPickReagent={nothing} onCancelReagent={nothing} onApplyReagent={nothing}
        onHurry={combat.hurry} nudge={null}
      />
    </div>
  );
}
