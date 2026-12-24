import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { sfx } from '../audio';
import { ELEMENT_LIST, ELEMENTS } from '../game/data';
import { GUIDE_HAND_ORDER, handAtLevel, POKER_HAND_DEFS } from '../game/pokerEngine';
import { HandKind } from '../game/types';
import { ElementSvg } from './FantasyArt';
import { HandFigure, RankFigure, RunFigure, ScoringFigure } from './GuideFigures';
import { useModalDialog } from './useModalDialog';
import { handleTablistKeyDown } from './useTablist';

export type GuideTab = 'hands' | 'rules';
const GUIDE_TAB_IDS: readonly GuideTab[] = ['hands', 'rules'];

interface GuideDialogProps {
  open: boolean;
  onClose: () => void;
  initialTab?: GuideTab;
  pokerLevels: Partial<Record<HandKind, number>>;
  /** How often each hand has been played this run. */
  handsPlayed: Partial<Record<HandKind, number>>;
  /** The Iron Deck raises every hand's starting Mult. */
  multScale: number;
  /** Fifth Omen: resisted cards subtract twice as much. */
  bitterResistance?: boolean;
}

const HAND_HINTS: Record<HandKind, string> = {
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
      <div className="guide-dialog-inner">
        <div className="guide-header">
          <h1 id="guide-dialog-title" className="guide-title">
            How to Play
          </h1>
          <form method="dialog">
            <button type="submit" className="icon-close-btn" aria-label="Close guide" autoFocus>
              <X size={18} />
            </button>
          </form>
        </div>

        <div className="dialog-tabs" role="tablist" aria-label="Reference sections">
          <button
            id="guide-tab-hands"
            type="button"
            role="tab"
            aria-selected={tab === 'hands'}
            tabIndex={tab === 'hands' ? 0 : -1}
            className={`dialog-tab ${tab === 'hands' ? 'is-active' : ''}`}
            onClick={() => {
              if (tab !== 'hands') sfx.uiTab();
              setTab('hands');
            }}
            onKeyDown={(e) => handleTablistKeyDown(e, GUIDE_TAB_IDS, tab, setTab)}
          >
            Poker Hands
          </button>
          <button
            id="guide-tab-rules"
            type="button"
            role="tab"
            aria-selected={tab === 'rules'}
            tabIndex={tab === 'rules' ? 0 : -1}
            className={`dialog-tab ${tab === 'rules' ? 'is-active' : ''}`}
            onClick={() => {
              if (tab !== 'rules') sfx.uiTab();
              setTab('rules');
            }}
            onKeyDown={(e) => handleTablistKeyDown(e, GUIDE_TAB_IDS, tab, setTab)}
          >
            Rules
          </button>
        </div>

        <div className="guide-body" role="tabpanel" aria-labelledby={`guide-tab-${tab}`}>
          {tab === 'hands' ? (
            <>
              <div>
                {GUIDE_HAND_ORDER.map((key) => {
                  const def = POKER_HAND_DEFS[key];
                  const lvl = pokerLevels[key] ?? 1;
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
          ) : (
            <div className="rules-guide">
              <section className="rules-block">
                <h2 className="rules-title">Scoring a hand</h2>
                <ScoringFigure />
                <p className="rules-copy">
                  Play up to five cards. The hand sets <strong className="val-power">Dmg</strong> and{' '}
                  <strong className="val-mult">Mult</strong>, its cards add Dmg, then your Curios act in order.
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
                  <div><dt>Weakness</dt><dd>+25% a card</dd></div>
                  <div><dt>Resistance</dt><dd>−{bitterResistance ? '50%' : '25%'} a card</dd></div>
                </dl>
              </section>
              <section className="rules-block">
                <h2 className="rules-title">The run</h2>
                <RunFigure />
                <p className="rules-copy">
                  Win each fight before your plays run out. Every play you keep pays $1.
                </p>
              </section>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
