import { at } from './list.ts';
import { armorCapOf, HEATED_CAP, HEATED_X, hasTrait } from './traits.ts';
import { ELEMENTS } from './data.ts';
import type { Ailment, ElementType, Enemy, ThreatId } from './types.ts';

/**
 * How opponents fight back. Their health falls one stage at a time, and between a player's hands they do
 * what they said they would. A hand that breaks a stage stops a normal enemy, and puts a boss off once, unless
 * the hand itself is what set the move off.
 */

interface ThreatDef {
  id: ThreatId;
  /** Short thematic verb shown on the enemy's wax-sealed omen crest. */
  short: string;
  /** Follows "Next:", in the words of what will happen. */
  tell: string;
  /** Said over it as it is done. */
  done: string;
  /** What a player can do about it, for whoever looks closer. */
  rule: string;
  /** Only bosses do this. */
  boss?: boolean;
  /** Set off by what the player plays or keeps, so breaking a phase doesn't put it off. */
  answers?: boolean;
  /** The one opponent whose own move this is. A boss opens with it, and comes back to it every other turn. */
  by?: string;
  /** All a normal enemy ever does: once as it arrives, and again after every play. */
  ability?: boolean;
  /** Scoring this element undoes what has been done and stops it for that play. */
  foil?: ElementType;
  /** Said when it is undone that way. */
  undone?: string;
  /** It acts on Curios, so it is wasted on a player who has none yet. */
  onCurios?: boolean;
}

export const THREATS: Record<ThreatId, ThreatDef> = {
  snatch: { id: 'snatch', short: 'Takes card', done: 'Card taken', tell: 'takes the marked card', rule: 'Discards the marked card if Held after your next Play' },
  steal: { id: 'steal', short: 'Steals $2', done: 'Stole $2', tell: 'steals $2', rule: 'Steals $2 after your next Play' },
  sap: { id: 'sap', short: 'Takes discard', done: 'Took a discard', tell: 'takes a discard', rule: 'Removes 1 Discard after your next Play' },
  hush: { id: 'hush', short: 'Silences Curio', done: 'Silenced', tell: 'silences your first Curio', rule: 'After your next Play, silences your leftmost Curio for 1 Play', boss: true },
  petrify: { id: 'petrify', short: 'Petrifies card', done: 'Turned to stone', tell: 'turns the marked card to stone', rule: 'Turns the marked card into a Fossil if still Held', boss: true, by: 'stone-titan' },
  root: { id: 'root', short: 'Roots card', done: 'Card rooted', tell: 'roots the marked card', rule: 'Roots the marked card if Held, leaving only by scoring and healing 5% each Play', boss: true, by: 'blight-treant' },
  heat: { id: 'heat', short: 'Heats Curio', done: 'Curio burned out', tell: 'heats the marked Curio', rule: `If triggered, gives {r:×${HEATED_X} Mult} then is silenced for 1 Play`, boss: true, answers: true, by: 'forge-golem' },
  thirst: { id: 'thirst', short: 'Drinks Face cards', done: 'Drank', tell: 'drinks from the Face cards you keep', rule: 'Heals 5% HP per Face card Held on your next Play', boss: true, answers: true, by: 'blood-countess' },
  freeze: { id: 'freeze', short: 'Freezes element', done: 'Frozen out', tell: 'freezes a hand of one element', rule: 'If your next Play is one element, discards Held cards of it', boss: true, answers: true, by: 'frostwarden' },
  maul: { id: 'maul', short: 'Mauls card', done: 'Card torn up', tell: 'tears up the marked card', rule: 'Removes the marked card from your deck if still Held', boss: true, by: 'iron-bear', undone: 'Fed' },
  purify: { id: 'purify', short: 'Purifies card', done: 'Purified', tell: 'purifies the marked card', rule: "Strips the marked card's treatment if still Held", boss: true, by: 'seraph' },
  hook: { id: 'hook', short: 'Drags Curio', done: 'Pulled closer', tell: 'drags off the hooked Curio', rule: 'Takes the hooked Curio for this fight after 2 Plays\nScoring Nature breaks the chain', by: 'hook-hunter', ability: true, foil: 'nature', undone: 'Chain broken', onCurios: true },
  smother: { id: 'smother', short: 'Smoke drifts', done: 'The smoke moved', tell: 'drifts to the next Curio', rule: 'Smoke silences one Curio, drifting to the next after each Play', by: 'smoke-wraith', ability: true, onCurios: true },
  ignite: { id: 'ignite', short: 'Sets alight', done: 'Card set alight', tell: 'sets a Held card alight', rule: 'Burning cards turn to ash if Held through a Play\nScoring Frost puts them out', by: 'molten-crawler', ability: true, foil: 'frost', undone: 'Fires out' },
  cage: { id: 'cage', short: 'Cages card', done: 'Card caged', tell: 'cages the marked card', rule: 'Cages the marked card if Held\nScoring Fire melts every cage', by: 'haunted-cage', ability: true, foil: 'fire', undone: 'Cages melted' },
  web: { id: 'web', short: 'Spins web', done: 'Web spun', tell: 'ties one more card', rule: 'Ties two cards, then one more after each Play. If one leaves your hand, the rest are discarded\nScoring Frost snaps the web', by: 'iron-spider', ability: true, foil: 'frost', undone: 'Web snapped' },
  brand: { id: 'brand', short: 'Brands card', done: 'Card branded', tell: 'brands the marked card', rule: 'Turns the marked card to Fire for this fight if Held', by: 'brander', ability: true },
  ice: { id: 'ice', short: 'Ice creeps', done: 'Frozen', tell: 'freezes the outer cards', rule: 'Freezes the outermost cards you Hold after each Play\nScoring Fire thaws them all', by: 'icicle-lurker', ability: true, foil: 'fire', undone: 'Thawed' },
  camouflage: { id: 'camouflage', short: 'Camouflages', done: 'Changed color', tell: 'takes on the element you score most', rule: 'Takes on the element you score most, and resists it', by: 'cave-stalker', ability: true },
  duel: { id: 'duel', short: 'Duels', done: 'Card cut', tell: 'cuts the marked card', rule: 'Discards the marked card if Held, unless you score a higher card than his', by: 'frozen-duelist', ability: true, undone: 'Duel won' },
  tangle: { id: 'tangle', short: 'Tangles cards', done: 'Tangled', tell: 'tangles cards you want to throw away', rule: 'Tangles 3 cards after each Play, which can’t be Discarded\nScoring Nature frees them', by: 'frost-jelly', ability: true, foil: 'nature', undone: 'Let go' },
  cocoon: { id: 'cocoon', short: 'Spins cocoon', done: 'Cocoon spun', tell: 'wraps the marked card', rule: 'Cocoons the marked card if Held\nAfter your next Play it hatches into two Frost copies', by: 'frost-moth', ability: true },
  gale: { id: 'gale', short: 'Blows away', done: 'Blown away', tell: 'blows away the cards you keep', rule: 'Discards every card you Hold after each Play', by: 'blizzard', ability: true },
  spores: { id: 'spores', short: 'Spores spread', done: 'Spores spread', tell: 'spreads to the next card', rule: 'Mushrooms spread after each Play, turning the next card to the same rank\nScoring Fire burns them off', by: 'spore-cap', ability: true, foil: 'fire', undone: 'Burned off' },
  spear: { id: 'spear', short: 'Watches card', done: 'Speared', tell: 'spears the marked card if you Discard', rule: 'If you Discard, takes the marked card you still Hold', by: 'blight-heron', ability: true },
  regrow: { id: 'regrow', short: 'Regrows', done: 'Regrew', tell: 'regrows', rule: 'Heals 8% HP after each Play\nScoring Fire sets it alight, and it burns instead', by: 'wicker-sentinel', ability: true, foil: 'fire', undone: 'Set alight' },
  smolder: { id: 'smolder', short: 'Burns', done: 'Burned', tell: 'burns', rule: 'Loses 8% HP after each Play', by: 'wicker-sentinel' },
  gulp: { id: 'gulp', short: 'Swallows card', done: 'Swallowed', tell: 'swallows the marked card', rule: 'Swallows the marked card if Held, up to 3\nScoring Frost makes it spit them all back', by: 'mire-toad', ability: true, foil: 'frost', undone: 'Spat out' },
  gnaw: { id: 'gnaw', short: 'Gnaws card', done: 'Color eaten', tell: 'eats the color off the marked card', rule: 'Takes the element off the marked card if Held', by: 'blight-beetle', ability: true },
  bite: { id: 'bite', short: 'Bites card', done: 'Bitten off', tell: 'bites off the marked card', rule: 'Bites off the marked card for this fight if Held, unless you score its Weakness\nThe Weakness changes each Play', by: 'blood-serpent', ability: true, undone: 'Driven off' },
  creep: { id: 'creep', short: 'Takes Face cards', done: 'Took Face cards', tell: 'steps closer when you Discard', rule: 'Steps closer each time you Discard\nThe third step takes every Face card you Hold', by: 'stone-angel', ability: true },
  wed: { id: 'wed', short: 'Weds cards', done: 'Followed', tell: 'weds two of your cards', rule: 'Weds your highest card to your lowest. If one leaves your hand, the other is discarded', by: 'ghost-bride', ability: true },
  snuff: { id: 'snuff', short: 'Settles on Curio', done: 'Drawn to the flame', tell: 'stays on your Curio', rule: 'Silences the Curio it sits on\nScoring Fire draws it to the next one', by: 'death-moth', ability: true, onCurios: true },
  rise: { id: 'rise', short: 'Will rise again', done: 'Rose again', tell: 'gets back up when it falls', rule: 'Gets back up once with 25% HP, unless the hand that fells it scores Arcane', by: 'tomb-knight', ability: true },
  hunt: { id: 'hunt', short: 'Hunts card', done: 'Carried off', tell: 'carries off your highest card', rule: 'Carries off your highest card for this fight if Held', by: 'belfry-owl', ability: true },
  saw: { id: 'saw', short: 'Saws card', done: 'Sawn in half', tell: 'saws the marked card in two', rule: 'Saws the marked card in two if Held\nEach half has half the rank', by: 'log-reaver', ability: true },
  aim: { id: 'aim', short: 'Takes aim', done: 'Shot through', tell: 'shoots every card in its sights', rule: 'Discards every card of the rank in its sights that you still Hold', by: 'ridge-scout', ability: true },
  fetch: { id: 'fetch', short: 'Fetches', done: 'Fetched', tell: 'fetches a card when you Discard', rule: 'Brings one card back each time you Discard', by: 'briar-hound', ability: true },
  stoke: { id: 'stoke', short: 'Lights cards', done: 'Set alight', tell: 'sets a card alight when you Discard', rule: 'Each Discard sets a Held card alight, and it is ash if Held through a Play\nDiscarding Frost puts every fire out until you Play', by: 'hearth-stalker', ability: true, undone: 'Fire out' },
  net: { id: 'net', short: 'Casts net', done: 'Hauled in', tell: 'hauls in the netted cards', rule: 'Discards the netted cards you still Hold, then nets 3 more', by: 'gorge-angler', ability: true },
  lock: { id: 'lock', short: 'Padlocks Curios', done: 'Locked', tell: 'keeps your Curios locked', rule: 'Padlocked Curios do nothing\nEach opens for {g:$2}', by: 'toll-keeper', ability: true, onCurios: true },
  call: { id: 'call', short: 'Calls a hand', done: 'Took a Discard', tell: 'takes a Discard unless you play the hand she calls', rule: 'Play the hand she calls to gain a Discard\nPlay any other and she takes one', by: 'veiled-cantor', ability: true, undone: 'Answered' },
  tithe: { id: 'tithe', short: 'Takes Gilded', done: 'Tithe taken', tell: 'takes every Gilded card you keep', rule: 'Turns a card Gilded each Play\nTakes Gilded cards for this fight if Held', by: 'gilded-templar', ability: true },
  accuse: { id: 'accuse', short: 'Accuses', done: 'Set alight', tell: 'sets the accused cards alight', rule: 'Held cards of the accused element catch fire, then turn to ash if Held again\nScoring Frost puts them out', by: 'flame-inquisitor', ability: true, foil: 'frost', undone: 'Fires out' },
  stain: { id: 'stain', short: 'Moves colors', done: 'The light moved', tell: 'moves the colors of the cards you keep', rule: 'After each Play, the elements of Held cards move one card to the right for this fight', by: 'hymnal-wraith', ability: true },
  lend: { id: 'lend', short: 'Swaps Curio', done: 'Curio swapped', tell: 'keeps your Curio in her box', rule: 'Takes a Curio and lends you another\nStaggering her gets yours back', by: 'reliquary-archivist', ability: true, onCurios: true },
  crumble: { id: 'crumble', short: 'Drops Rubble', done: 'Rubble fell', tell: 'drops Rubble into your hand', rule: 'Drops Rubble into your hand after each Play, up to 3\nRubble can only be discarded', by: 'cloister-statue', ability: true },
  burrow: { id: 'burrow', short: 'Burrows', done: 'Dived', tell: 'dives out of reach', rule: 'Dives after each Play, and only a Discard brings it back up\nWith no Discards left it stays up', by: 'canyon-wyrm', ability: true },
  offer: { id: 'offer', short: 'Wants offering', done: 'Turned to stone', tell: 'turns the marked card to Rubble if Held, unless it is given what it wants', rule: 'Score or Discard the element it wants, or the marked card turns to Rubble for this fight if Held', by: 'stone-idol', ability: true, undone: 'Pleased' },
  sting: { id: 'sting', short: 'Stings card', done: 'Card stung', tell: 'stings the marked card', rule: 'Turns the marked card to cracked Crystal if Held\nIt gives {r:×2 Mult} once, then is gone for good', by: 'crystal-scorpion', ability: true },
  blades: { id: 'blades', short: 'Cuts cards', done: 'Cut down', tell: 'cuts a Held card with each blade', rule: 'Each blade discards one card you Hold, highest first\nScoring its element knocks a blade away', by: 'jade-sentinel', ability: true, undone: 'Disarmed' },
  gaze: { id: 'gaze', short: 'Charms card', done: 'Charmed', tell: 'charms another card', rule: 'The charmed card must be in your next Play', by: 'lapis-cobra', ability: true },
  bloom: { id: 'bloom', short: 'Takes root', done: 'Grew', tell: 'feeds on the card it grows in', rule: 'After each Play, the card it grows in gains 1 rank if Held, and it heals 6% HP', by: 'marble-orchid', ability: true },
  ferry: { id: 'ferry', short: 'Ferries cards', done: 'Ferried off', tell: 'ferries off the marked cards', rule: 'Ferries off 2 marked cards if Held\nThey return after your next Play', by: 'fen-ferryman', ability: true },
  moor: { id: 'moor', short: 'Returns cards', done: 'Brought back', tell: 'brings your cards back', rule: 'Returns the cards in his boat after your next Play', by: 'fen-ferryman' },
};

/** What has been done to a card, for whoever picks it up. */
export const AILMENTS: Record<Ailment, { name: string; rule: string }> = {
  burning: { name: 'Burning', rule: 'Turns to ash for this fight if Held through a Play' },
  caged: { name: 'Caged', rule: 'Locked in your hand until you score Fire or stagger it' },
  webbed: { name: 'Webbed', rule: 'If one webbed card leaves your hand, the rest are discarded' },
  branded: { name: 'Branded', rule: 'Fire until the fight ends' },
  frozen: { name: 'Frozen', rule: 'Locked in your hand until you score Fire or stagger it' },
  tangled: { name: 'Tangled', rule: 'Can’t be Discarded until you score Nature or stagger it' },
  snowed: { name: 'Snowed', rule: 'Frost until the fight ends' },
  cocooned: { name: 'Cocooned', rule: 'Hatches into two Frost copies after your next Play' },
  embraced: { name: 'Embraced', rule: 'A Queen until the fight ends' },
  spored: { name: 'Mushrooms', rule: 'Spread to the next card if Held, turning it to the same rank' },
  gnawed: { name: 'Gnawed', rule: 'Has no element until the fight ends' },
  wedded: { name: 'Wed', rule: 'If its partner leaves your hand, this is discarded' },
  netted: { name: 'Netted', rule: 'Hauled in if Held through a Play' },
  chewed: { name: 'Chewed', rule: 'Fetched back by the hound, and as good as ever' },
  charmed: { name: 'Charmed', rule: 'Must be in your next Play, and can’t be discarded' },
  blooming: { name: 'Blooming', rule: 'Gains 1 rank each Play it is Held, and heals the Orchid 6%' },
  stained: { name: 'Stained', rule: 'Keeps this element until the fight ends' },
};
/** The most cards one web holds, so there is always room for another beside it. */
export const WEB_MAX = 4;
/** A cage always leaves at least this many cards to play with. */
export const CAGE_LEAVES = 4;
/** How many cards the jelly holds, and the Frostwarden snows on. */
export const TANGLED = 3;
export const SNOWED = 2;
/** The most cards the toad holds. */
export const BELLY = 3;
/** How many cards the boat carries. */
export const ABOARD = 2;
/** What the Sentinel grows back after a play, or loses once it is alight. */
export const REGROW_SHARE = 0.08;
/** Steps the Stone Angel takes to reach the table. */
export const ANGEL_STEPS = 3;
/** The lowest rank with two halves to it. */
export const SAWN_FROM = 4;
/** How many cards the net lands on. */
export const NETTED = 3;
/** How many Curios the Toll-Keeper locks, and what he asks for each. */
export const PADLOCKS = 2;
export const TOLL = 2;
/** Hands the Cantor calls. Rarer ones could seldom be answered. */
export const CALLS = ['pair', 'two_pair', 'three_of_a_kind', 'straight', 'flush'] as const;
/** The most Rubble a hand holds. */
export const RUBBLE_MAX = 3;
/** What the Marble Orchid takes from the card it grows in. */
export const BLOOM_SHARE = 0.06;
/** What the Tomb Knight gets back up with. */
export const RISE_SHARE = 0.25;
/** The Duelist never lays down a card so high that only an Ace would do, nor one that anything beats. */
export const DUEL_RANKS = [6, 7, 8, 9, 10, 11, 12] as const;
/** Plays a hooked Curio has left. */
export const HOOK_PLAYS = 2;

/** Its rule against this opponent. Heat opens a gap in armor, which matters only to one that wears it. In brief, it leaves out what a broken phase changes. */
export const threatRule = (id: ThreatId, enemy: Enemy, brief = false) =>
  THREATS[id].rule + (id === 'heat' && hasTrait(enemy, 'armored') ? `, capping at ${HEATED_CAP * 100}% HP instead of ${armorCapOf(enemy) * 100}%` : '')
  + (!brief && THREATS[id].answers && stagesOf(enemy) > 1 ? (id === 'thirst' ? ', or on a phase break discards them' : ', phase break or not') : '');

/** Said with the rule of a move that no broken phase will put off: one already delayed, or one a boss turned over to make. */
const OVERDUE = 'Breaking a phase will not stop it';
/** From this act a boss comes back from each broken phase with its own move, which nothing puts off. */
export const FURY_ACT = 1;

export const THREAT_LIST = Object.values(THREATS);
/** The one thing a normal enemy does, if its family has been given abilities. */
export const abilityOf = (id: string): ThreatDef | undefined => THREAT_LIST.find((t) => t.ability && t.by === id);
export const STEAL_GOLD = 2;
/** What each Face card kept back gives the Countess. */
export const THIRST_SHARE = 0.05;
/** What each rooted card gives back after a play. */
export const ROOT_SHARE = 0.05;
export const ROOTED = { name: 'Rooted', rule: 'Leaves your hand only by scoring\nHeals 5% each Play until you stagger it' };

export const stagesOf = (enemy: Enemy) => Math.max(1, enemy.stages ?? 1);
/** Health left as each stage but the last ends, from the highest. */
export const stageMarks = (enemy: Enemy) =>
  Array.from({ length: stagesOf(enemy) - 1 }, (_, i) => Math.round((enemy.maxHp * (stagesOf(enemy) - 1 - i)) / stagesOf(enemy)));
/** Where the stage it stands in ends. */
export const stageFloor = (enemy: Enemy, hp: number) => stageMarks(enemy).find((mark) => hp > mark) ?? 0;
/** The share of a hit left over from breaking a stage that carries into the next. */
const CARRIES = 0.5;
/** What a stage always keeps of itself from that, so every one of them is still fought. */
const KEEPS = 0.1;
/** The act whose opponents stand their ground while their move still has a card to take. */
export const GRIT_ACT = 2;
/** The share of a stage that holds while one does. */
export const GRIT = 0.2;
/** Where the stage it stands in stops falling while it stands its ground. Once it is that low, nothing holds. */
export const gritMark = (enemy: Enemy, hp: number) => {
  const { floor, max } = phaseBounds(enemy, phaseIndexOf(enemy, hp));
  const mark = floor + Math.ceil(max * GRIT);
  return hp > mark ? mark : 0;
};
/** Health after a hit. One hand never breaks two stages, and none breaks the stage of an opponent that stands its ground. */
export const healthAfter = (enemy: Enemy, hp: number, dealt: number, grit = false) => {
  const floor = stageFloor(enemy, hp);
  if (grit && gritMark(enemy, hp)) return Math.max(gritMark(enemy, hp), hp - dealt);
  if (!floor || hp - dealt >= floor) return Math.max(0, hp - dealt);
  const next = stageFloor(enemy, floor);
  return Math.max(next + Math.ceil((floor - next) * KEEPS), floor - Math.round((floor - (hp - dealt)) * CARRIES));
};
/** The most it can heal back to. */
export const stageTop = (enemy: Enemy, hp: number) => stageMarks(enemy).filter((mark) => mark >= hp).at(-1) ?? enemy.maxHp;

/** Current 0-based phase index for a boss (or stage index for a normal enemy) at the given total health. */
export const phaseIndexOf = (enemy: Enemy, hp: number) => {
  const marks = stageMarks(enemy);
  if (marks.length === 0) return 0;
  return Math.min(marks.length, marks.filter((mark) => hp <= mark).length);
};

/** Health bounds [floor, top] for a specific 0-based phase. */
export const phaseBounds = (enemy: Enemy, phase: number) => {
  const marks = stageMarks(enemy);
  const idx = Math.max(0, Math.min(marks.length, phase));
  const top = idx === 0 ? enemy.maxHp : at(marks, idx - 1);
  const floor = marks[idx] ?? 0;
  return { floor, top, max: Math.max(1, top - floor) };
};

/** Beaten but for a last tenth: of all it had, or of the last health bar a boss has. */
export const isReeling = (enemy: Enemy, hp: number) => {
  const last = enemy.isBoss ? phaseBounds(enemy, stageMarks(enemy).length).max : enemy.maxHp;
  return hp > 0 && hp < last / 10;
};

/** An opponent's stages. A last play must always have a last stage to land on, whatever the deck allows. */
export const fitStages = (enemy: Enemy, plays: number): Enemy =>
  stagesOf(enemy) >= plays ? { ...enemy, stages: Math.max(1, plays - 1) } : enemy;

/** The Omens that change a boss only once a build has come together. */
const lateBoss = (enemy: Enemy) => enemy.isBoss && enemy.act >= 1;
/** Turned Coin, the third: it comes to resist the element that broke it. */
export const coinTurned = (enemy: Enemy, omen: number) => omen >= 3 && lateBoss(enemy);
/** Blood Moon, the fourth: staggering it gives nothing and holds nothing up. */
export const bloodMoon = (enemy: Enemy, omen: number) => omen >= 4 && lateBoss(enemy);

/** Said with a move that an opponent of act III stands its ground for. */
const GRIT_RULE = 'While it has a card left to take, no hand can stagger or finish it';
/** A boss of act III has its eye on two cards, and its rules say so. */
export const inAct = (words: string, enemy: Enemy) => (enemy.isBoss && enemy.act >= GRIT_ACT ? words.replace('the marked card', 'each marked card') : words);
/** The whole of what its next move means, with what a broken phase changes or can't. */
export const moveRule = (id: ThreatId, enemy: Enemy, { overdue = false, holding = false }) =>
  `${inAct(threatRule(id, enemy), enemy)}${holding ? `\n${GRIT_RULE}` : overdue || (enemy.isBoss && enemy.act >= GRIT_ACT && stagesOf(enemy) > 1 && !THREATS[id].answers) ? `\n${OVERDUE}` : ''}`;

/** What staggering an opponent does, in one line. */
export const stagesRule = (enemy: Enemy, omen = 0, next?: ElementType) => {
  const change = `changing its resistance${next ? ` to ${ELEMENTS[next].name}` : ''}`;
  if (!enemy.isBoss) return `Reaching a notch in its health staggers it, stopping what it was about to do and ${change}. You also gain a discard. Half the damage left over carries past the notch, though never enough to finish it.`;
  const blood = bloodMoon(enemy, omen);
  const turns = coinTurned(enemy, omen) ? 'making it resist the element that broke it' : change;
  return `Has ${stagesOf(enemy)} health bars. Emptying one staggers it, ${blood || enemy.act >= GRIT_ACT ? '' : 'delaying most moves once and '}${turns}. ${blood ? '' : 'You also gain a discard. '}Half the damage left over carries into the next, though no hand breaks two.`;
};
