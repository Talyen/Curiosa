import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { sfx } from '../audio';
import { ELEMENT_LIST, ELEMENTS } from '../game/data';
import { GUIDE_HAND_ORDER, POKER_HAND_DEFS } from '../game/pokerEngine';
import { HandKind } from '../game/types';
import { useModalDialog } from './useModalDialog';
import { handleTablistKeyDown } from './useTablist';

export type GuideTab = 'hands' | 'rules';
const GUIDE_TAB_IDS: readonly GuideTab[] = ['hands', 'rules'];

interface GuideDialogProps {
  open: boolean;
  onClose: () => void;
  initialTab?: GuideTab;
  pokerLevels: Partial<Record<HandKind, number>>;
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
                  const pwr = def.basePower + (lvl - 1) * def.levelPower;
                  const mult = Math.ceil((def.baseMult + (lvl - 1) * def.levelMult) * multScale);
                  return (
                    <div key={key} className="guide-row">
                      <div>
                        <span className="guide-row-title">{def.name}</span>
                        {lvl > 1 && <span className="guide-row-level">Level {lvl}</span>}
                        <span className="guide-row-hint">{HAND_HINTS[key]}</span>
                      </div>
                      <div className="guide-row-score">
                        <span className="val-power">{pwr}</span>
                        <span className="val-x">×</span>
                        <span className="val-mult">{mult}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="guide-note">
                A hand hits for <strong className="val-power">Dmg</strong> times{' '}
                <strong className="val-mult">Mult</strong>. Each scoring card adds Dmg. Cards up to 9 add half their rank,
                rounded down. Tens, Jacks, Queens and Kings add 5, and Aces add 6.
              </p>
            </>
          ) : (
            <div className="rules-guide">
              <section className="rules-block">
                <h2 className="rules-title">Scoring a hand</h2>
                <p className="rules-copy">
                  Play up to five cards. The poker hand sets the starting{' '}
                  <strong className="val-power">Dmg</strong>, its damage, and{' '}
                  <strong className="val-mult">Mult</strong>, which multiplies it. Each scoring card
                  adds Dmg, then your Curios act in the order they lie. Drag a Curio to move it.
                </p>
              </section>
              <section className="rules-block">
                <h2 className="rules-title">Elements</h2>
                <p className="rules-copy">
                  Every card is{' '}
                  {ELEMENT_LIST.map((el, i) => (
                    <span key={el}>
                      {i > 0 && (i === ELEMENT_LIST.length - 1 ? ' or ' : ', ')}
                      <strong style={{ color: ELEMENTS[el].ink }}>{ELEMENTS[el].name}</strong>
                    </span>
                  ))}
                  . Against an opponent’s weakness, each scoring card adds 25% to the hand. Against
                  its resistance, each takes away {bitterResistance ? '50%' : '25%'}. Select the
                  opponent to study it.
                </p>
              </section>
              <section className="rules-block">
                <h2 className="rules-title">The run</h2>
                <p className="rules-copy">
                  Three acts of three fights, and the last of each is a boss. Win before your plays
                  run out. Every play you keep pays $1 in the shop between fights.
                </p>
              </section>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
