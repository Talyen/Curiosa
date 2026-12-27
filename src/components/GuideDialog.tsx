import { useEffect, useRef, useState } from 'react';
import { ELEMENT_LIST, ELEMENTS } from '../game/data';
import { GUIDE_HAND_ORDER, handAtLevel, levelOf, POKER_HAND_DEFS, SECRET_HAND_ORDER } from '../game/pokerEngine';
import { PINS, TREATMENTS } from '../game/treatments';
import { HandKind } from '../game/types';
import { DialogHeader, DialogTabs } from './DialogParts';
import { ElementSvg } from './FantasyArt';
import { HandFigure, RankFigure, RunFigure, ScoringFigure } from './GuideFigures';
import { RichEffectText } from './RichEffectText';
import { Settle } from './Settle';
import { useModalDialog } from './useModalDialog';

export type GuideTab = 'rules' | 'hands' | 'table';
const GUIDE_TABS: readonly { id: GuideTab; label: string }[] = [
  { id: 'rules', label: 'Rules' },
  { id: 'hands', label: 'Poker Hands' },
  { id: 'table', label: 'Fights & Cards' },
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
          {tab === 'hands' ? (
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
                        <span className="guide-row-title">{def.name}</span>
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
          ) : tab === 'rules' ? (
            <div className="rules-guide">
              <section className="rules-block">
                <h2 className="rules-title">Scoring a hand</h2>
                <ScoringFigure />
                <p className="rules-copy">
                  Play up to 5. Lit cards score; extras are spent with the hand. Curios trigger left to right.
                </p>
                <RankFigure />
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
          ) : (
            <div className="rules-guide">
              <section className="rules-block">
                <h2 className="rules-title">Stages and threats</h2>
                <p className="rules-copy">
                  Notches on an opponent&apos;s health bar mark its stages. A single hand stops at the notch, shifts its resistance, cancels its next threat and returns one discard unless Clockwork Key prevents it.
                </p>
                <p className="rules-copy">
                  Threats appear along the top of the opponent&apos;s portrait and trigger after your next play unless you break a stage or play the marked card.
                </p>
              </section>
              <section className="rules-block">
                <h2 className="rules-title">Reagents and treatments</h2>
                <p className="rules-copy">
                  Reagents from the Apothecary permanently alter cards in your hand during a fight without costing a play or discard. Each card holds at most one treatment and one pin.
                </p>
                <dl className="cabinet-glossary">
                  {Object.values(TREATMENTS).map((item) => (
                    <div key={item.id} className="cabinet-glossary-row">
                      <dt className="cabinet-item-name">{item.name}</dt>
                      <dd className="cabinet-item-note"><RichEffectText text={item.rule} /></dd>
                    </div>
                  ))}
                </dl>
              </section>
              <section className="rules-block">
                <h2 className="rules-title">Pins</h2>
                <dl className="cabinet-glossary">
                  {Object.values(PINS).map((item) => (
                    <div key={item.id} className="cabinet-glossary-row">
                      <dt className="cabinet-item-name">{item.name}</dt>
                      <dd className="cabinet-item-note"><RichEffectText text={item.rule} /></dd>
                    </div>
                  ))}
                </dl>
              </section>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
