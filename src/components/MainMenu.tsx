import { type CSSProperties, useMemo, useState } from 'react';
import { RELIC_POOL } from '../game/data';
import { DECK_BY_ID, DECKS } from '../game/decks';
import { ENEMY_POOLS } from '../game/enemies';
import type { Profile } from '../game/progress';
import { REAGENT_LIST } from '../game/reagents';
import { dailyDeal } from '../game/rng';
import { actName, OMENS, ROMAN } from '../game/rules';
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

const TOTAL_ENEMIES =
  ENEMY_POOLS.normal.length + ENEMY_POOLS.elite.length + ENEMY_POOLS.boss.length;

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
  const [confirmDaily, setConfirmDaily] = useState(false);
  const today = useMemo(() => dailyDeal(), []);
  const dailyCleared = profile.stats.dailyClears?.includes(today.dateKey) ?? false;

  const resumable = activeRun && (activeRun.phase === 'playing' || activeRun.phase === 'shop') ? activeRun : null;
  const found =
    profile.decks.length + profile.curios.length + profile.reagents.length + profile.omen +
    (profile.enemies?.length ?? 0);
  const total = DECKS.length + RELIC_POOL.length + REAGENT_LIST.length + OMENS.length + TOTAL_ENEMIES;

  const startDaily = () => {
    setConfirmDaily(false);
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
          <MenuItem lead={!resumable} onSelect={onOpenNewRun}>New Run</MenuItem>
          {confirmDaily ? (
            <MenuConfirm
              question="Replace your saved run?"
              confirm="Start Daily"
              onConfirm={startDaily}
              onCancel={() => setConfirmDaily(false)}
            />
          ) : (
            <MenuItem
              onSelect={() => (resumable ? setConfirmDaily(true) : startDaily())}
              note={dailyCleared
                ? 'Cleared today'
                : `${DECK_BY_ID[today.deck].name}${today.omen > 0 ? `, Omen ${ROMAN[today.omen]}` : ''}`}
            >
              Daily Deal
            </MenuItem>
          )}
          <MenuItem onSelect={onOpenCabinet} fresh={hasNewUnlocks} note={`${found} of ${total}`}>Cabinet</MenuItem>
          <MenuItem onSelect={onOpenHowToPlay}>How to Play</MenuItem>
          <MenuItem onSelect={onOpenOptions}>Options</MenuItem>
        </nav>
      </div>
    </section>
  );
}
