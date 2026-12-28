import type { CSSProperties } from 'react';
import { DECK_BY_ID } from '../game/decks';
import { dailyOn, dailyStreak, hasFinishedRun, hasRunChoices, type Profile } from '../game/progress';
import { actName, ROMAN } from '../game/rules';
import type { RunState } from '../game/run';
import type { CardSpec, DeckId } from '../game/types';
import { cabinetTabAssets, ensureImages, runAssets, setupAssets, titleOpponent } from '../preload';
import { CardFace } from './CardFace';
import { MenuItem } from './MenuList';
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

const REPLACES = 'Replaces your current run';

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

  return (
    <section className="title-screen" aria-labelledby="main-menu-title">
      <img className="title-opponent" src={titleOpponent(resumable, today.dateKey)} alt="" aria-hidden="true" decoding="sync" draggable={false} />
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
          <MenuItem
            lead={!resumable}
            note={resumable && !hasRunChoices(profile) ? REPLACES : undefined}
            onIntent={() => { if (hasRunChoices(profile)) void ensureImages(setupAssets()); }}
            onSelect={onOpenNewRun}
          >
            New Run
          </MenuItem>
          {hasFinishedRun(profile) && (
            <MenuItem
              onSelect={() => onStartDaily(today.deck, today.omen, today.seed, today.dateKey)}
              note={resumable ? `${dailySetup}. ${REPLACES}` : dailyNote === dailySetup ? dailyNote : `${dailySetup}. ${dailyNote}`}
            >
              Daily Deal
            </MenuItem>
          )}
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
