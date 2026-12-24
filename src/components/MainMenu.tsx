import { type CSSProperties, useMemo, useState } from 'react';
import { DECK_BY_ID } from '../game/decks';
import { hasFinishedRun, hasRunChoices, type Profile } from '../game/progress';
import { dailyDeal } from '../game/rng';
import { actName, ROMAN } from '../game/rules';
import type { RunState } from '../game/run';
import type { CardSpec, DeckId, ElementType } from '../game/types';
import { CardFace } from './CardFace';
import { MenuConfirm, MenuItem } from './MenuList';
import { elementVars } from './PlayingCard';
import './menu.css';

interface MainMenuProps {
  profile: Profile;
  activeRun: RunState | null;
  hasNewUnlocks: boolean;
  onContinueRun: () => void;
  onOpenNewRun: () => void;
  onStartDaily: (deck: DeckId, omen: number, attunement: ElementType, seed: string, dailyDate: string) => void;
  onOpenCabinet: () => void;
  onOpenHowToPlay: () => void;
  onOpenOptions: () => void;
}

/** The hand on the title screen: the four Archmages and a Queen. */
const TITLE_HAND: CardSpec[] = ([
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
  const today = useMemo(() => dailyDeal(), []);
  const dailyCleared = profile.stats.dailyClears?.includes(today.dateKey) ?? false;

  const resumable =
    activeRun && (activeRun.phase === 'playing' || activeRun.phase === 'shop' || activeRun.phase === 'victory')
      ? activeRun
      : null;
  // With choices to make, the next screen asks before replacing a run. Without them, this one must.
  const asksBeforeNewRun = resumable && !hasRunChoices(profile);

  const startDaily = () => {
    setConfirming(null);
    onStartDaily(today.deck, today.omen, today.attunement, today.seed, today.dateKey);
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
              onSelect={onContinueRun}
              note={`${actName(resumable.encounters[resumable.encounterIndex].act)}, ${
                resumable.phase === 'shop' ? 'Curio Shop' : `battle ${resumable.encounterIndex + 1}`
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
            <MenuItem lead={!resumable} onSelect={() => (asksBeforeNewRun ? setConfirming('new') : onOpenNewRun())}>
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
              note={dailyCleared
                ? 'Cleared today'
                : `${DECK_BY_ID[today.deck].name}${today.omen > 0 ? `, Omen ${ROMAN[today.omen]}` : ''}`}
            >
              Daily Deal
            </MenuItem>
          ))}
          <MenuItem onSelect={onOpenCabinet} fresh={hasNewUnlocks}>Cabinet</MenuItem>
          <MenuItem onSelect={onOpenHowToPlay}>How to Play</MenuItem>
          <MenuItem onSelect={onOpenOptions}>Options</MenuItem>
        </nav>
      </div>
    </section>
  );
}
