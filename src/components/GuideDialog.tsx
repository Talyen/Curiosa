import { useEffect, useRef, useState } from 'react';
import { ELEMENT_LIST, ELEMENTS } from '../game/data';
import { GUIDE_HAND_ORDER, handAtLevel, levelOf, POKER_HAND_DEFS, SECRET_HAND_ORDER } from '../game/pokerEngine';
import { HandKind } from '../game/types';
import { DialogHeader, DialogTabs } from './DialogParts';
import { ElementSvg } from './FantasyArt';
import { HandFigure, KeywordFigures, OrderFigure, RankFigure, RunFigure, ScoringFigure } from './GuideFigures';
import { Settle } from './Settle';
import { useModalDialog } from './useModalDialog';
import { RichEffectText } from './RichEffectText';

export type GuideTab = 'rules' | 'hands' | 'keywords';
const GUIDE_TABS: readonly { id: GuideTab; label: string }[] = [
  { id: 'rules', label: 'Rules' },
  { id: 'hands', label: 'Poker Hands' },
  { id: 'keywords', label: 'Keywords' },
];

interface GuideDialogProps {
  open: boolean;
  onClose: () => void;
  initialTab?: GuideTab;
  pokerLevels: Partial<Record<HandKind, number>>;
  /** How often each hand has been played this run. */
  handsPlayed: Partial<Record<HandKind, number>>;
  /** The Iron Deck raises every hand's starting Mult. */
  multScale: number;
  interestCap?: number;
  /** Fifth Omen: resisted cards subtract twice as much. */
  bitterResistance?: boolean;
}

const HAND_HINTS: Record<HandKind, string> = {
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

export function GuideDialog({
  open,
  onClose,
  initialTab = 'hands',
  pokerLevels,
  handsPlayed,
  multScale,
  interestCap = 4,
  bitterResistance = false,
}: GuideDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<GuideTab>(initialTab);
  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  const dialogProps = useModalDialog(dialogRef, open, onClose);

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog is-reference"
      aria-labelledby="guide-dialog-title"
      {...dialogProps}
    >
      <Settle host={dialogRef} grow things=".guide-body" />
      <div className="guide-dialog-inner">
        <DialogHeader id="guide-dialog-title" closeLabel="Close guide">How to Play</DialogHeader>

        <DialogTabs prefix="guide" label="Reference sections" tabs={GUIDE_TABS} active={tab} onSelect={setTab} />

        <div key={tab} className="guide-body" role="tabpanel" aria-labelledby={`guide-tab-${tab}`}>
          {tab === 'keywords' ? <KeywordFigures /> : tab === 'hands' ? (
            <>
              <div>
                <div className="guide-row guide-head" aria-hidden="true">
                  <span>Hand</span>
                  <span>Example</span>
                  <span className="guide-head-score">Base Power × Mult</span>
                </div>
                {[
                  ...SECRET_HAND_ORDER.filter((k) => (handsPlayed[k] ?? 0) > 0),
                  ...GUIDE_HAND_ORDER,
                ].map((key) => {
                  const def = POKER_HAND_DEFS[key];
                  const lvl = levelOf(pokerLevels, key);
                  const { power: pwr, mult } = handAtLevel(key, lvl, multScale);
                  const times = handsPlayed[key] ?? 0;
                  return (
                    <div key={key} className="guide-row">
                      <div>
                        <span className="guide-row-title"><RichEffectText text={def.name} /></span>
                        {lvl > 1 && <span className="guide-row-level">Level {lvl}</span>}
                        {times > 0 && <span className="guide-row-played">Played {times === 1 ? 'once' : `${times} times`}</span>}
                      </div>
                      <HandFigure kind={key} label={HAND_HINTS[key]} />
                      <div className="guide-row-score">
                        <span className="val-power">{pwr}</span>
                        <span className="val-x">×</span>
                        <span className="val-mult">{mult}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="rules-guide">
              <section className="rules-block">
                <h2 className="rules-title">Scoring a hand</h2>
                <ScoringFigure />
                <RankFigure />
                <OrderFigure />
              </section>
              <section className="rules-block">
                <h2 className="rules-title">Elements</h2>
                <ul className="element-figure">
                  {ELEMENT_LIST.map((el) => (
                    <li key={el} style={{ color: ELEMENTS[el].ink }}><ElementSvg element={el} size={26} />{ELEMENTS[el].name}</li>
                  ))}
                </ul>
                <dl className="rank-figure">
                  <div><dt>Weakness</dt><dd>+25% per card</dd></div>
                  <div><dt>Resistance</dt><dd>−{bitterResistance ? '50%' : '25%'} per card</dd></div>
                </dl>
              </section>
              <section className="rules-block">
                <h2 className="rules-title">The run</h2>
                <RunFigure />
                <dl className="rank-figure">
                  <div><dt>Unused play</dt><dd>+$1</dd></div>
                  <div><dt>Interest</dt><dd>+$1 per $5 (max ${interestCap})</dd></div>
                </dl>
              </section>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
