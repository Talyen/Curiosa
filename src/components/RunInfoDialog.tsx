import { sfx } from '../audio';
import { copyText } from '../clipboard';
import { useEffect, useRef, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { DECK_BY_ID } from '../game/decks';
import { actName, OMENS, TIER_NAMES } from '../game/rules';
import type { DeckId, Enemy } from '../game/types';
import { RELIC_POOL } from '../game/data';
import { type Unlock, unlockNote } from '../game/progress';
import { CurioArt } from './CurioArt';
import { OmenArt } from './OmenArt';
import { useModalDialog } from './useModalDialog';

interface RunInfoDialogProps {
  open: boolean;
  onClose: () => void;
  deck: DeckId;
  omen: number;
  encounters: Enemy[];
  encounterIndex: number;
  phase: 'playing' | 'shop' | 'victory' | 'defeat';
  seed?: string;
  dailyDate?: string;
  /** The Curio the player is trying for, or the one this run has already earned. */
  goal: Unlock | null;
}

export function RunInfoDialog({
  open,
  onClose,
  deck,
  omen,
  encounters,
  encounterIndex,
  phase,
  seed,
  dailyDate,
  goal,
}: RunInfoDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const copyTimerRef = useRef<number>(0);
  const [copiedSeed, setCopiedSeed] = useState(false);

  const resetCopied = () => {
    window.clearTimeout(copyTimerRef.current);
    setCopiedSeed(false);
  };

  useEffect(() => () => window.clearTimeout(copyTimerRef.current), []);

  const dialogProps = useModalDialog(
    dialogRef,
    open,
    () => {
      resetCopied();
      onClose();
    },
    resetCopied
  );

  const deckInfo = DECK_BY_ID[deck];
  const goalRelic = goal && RELIC_POOL.find((r) => r.id === goal.id);
  const activeOmens = OMENS.filter((o) => o.level <= omen);

  // Group encounters by act (3 fights per act).
  const acts: { act: number; fights: { index: number; tier: Enemy['tier'] }[] }[] = [];
  encounters.forEach((enc, index) => {
    let group = acts.find((g) => g.act === enc.act);
    if (!group) {
      group = { act: enc.act, fights: [] };
      acts.push(group);
    }
    group.fights.push({ index, tier: enc.tier });
  });

  const handleCopySeed = async () => {
    if (!seed) return;
    sfx.uiClick();
    if (!await copyText(seed)) return;
    setCopiedSeed(true);
    window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedSeed(false), 1600);
  };

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog run-info-dialog"
      aria-labelledby="run-info-title"
      {...dialogProps}
    >
      <div className="guide-dialog-inner">
        <div className="guide-header">
          <h1 id="run-info-title" className="guide-title">
            This Run
          </h1>
          <form method="dialog">
            <button type="submit" className="icon-close-btn" aria-label="Close run overview" autoFocus>
              <X size={18} />
            </button>
          </form>
        </div>

        <div className="guide-body">
          <ol className="run-path" aria-label="Fights">
            {acts.map((group) => (
              <li key={group.act} className="run-path-act">
                <span className="run-path-nodes">
                  {group.fights.map((f) => {
                    const past = f.index < encounterIndex || (f.index === encounterIndex && phase !== 'playing');
                    const here = f.index === encounterIndex + (phase === 'shop' ? 1 : 0) && !past;
                    return (
                      <span
                        key={f.index}
                        role="img"
                        aria-label={`${TIER_NAMES[f.tier]}${past ? ', cleared' : here ? (phase === 'shop' ? ', next' : ', now') : ''}`}
                        className={`run-path-node is-${f.tier} ${past ? 'is-cleared' : ''} ${here ? 'is-here' : ''}`}
                      />
                    );
                  })}
                </span>
                <span className="run-act-label">{actName(group.act)}</span>
              </li>
            ))}
          </ol>

          <div className="run-fact">
            <span className={`deck-back is-${deck} is-small`} aria-hidden="true" />
            <div className="run-info-deck-copy">
              <span className="cabinet-item-name">{deckInfo.name}</span>
              <span className="cabinet-item-note">{deckInfo.rule}</span>
            </div>
          </div>

          {activeOmens.map((o) => (
            <div key={o.level} className="run-fact">
              <OmenArt omen={o} />
              <div className="run-info-deck-copy">
                <span className="cabinet-item-name">{o.name}</span>
                <span className="cabinet-item-note">{o.rule}</span>
              </div>
            </div>
          ))}

          {goal && goalRelic && (
            <div className="run-fact">
              <span className="cabinet-curio-art is-silhouette run-goal-art" aria-hidden="true"><CurioArt relic={goalRelic} /></span>
              <div className="run-info-deck-copy">
                <span className="cabinet-item-name">{goal.sought ? 'Goal met' : 'Your goal'}</span>
                <span className="cabinet-item-note">{unlockNote(goal)}</span>
              </div>
            </div>
          )}

          {seed && (
            <div className="run-seed">
              <span className="option-label">{dailyDate ? `Daily run, ${dailyDate}` : 'Seed'}</span>
              <button
                type="button"
                className="opt-seg-btn option-seed-btn"
                onClick={handleCopySeed}
                aria-label={copiedSeed ? 'Seed copied' : `Copy seed ${seed}`}
              >
                <span className="option-seed-code">{seed}</span>
                {copiedSeed ? <Check size={14} /> : <Copy size={14} />}
              </button>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
