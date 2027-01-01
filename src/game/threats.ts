import { at } from './list.ts';
import { HEATED_X } from './traits.ts';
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
  snatch: { id: 'snatch', short: 'Takes card', done: 'Card taken', tell: 'takes the marked card', rule: 'Discards the marked card if you Play without it' },
  steal: { id: 'steal', short: 'Steals $2', done: 'Stole $2', tell: 'steals $2', rule: 'Steals $2 after your next Play' },
  sap: { id: 'sap', short: 'Takes discard', done: 'Took a discard', tell: 'takes a discard', rule: 'Takes a Discard after your next Play' },
  hush: { id: 'hush', short: 'Silences Curio', done: 'Silenced', tell: 'silences your first Curio', rule: 'After your next Play, silences your leftmost Curio for 1 Play', boss: true },
  petrify: { id: 'petrify', short: 'Petrifies card', done: 'Turned to stone', tell: 'turns the marked card to stone', rule: 'Turns the marked card into a Fossil for good if you Play without it', boss: true, by: 'stone-titan' },
  root: { id: 'root', short: 'Roots card', done: 'Card rooted', tell: 'roots the marked card', rule: 'Roots the marked card if you Play without it\nEach Play, roots heal 5% of all its health until you score the card', boss: true, by: 'blight-treant' },
  heat: { id: 'heat', short: 'Heats Curio', done: 'Curio burned out', tell: 'heats the marked Curio', rule: `Use the heated Curio this Play for {r:×${HEATED_X} Mult}\nIt then burns out for 1 Play`, boss: true, answers: true, by: 'forge-golem' },
  thirst: { id: 'thirst', short: 'Drinks Face cards', done: 'Drank', tell: 'drinks from the Face cards you keep', rule: 'Heals 5% of all her health for each {k:Face} card you keep', boss: true, answers: true, by: 'blood-countess' },
  freeze: { id: 'freeze', short: 'Freezes element', done: 'Frozen out', tell: 'freezes a hand of one element', rule: 'A hand of one element discards the rest of that element', boss: true, answers: true, by: 'frostwarden' },
  maul: { id: 'maul', short: 'Mauls card', done: 'Card torn up', tell: 'tears up the marked card', rule: 'Tears up the marked card for good if you Play without it', boss: true, by: 'iron-bear', undone: 'Fed' },
  purify: { id: 'purify', short: 'Purifies card', done: 'Purified', tell: 'purifies the marked card', rule: 'Strips the marked card’s treatment for good if you Play without it', boss: true, by: 'seraph' },
  hook: { id: 'hook', short: 'Drags Curio', done: 'Pulled closer', tell: 'drags off the hooked Curio', rule: 'Drags off the hooked Curio after 2 Plays\nScore {e:nature} to break the chain', by: 'hook-hunter', ability: true, foil: 'nature', undone: 'Chain broken', onCurios: true },
  smother: { id: 'smother', short: 'Smoke drifts', done: 'The smoke moved', tell: 'drifts to the next Curio', rule: 'Silences the Curio in the smoke, then drifts to the next', by: 'smoke-wraith', ability: true, onCurios: true },
  ignite: { id: 'ignite', short: 'Sets alight', done: 'Card set alight', tell: 'sets a Held card alight', rule: 'A burning card turns to ash if you Play without it\nScore {e:frost} to put the fires out', by: 'molten-crawler', ability: true, foil: 'frost', undone: 'Fires out' },
  cage: { id: 'cage', short: 'Cages card', done: 'Card caged', tell: 'cages the marked card', rule: 'Cages the marked card if you Play without it\nScore {e:fire} to melt the cages', by: 'haunted-cage', ability: true, foil: 'fire', undone: 'Cages melted' },
  web: { id: 'web', short: 'Spins web', done: 'Web spun', tell: 'ties one more card', rule: 'Ties one more card each Play, and tied cards leave together\nScore {e:frost} to snap the web', by: 'iron-spider', ability: true, foil: 'frost', undone: 'Web snapped' },
  brand: { id: 'brand', short: 'Brands card', done: 'Card branded', tell: 'brands the marked card', rule: 'Turns the marked card {e:fire} if you Play without it', by: 'brander', ability: true },
  ice: { id: 'ice', short: 'Ice creeps', done: 'Frozen', tell: 'freezes the outer cards', rule: 'Freezes the outermost cards you keep\nScore {e:fire} to thaw them', by: 'icicle-lurker', ability: true, foil: 'fire', undone: 'Thawed' },
  camouflage: { id: 'camouflage', short: 'Camouflages', done: 'Changed color', tell: 'takes on the element you score most', rule: 'Comes to resist the element you score most', by: 'cave-stalker', ability: true },
  duel: { id: 'duel', short: 'Duels', done: 'Card cut', tell: 'cuts the marked card', rule: 'Discards the marked card if you Play without it\nScore a higher card than his to save it', by: 'frozen-duelist', ability: true, undone: 'Duel won' },
  tangle: { id: 'tangle', short: 'Tangles cards', done: 'Tangled', tell: 'tangles cards you want to throw away', rule: 'Tangles 3 cards so you can’t discard them\nScore {e:nature} to free them', by: 'frost-jelly', ability: true, foil: 'nature', undone: 'Let go' },
  cocoon: { id: 'cocoon', short: 'Spins cocoon', done: 'Cocoon spun', tell: 'wraps the marked card', rule: 'Wraps the marked card in silk if you Play without it\nA Play later it hatches into two {e:frost} copies', by: 'frost-moth', ability: true },
  gale: { id: 'gale', short: 'Blows away', done: 'Blown away', tell: 'blows away the cards you keep', rule: 'Discards every card you keep', by: 'blizzard', ability: true },
  spores: { id: 'spores', short: 'Spores spread', done: 'Spores spread', tell: 'spreads to the next card', rule: 'Mushrooms turn the next card to their rank\nScore {e:fire} to burn them off', by: 'spore-cap', ability: true, foil: 'fire', undone: 'Burned off' },
  spear: { id: 'spear', short: 'Watches card', done: 'Speared', tell: 'spears the marked card if you Discard', rule: 'Takes the marked card if you Discard without it', by: 'blight-heron', ability: true },
  regrow: { id: 'regrow', short: 'Regrows', done: 'Regrew', tell: 'regrows', rule: 'Heals 8% each Play\nScore {e:fire} and it burns for 8% instead', by: 'wicker-sentinel', ability: true, foil: 'fire', undone: 'Set alight' },
  smolder: { id: 'smolder', short: 'Burns', done: 'Burned', tell: 'burns', rule: 'Loses 8% each Play', by: 'wicker-sentinel' },
  gulp: { id: 'gulp', short: 'Swallows card', done: 'Swallowed', tell: 'swallows the marked card', rule: 'Swallows the marked card if you Play without it\nScore {e:frost} to get every card back', by: 'mire-toad', ability: true, foil: 'frost', undone: 'Spat out' },
  gnaw: { id: 'gnaw', short: 'Gnaws card', done: 'Color eaten', tell: 'eats the color off the marked card', rule: 'Eats the marked card’s element if you Play without it', by: 'blight-beetle', ability: true },
  bite: { id: 'bite', short: 'Bites card', done: 'Bitten off', tell: 'bites off the marked card', rule: 'Bites off the marked card for this fight if you Play without it\nScore {weakness} to drive it off', by: 'blood-serpent', ability: true, undone: 'Driven off' },
  creep: { id: 'creep', short: 'Takes Face cards', done: 'Took Face cards', tell: 'steps closer when you Discard', rule: 'Each Discard brings it a step closer\nThe third takes every {k:Face} card you keep', by: 'stone-angel', ability: true },
  wed: { id: 'wed', short: 'Weds cards', done: 'Followed', tell: 'weds two of your cards', rule: 'Your highest and lowest cards leave your hand together', by: 'ghost-bride', ability: true },
  snuff: { id: 'snuff', short: 'Settles on Curio', done: 'Drawn to the flame', tell: 'stays on your Curio', rule: 'Silences the Curio it sits on\nScore {e:fire} to draw it to the next', by: 'death-moth', ability: true, onCurios: true },
  rise: { id: 'rise', short: 'Will rise again', done: 'Rose again', tell: 'gets back up when it falls', rule: 'Gets back up once with 25% health\nScore {e:arcane} as it falls to stop that', by: 'tomb-knight', ability: true },
  hunt: { id: 'hunt', short: 'Hunts card', done: 'Carried off', tell: 'carries off your highest card', rule: 'Carries off your highest card for this fight if you Play without it', by: 'belfry-owl', ability: true },
  saw: { id: 'saw', short: 'Saws card', done: 'Sawn in half', tell: 'saws the marked card in two', rule: 'Saws the marked card in half if you Play without it', by: 'log-reaver', ability: true },
  aim: { id: 'aim', short: 'Takes aim', done: 'Shot through', tell: 'shoots every card in its sights', rule: 'Discards cards you keep of the rank in its sights', by: 'ridge-scout', ability: true },
  fetch: { id: 'fetch', short: 'Fetches', done: 'Fetched', tell: 'fetches a card when you Discard', rule: 'Each Discard, it fetches one card back', by: 'briar-hound', ability: true },
  stoke: { id: 'stoke', short: 'Lights cards', done: 'Set alight', tell: 'sets a card alight when you Discard', rule: 'Each Discard sets a card alight\nDiscard {e:frost} to put the fires out until you Play', by: 'hearth-stalker', ability: true, undone: 'Fire out' },
  net: { id: 'net', short: 'Casts net', done: 'Hauled in', tell: 'hauls in the netted cards', rule: 'Discards the netted cards you keep\nEach Play, nets 3 more', by: 'gorge-angler', ability: true },
  lock: { id: 'lock', short: 'Padlocks Curios', done: 'Locked', tell: 'keeps your Curios locked', rule: 'Padlocked Curios do nothing\nEach opens for {g:$2}', by: 'toll-keeper', ability: true, onCurios: true },
  call: { id: 'call', short: 'Calls a hand', done: 'Took a Discard', tell: 'takes a Discard unless you play the hand she calls', rule: 'Play the hand she calls to gain a Discard\nPlay any other and she takes one', by: 'veiled-cantor', ability: true, undone: 'Answered' },
  tithe: { id: 'tithe', short: 'Takes Gilded', done: 'Tithe taken', tell: 'takes every Gilded card you keep', rule: 'Gilds a card each Play\nTakes Gilded cards you keep for this fight', by: 'gilded-templar', ability: true },
  accuse: { id: 'accuse', short: 'Accuses', done: 'Set alight', tell: 'sets the accused cards alight', rule: 'Sets cards you keep of the accused element alight\nScore {e:frost} to put the fires out', by: 'flame-inquisitor', ability: true, foil: 'frost', undone: 'Fires out' },
  stain: { id: 'stain', short: 'Moves colors', done: 'The light moved', tell: 'moves the colors of the cards you keep', rule: 'Moves the elements of the cards you keep one card right', by: 'hymnal-wraith', ability: true },
  lend: { id: 'lend', short: 'Swaps Curio', done: 'Curio swapped', tell: 'keeps your Curio in her box', rule: 'Swaps one of your Curios for one of hers\nStagger her to get it back', by: 'reliquary-archivist', ability: true, onCurios: true },
  crumble: { id: 'crumble', short: 'Drops Rubble', done: 'Rubble fell', tell: 'drops Rubble into your hand', rule: 'Each Play, drops Rubble into your hand\nRubble can only be discarded', by: 'cloister-statue', ability: true },
  burrow: { id: 'burrow', short: 'Burrows', done: 'Dived', tell: 'dives out of reach', rule: 'Dives after each Play until you Discard\nWith no Discards left it stays up', by: 'canyon-wyrm', ability: true },
  offer: { id: 'offer', short: 'Wants offering', done: 'Turned to stone', tell: 'turns the marked card to Rubble if Held, unless it is given what it wants', rule: 'Turns the marked card to Rubble if you Play without it\nScore or Discard the element it wants to stop it', by: 'stone-idol', ability: true, undone: 'Pleased' },
  sting: { id: 'sting', short: 'Stings card', done: 'Card stung', tell: 'stings the marked card', rule: 'Turns the marked card to cracked Crystal if you Play without it\nIt gives {r:×2 Mult} once, then is gone for good', by: 'crystal-scorpion', ability: true },
  blades: { id: 'blades', short: 'Cuts cards', done: 'Cut down', tell: 'cuts a Held card with each blade', rule: 'Each blade discards the highest card you keep\nScore its element to knock a blade away', by: 'jade-sentinel', ability: true, undone: 'Disarmed' },
  gaze: { id: 'gaze', short: 'Charms card', done: 'Charmed', tell: 'charms another card', rule: 'Your next Play must use the charmed card', by: 'lapis-cobra', ability: true },
  bloom: { id: 'bloom', short: 'Takes root', done: 'Grew', tell: 'feeds on the card it grows in', rule: 'The blooming card gains 1 rank if you Play without it, but the Orchid heals 6%', by: 'marble-orchid', ability: true },
  ferry: { id: 'ferry', short: 'Ferries cards', done: 'Ferried off', tell: 'ferries off the marked cards', rule: 'Ferries off the marked cards if you Play without them\nThey return after your next Play', by: 'fen-ferryman', ability: true },
  moor: { id: 'moor', short: 'Returns cards', done: 'Brought back', tell: 'brings your cards back', rule: 'Returns the cards in his boat after your next Play', by: 'fen-ferryman' },
};

/** What has been done to a card, for whoever picks it up. */
export const AILMENTS: Record<Ailment, { name: string; rule: string }> = {
  burning: { name: 'Burning', rule: 'Keep it through a Play and it is ash for this fight' },
  caged: { name: 'Caged', rule: 'Locked until you score {e:fire} or stagger it' },
  webbed: { name: 'Webbed', rule: 'Leaves your hand with the other tied cards' },
  branded: { name: 'Branded', rule: 'Fire for this fight' },
  frozen: { name: 'Frozen', rule: 'Locked until you score {e:fire} or stagger it' },
  tangled: { name: 'Tangled', rule: 'Can’t be discarded until you score {e:nature} or stagger it' },
  snowed: { name: 'Snowed', rule: 'Frost for this fight' },
  cocooned: { name: 'Cocooned', rule: 'Hatches into two {e:frost} copies after your next Play' },
  embraced: { name: 'Embraced', rule: 'A Queen for this fight' },
  spored: { name: 'Mushrooms', rule: 'Turns the next card to its rank if you Play without it' },
  gnawed: { name: 'Gnawed', rule: 'No element for this fight' },
  wedded: { name: 'Wed', rule: 'Leaves your hand with its partner' },
  netted: { name: 'Netted', rule: 'Discarded if you Play without it' },
  chewed: { name: 'Chewed', rule: 'Fetched back by the hound, and as good as ever' },
  charmed: { name: 'Charmed', rule: 'Must be in your next Play' },
  blooming: { name: 'Blooming', rule: 'Gains 1 rank each Play you keep it, and heals the Orchid 6%' },
  stained: { name: 'Stained', rule: 'This element for this fight' },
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

/** Said with the rule of a move that no broken phase will put off: one already delayed, one a boss turned over to make, or one the hand itself sets off. */
const OVERDUE = 'Staggering it won’t stop this';

/** Its rule against this opponent. */
export const threatRule = (id: ThreatId, enemy: Enemy) =>
  THREATS[id].rule.replace('{weakness}', `{e:${enemy.weakness}}`);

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
export const ROOTED = { name: 'Rooted', rule: 'Leaves your hand only by scoring, and heals it 5% each Play' };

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

/** A boss of act III has its eye on two cards, and its rules say so. */
export const inAct = (words: string, enemy: Enemy) => (enemy.isBoss && enemy.act >= GRIT_ACT ? words.replace('the marked card', 'a marked card') : words);
/** The whole of what its next move means, with what a broken phase changes or can't. */
const GRIT_RULE = 'It won’t stagger or fall with a card left to take';
/** Whether a stagger has no move to stop: there is none, or it comes anyway. */
const comesAnyway = (id: ThreatId | null | undefined, enemy: Enemy, overdue = false) =>
  !id || overdue || Boolean(THREATS[id].answers) || (enemy.isBoss && enemy.act >= GRIT_ACT);

export const moveRule = (id: ThreatId, enemy: Enemy, { overdue = false, holding = false }) => {
  const sure = stagesOf(enemy) > 1 && comesAnyway(id, enemy, overdue);
  return `${inAct(threatRule(id, enemy), enemy)}${holding ? `\n${GRIT_RULE}` : !sure ? '' : id === 'thirst' ? '\nStagger her and she discards them instead' : `\n${OVERDUE}`}`;
};

/** Whether breaking the stage it stands in still earns a Discard. A coin waits there to say so. */
export const staggerPays = (enemy: Enemy, hp: number, omen = 0) => stageFloor(enemy, hp) > 0 && !bloodMoon(enemy, omen);

/**
 * What staggering it does, while it can still be staggered. The coin on its health bar shows the Discard. That half the rest
 * carries on has to be said: the bar shows it, but three AI players who weren't told thought their damage was wrong.
 */
export const stagesRule = (enemy: Enemy, hp: number, { omen = 0, threat, overdue }: { omen?: number; threat?: ThreatId | null; overdue?: boolean } = {}) => {
  if (!stageFloor(enemy, hp)) return null;
  const sure = comesAnyway(threat, enemy, overdue);
  if (!enemy.isBoss) return `Break the notch to ${sure ? 'gain a Discard' : 'stop this move'}\nHalf the damage past it carries on, but can’t finish it`;
  const past = '\nHalf the damage past it carries on, never emptying two';
  // Blood Moon comes after Turned Coin, so the element is all that is left to tell.
  if (bloodMoon(enemy, omen)) return `Empty a health bar and it resists what broke it${past}`;
  return `Empty a health bar to ${sure ? 'gain a Discard' : 'delay this move'}${coinTurned(enemy, omen) ? '\nIt then resists the element that broke it' : ''}${past}`;
};
