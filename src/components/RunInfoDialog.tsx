import type { Bounty } from '../game/run';
import { sfx } from '../audio';
import { copyText } from '../clipboard';
import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { CHALLENGE_BY_ID } from '../game/challenges';
import { DECK_BY_ID } from '../game/decks';
import { actName, OMENS, TIER_NAMES } from '../game/rules';
import { affinityRates, TRAITS } from '../game/traits';
import type { ChallengeId, CharterId, DeckId, Enemy, HandKind } from '../game/types';
import { ELEMENTS, RELIC_POOL } from '../game/data';
import { CHARTERS } from '../game/charters';
import { EVENTS } from '../game/events';
import { raisedNames } from '../game/pokerEngine';
import { type Unlock, unlockNote } from '../game/progress';
import { DialogHeader, Fact } from './DialogParts';
import { CurioArt } from './CurioArt';
import { EventArt } from './EventArt';
import { ElementSvg } from './FantasyArt';
import { OmenArt } from './OmenArt';
import { CharterArt } from './ShopArt';
import { useModalDialog } from './useModalDialog';

interface RunInfoDialogProps {
  open: boolean;
  onClose: () => void;
  deck: DeckId;
  challenge?: ChallengeId;
  omen: number;
  encounters: Enemy[];
  encounterIndex: number;
  phase: 'playing' | 'shop' | 'victory' | 'defeat';
  charters: CharterId[];
  /** What bargains struck along the way still cost, and what they gave. */
  extraCurioSlots: number;
  handSizeMod: number;
  discardPenalty: number;
  pokerLevels: Partial<Record<HandKind, number>>;
  handsPlayed: Partial<Record<HandKind, number>>;
  payout: Bounty | null;
  seed?: string;
  dailyDate?: string;
  /** The Curio the player is trying for, or the one this run has already earned. */
  goal: Unlock | null;
  /** The upcoming Boss of the current act, shown for planning. */
  actBoss?: Enemy | null;
  bitterResistance?: boolean;
}

export function RunInfoDialog({
  open,
  onClose,
  deck,
  challenge,
  omen,
  encounters,
  encounterIndex,
  phase,
  charters,
  extraCurioSlots,
  handSizeMod,
  discardPenalty,
  pokerLevels,
  handsPlayed,
  payout,
  seed,
  dailyDate,
  goal,
  actBoss,
  bitterResistance = false,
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
  const challengeInfo = challenge ? CHALLENGE_BY_ID[challenge] : null;
  const goalRelic = goal && RELIC_POOL.find((r) => r.id === goal.id);
  const activeOmens = OMENS.filter((o) => o.level <= omen);
  const bossRates = actBoss && affinityRates(actBoss, bitterResistance);
  const showBoss = Boolean(actBoss && (phase === 'playing' || phase === 'shop'));

  const bargains = [
    extraCurioSlots > 0 && { id: 'aether-vellum' as const, rule: `Carry ${extraCurioSlots} more Curio${extraCurioSlots === 1 ? '' : 's'}. Hand size −${-handSizeMod}.` },
    discardPenalty > 0 && { id: 'philosophers-salt' as const, rule: `${discardPenalty} fewer Discard${discardPenalty === 1 ? '' : 's'} in every fight.` },
  ].filter((b) => b !== false);
  const raisedHands = (Object.entries(pokerLevels) as [HandKind, number][])
    .filter(([, level]) => level > 1).sort((a, b) => b[1] - a[1]);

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
        <DialogHeader id="run-info-title" closeLabel="Close run overview">This Run</DialogHeader>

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

          {showBoss && actBoss && bossRates && (
            <div className="run-boss">
              <img className="run-boss-art" src={actBoss.art} alt="" decoding="sync" draggable={false} />
              <div className="run-boss-copy">
                <span className="run-act-label">{actName(actBoss.act)} Boss</span>
                <strong className="run-boss-name">{actBoss.name}</strong>
                <div className="run-boss-affinities">
                  <span style={{ color: ELEMENTS[actBoss.weakness].ink }} aria-label={`Weak to ${ELEMENTS[actBoss.weakness].name}, ${bossRates.weak}`}>
                    <ElementSvg element={actBoss.weakness} size={14} /> Weak to {ELEMENTS[actBoss.weakness].name}
                  </span>
                  <span style={{ color: ELEMENTS[actBoss.resistance].ink }} aria-label={`Resists ${ELEMENTS[actBoss.resistance].name}, ${bossRates.resist}`}>
                    <ElementSvg element={actBoss.resistance} size={14} /> Resists {ELEMENTS[actBoss.resistance].name}
                  </span>
                </div>
                {actBoss.traits.map((t) => (
                  <p key={t} className="run-boss-trait"><strong>{TRAITS[t].name}</strong> {TRAITS[t].rule(actBoss)}</p>
                ))}
              </div>
            </div>
          )}

          <Fact
            art={<span className={`deck-back is-${deck} is-small`} aria-hidden="true" />}
            name={challengeInfo ? challengeInfo.name : deckInfo.name}
            note={challengeInfo ? challengeInfo.rule : deckInfo.rule}
          />

          {payout && (
            <p className="rules-copy">
              {`Last payout: $${payout.reward} bounty, $${payout.unusedPlays} for spare plays and $${payout.interest} interest.${payout.mintingBonus + payout.wagerBonus ? ` Bonuses paid $${payout.mintingBonus + payout.wagerBonus}.` : ''}`}
            </p>
          )}
          {charters.map((id) => (
            <Fact key={id} art={<span className="run-charter-art"><CharterArt id={id} /></span>} name={CHARTERS[id].name} note={CHARTERS[id].rule} />
          ))}

          {bargains.map(({ id, rule }) => (
            <Fact key={id} art={<span className="run-bargain-art" aria-hidden="true"><EventArt id={id} /></span>}
              name={EVENTS[id].name} note={rule} />
          ))}

          {raisedHands.length > 0 && (
            <ul className="run-hands" aria-label="Hand levels">
              {raisedHands.map(([kind, level]) => (
                <li key={kind}><span>{raisedNames(kind, handsPlayed).join(' and ')}</span> <span className="run-hand-level">Level {level}</span></li>
              ))}
            </ul>
          )}

          {activeOmens.map((o) => (
            <Fact key={o.level} art={<OmenArt omen={o} />} name={o.name} note={o.rule} />
          ))}

          {goal && goalRelic && (
            <Fact
              art={<span className="cabinet-curio-art is-silhouette run-goal-art" aria-hidden="true"><CurioArt relic={goalRelic} /></span>}
              name={goal.sought ? 'Goal met' : 'Your goal'}
              note={unlockNote(goal)}
            />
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
