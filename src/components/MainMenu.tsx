import type { CSSProperties } from 'react';
import { quitGame } from '../device';
import { hasRunChoices, type Profile } from '../game/progress';
import type { RunState } from '../game/run';
import type { CardSpec, DeckId } from '../game/types';
import { collectionAssets, ensureImages, runAssets, setupAssets } from '../preload';
import { CardFace } from './CardFace';
import { MenuItem } from './MenuList';
import { elementVars } from './PlayingCard';
import './menu.css';

interface MainMenuProps {
  profile: Profile;
  mainRun: RunState | null;
  lastChoice: { deck: DeckId; omen: number };
  onResume: (run: RunState) => void;
  onOpenNewRun: () => void;
  onOpenCollection: () => void;
  onOpenHowToPlay: () => void;
  onOpenOptions: () => void;
}

/** The hand on the title screen: the four Archmages and a Queen. */
const TITLE_HAND: CardSpec[] = ([
  ['nature', 12], ['frost', 14], ['fire', 14], ['arcane', 14], ['nature', 14],
] as const).map(([element, rank]) => ({ uid: `${element}-${rank}`, element, rank }));

export function MainMenu({
  profile,
  mainRun,
  lastChoice,
  onResume,
  onOpenNewRun,
  onOpenCollection,
  onOpenHowToPlay,
  onOpenOptions,
}: MainMenuProps) {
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
          {mainRun && (
            <MenuItem
              lead
              onIntent={() => { void ensureImages(runAssets(mainRun)); }}
              onSelect={() => onResume(mainRun)}
            >
              Continue
            </MenuItem>
          )}
          <MenuItem
            lead={!mainRun}
            onIntent={() => { if (hasRunChoices(profile)) void ensureImages(setupAssets(lastChoice.deck, lastChoice.omen)); }}
            onSelect={onOpenNewRun}
          >
            New Run
          </MenuItem>
          <MenuItem
            onIntent={() => { void ensureImages(collectionAssets()); }}
            onSelect={onOpenCollection}
          >
            Collection
          </MenuItem>
          <MenuItem onSelect={onOpenHowToPlay}>How to Play</MenuItem>
          <MenuItem onSelect={onOpenOptions}>Options</MenuItem>
          {quitGame && <MenuItem onSelect={quitGame}>Quit</MenuItem>}
        </nav>
      </div>
    </section>
  );
}
