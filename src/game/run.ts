/**
 * Public entry point for run rules. Implementation is split across:
 * - runState.ts  (state types, rules lookups, shared pure helpers)
 * - runCombat.ts (starting runs/fights, scoring, playing, discarding, satchel)
 * - runShop.ts   (shop, crates, events, trophies, endless, summary)
 */
export {
  actBossOf,
  ailingIds,
  bitterAhead,
  canLeave,
  stuckIds,
  silenced,
  challengeCurios,
  enemyOf,
  fightRulesOf,
  interestFor,
  isCrateOpen,
  MAX_INTEREST,
  rulesOf,
  sellValue,
  sortHand,
  yetToDraw,
  type Crate,
  type CrateKind,
  type Move,
  type RunState,
  type RunStats,
  type ShopUnlocks,
  type TomeOffer,
} from './runState.ts';

export {
  applyFromSatchel,
  aimedAt,
  nextDiscardWakes,
  openLock,
  beatsDuel,
  curioStanding,
  discardCards,
  enterFight,
  playCards,
  scoreCards,
  startFight,
  startRun,
  type Play,
} from './runCombat.ts';

export {
  answerEvent,
  applyShopReagent,
  buyCharter,
  buyCurio,
  buyReagent,
  buySpecimen,
  formatRunSummary,
  leaveCrate,
  leaveTrophy,
  moveCard,
  moveCurio,
  openCrate,
  openShop,
  orderMatters,
  passEvent,
  reagentPrice,
  reagentSellValue,
  rerollShop,
  sellCurio,
  sellReagent,
  takeBack,
  studyTome,
  takeTrophy,
  type Bounty,
} from './runShop.ts';
