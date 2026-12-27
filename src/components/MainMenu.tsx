import { type CSSProperties, useState } from 'react';
import { DECK_BY_ID } from '../game/decks';
import { dailyOn, dailyStreak, hasFinishedRun, hasRunChoices, type Profile } from '../game/progress';
import { actName, ROMAN } from '../game/rules';
import type { RunState } from '../game/run';
import type { CardSpec, DeckId } from '../game/types';
import { cabinetTabAssets, ensureImages, runAssets, setupAssets } from '../preload';
import { CardFace } from './CardFace';
import { MenuConfirm, MenuItem } from './MenuList';
import { elementVars } from './PlayingCard';
import { useToday } from './useToday';
import './menu.css';

interface MainMenuProps {
  profile: Profile;
  activeRun: RunState | null;
  hasNewUnlocks: boolean;
  onContinueRun: () => void;
  onOpenNewRun: () => void;
  onStartDaily: (deck: DeckId, omen: number, seed: string, dailyDate: string) => void;
  onOpenCabinet: () => void;
  onOpenHowToPlay: () => void;
  onOpenOptions: () => void;
}

/** The hand on the title screen: the four Archmages and a Queen. */
export const TITLE_HAND: CardSpec[] = ([
  ['nature', 12], ['frost', 14], ['fire', 14], ['arcane', 14], ['nature', 14],
] as const).map(([element, rank]) => ({ uid: `${element}-${rank}`, element, rank }));

export function MainMenu({
  profile,
  activeRun,
  hasNewUnlocks,
  onContinueRun,
  onOpenNewRun,
  onStartDaily,
  onOpenCabinet,
  onOpenHowToPlay,
  onOpenOptions,
}: MainMenuProps) {
  const [confirming, setConfirming] = useState<'new' | 'daily' | null>(null);
  const today = useToday();
  const dailyCleared = profile.stats.dailyClears?.includes(today.dateKey) ?? false;
  const tried = dailyOn(profile, today.dateKey);
  const streak = dailyStreak(profile, today.dateKey);
  const dailySetup = `${DECK_BY_ID[today.deck].name}${today.omen > 0 ? `, Omen ${ROMAN[today.omen]}` : ''}`;
  const dailyNote = dailyCleared
    ? streak > 1 ? `Cleared ${streak} days running` : 'Cleared today'
    : tried ? `Your best today, ${actName(tried.act - 1)}`
    : dailySetup;

  const resumable =
    activeRun && (activeRun.phase === 'playing' || activeRun.phase === 'shop' || activeRun.phase === 'victory')
      ? activeRun
      : null;
  // With choices to make, the next screen asks before replacing a run. Without them, this one must.
  const asksBeforeNewRun = resumable && !hasRunChoices(profile);

  const startDaily = () => {
    setConfirming(null);
    onStartDaily(today.deck, today.omen, today.seed, today.dateKey);
  };

  return (
    <section className="title-screen" aria-labelledby="main-menu-title">
      <div className="title-hand" aria-hidden="true">
        {TITLE_HAND.map((card, i) => (
          <span key={card.uid} className="title-card-seat" style={{ '--i': i - 2 } as CSSProperties}>
            <span className="p-card title-card" style={elementVars(card)}><CardFace card={card} /></span>
          </span>
        ))}
      </div>

      <div className="title-column">
        <h1 className="title-wordmark" id="main-menu-title">Curiosa</h1>
        <nav className="menu-list" aria-label="Main menu">
          {resumable && (
            <MenuItem
              lead
              onIntent={() => { void ensureImages(runAssets(resumable)); }}
              onSelect={onContinueRun}
              note={resumable.phase === 'victory' ? 'Victory' : `${actName(resumable.encounters[resumable.encounterIndex].act)}, ${
                resumable.phase === 'shop' ? 'Curio Shop' : resumable.encounters[resumable.encounterIndex].name
              }`}
            >
              Continue
            </MenuItem>
          )}
          {confirming === 'new' ? (
            <MenuConfirm
              question="Replace your saved run?"
              confirm="New Run"
              onConfirm={onOpenNewRun}
              onCancel={() => setConfirming(null)}
            />
          ) : (
            <MenuItem
              lead={!resumable}
              onIntent={() => { if (hasRunChoices(profile)) void ensureImages(setupAssets()); }}
              onSelect={() => (asksBeforeNewRun ? setConfirming('new') : onOpenNewRun())}
            >
              New Run
            </MenuItem>
          )}
          {hasFinishedRun(profile) && (confirming === 'daily' ? (
            <MenuConfirm
              question="Replace your saved run?"
              confirm="Start Daily"
              onConfirm={startDaily}
              onCancel={() => setConfirming(null)}
            />
          ) : (
            <MenuItem
              onSelect={() => (resumable ? setConfirming('daily') : startDaily())}
              note={dailyNote === dailySetup ? dailyNote : `${dailySetup}. ${dailyNote}`}
            >
              Daily Deal
            </MenuItem>
          ))}
          <MenuItem
            onIntent={() => { void ensureImages(cabinetTabAssets('curios')); }}
            onSelect={onOpenCabinet}
            fresh={hasNewUnlocks}
          >
            Cabinet
          </MenuItem>
          <MenuItem onSelect={onOpenHowToPlay}>How to Play</MenuItem>
          <MenuItem onSelect={onOpenOptions}>Options</MenuItem>
        </nav>
      </div>
    </section>
  );
}
