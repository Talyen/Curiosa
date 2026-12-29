/**
 * Public entry point for run rules. Implementation is split across:
 * - runState.ts  (state types, rules lookups, shared pure helpers)
 * - runCombat.ts (starting runs/fights, scoring, playing, discarding, satchel)
 * - runShop.ts   (shop, crates, rivals, skips, events, trophies, endless, summary)
 */
export {
  actBossOf,
  bitterAhead,
  challengeCurios,
  earnsStageDiscard,
  enemyOf,
  fightRulesOf,
  interestFor,
  isCrateOpen,
  MAX_INTEREST,
  rulesOf,
  sellValue,
  sortHand,
  stakesGold,
  WAGER_GOLD_BONUS,
  WAGER_SECOND_GOLD_BONUS,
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
  curioStanding,
  discardCards,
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
  chooseRival,
  continueEndless,
  formatRunSummary,
  leaveCrate,
  leaveShop,
  leaveTrophy,
  moveCard,
  moveCurio,
  openCrate,
  openShop,
  orderMatters,
  passEvent,
  reagentSellValue,
  rerollShop,
  sellCurio,
  sellReagent,
  skipFight,
  skipOffer,
  studyTome,
  takeTrophy,
  type Bounty,
} from './runShop.ts';
