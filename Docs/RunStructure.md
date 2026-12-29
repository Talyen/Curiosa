# Runs, decks and progression

**Every run should feel different from the first deal. Unlocks add choices, never raw power.**

This is how Curiosa’s runs and progression between runs work. Numbers here are starting points for tuning, not settled values. The rules live in `src/game/`: `enemies.ts` (acts), `traits.ts`, `decks.ts`, `rules.ts` (fight limits and Omens) and `progress.ts` (unlocks). `npm test` checks them. Read [the interaction design guide](InteractionDesign.md) before building any screen described here.

## A run

Before a run, the player chooses a **deck** and a **difficulty level**. While only the Vellum Deck is unlocked and no Omen is, there is nothing to choose, so New Run deals at once. The run then has three acts. Each act is a normal fight, an elite fight and a boss fight, with a shop after every fight except the last.

- **Nine fights, no repeats.** Draw three normals, three elites and three bosses from [the roster](../src/game/enemies.ts) without replacement. The shared pools have 12, 20 and 7. An act led by the Forge Golem takes its normal and its elite from [his family](Enemies.md#boss-families) instead, and so does its choice of opponent.
- **Scaling by act.** Health and gold rewards rise with each act. The first boss of the run should be beatable with a starting deck and a few Curios. The last should need a build. Tune against a target of about 25–35 minutes per run.

  | Tier | Act I health | Act I gold | Discards |
  | --- | ---: | ---: | ---: |
  | Normal | 140 | $5 | 3 |
  | Elite | 350 | $7 | 3 |
  | Boss | 600 | $10 | 2 |

  Health is multiplied by 1, 3 and 7 in acts I–III (with elites gaining a further 22–25% and normals 70–80% in acts II–III, and the elite and normal of a traitless first run adding +15% in act III) and rounded to 10. Gold rises by $1 per act. Every fight has 4 plays, and each play left unused pays $1. Winning a fight also pays **$1 interest per $5 held** (up to $4). A run starts with $4, except on the Reliquary Deck.
- **Phases and stages.** Bosses fight across phases, each filling the full visual health bar. Emptying a phase bar flips the boss card over into an awakened phase with a new resistance, puts off what it was about to do, and grants +1 Discard (unless Clockwork Key locks discards to 0). It costs the play that broke it: for a day it gave that play back, so a hand that broke each phase fought a boss for nothing, and the plain bot won about 11 points more. Elites split their health into stages marked by notches on the bar, stopping a hit at the notch, changing resistance, cancelling the threat, and granting +1 Discard. Elites have two stages from act II, and bosses two phases in act I and three after. In a first run, only bosses have phases, and only two. Armored enemies have none, since their trait already caps a hit. A fight always leaves at least one play for its last phase or stage.
- **Threats.** An opponent says what it will do after the next play: take a marked card, steal $2, take a discard, or brace so the hand after deals a quarter less. Bosses can also heal 10% or silence the first Curio for a hand. The player can play the marked card, accept it, or break the stage, which stops an elite for good but **puts a boss off only once**. A boss’s delayed move keeps its mark, its seal fills with red, and it lands after the next play even if that breaks another phase. Without this, a build that broke a phase with every hand never felt a boss at all. A heal can’t be put off, since a fresh phase is already full, so the boss changes to another move. Nothing is owed before the last play, so a boss with two phases can still be beaten in two hands without acting. It never threatens before the last play. Elites wait until traits are unlocked. So do normals, which threaten from act II, once, before the first play: a fight that ends in one hand never pays for it. `threats.ts` holds the rules, and threats are drawn from the seed apart from the deals.
- **Bosses of acts 1 and 2 pay out** like other fights. Their shop has 3 reagents in the Apothecary and a sealed crate, free to open.
- **An elite leaves a trophy.** Once the Apothecary has opened, beating an elite offers three changes to the deck, free, before the shop. Each is a reagent working on more cards than it does from a jar, and the player makes one of them to up to seven cards laid out from the deck. It isn’t a reagent used, so it earns nothing that counts those. Nobody else is met on the way to that shop.
- **The Stone Titan has a move of its own.** It marks a card and turns it to Fossil for the rest of the run if it is still held after the next play. It opens with this and returns to it every other turn. Every other boss has its own too, and keeps the same rhythm. Each worries one kind of build, spares another, and has an answer in the hand itself. A new move is one entry in `threats.ts` with the boss’s ID in `by`, and its effect in `carryOut`.
- **The Blight Treant roots cards.** It marks the lowest card, which can still be spent or discarded. If it is held after the next play, it is rooted: it leaves the hand only by scoring, and heals the Treant 5% after each later play. A discard leaves it behind, and as an extra card it is pulled back. Breaking a phase frees every rooted card, and a reagent can still change or burn one. It asks for a hand built around a card nobody wanted.
- **The Forge Golem heats a Curio.** If the marked Curio triggers on the next play it gives ×1.5 Mult, and the hit can take 60% of an Armored Golem and not 40%. Then it is silenced for a play, unless the hit broke a phase and put the move off. Leave it alone and nothing happens. It asks when to spend the best part of a build. Nothing silences a Curio two plays running.
- **The Blood Countess drinks nobles.** She heals 5% for each Face card kept back through the next play, and never past a broken phase. She worries a hand that holds Kings for later, and gives a Court nothing to fear.
- **The Frostwarden freezes an element.** If the next play is all one element, he discards the held cards of that element. He worries Flushes and spares mixed hands. A card of another element in the play is an answer.
- **The Iron Bear mauls a card.** He marks one of the largest set of a rank in hand and removes it from the deck if it is still held. He worries Kindred and helps a deck that wants to be thin.
- **The Seraph purifies a card.** She strips the marked card’s treatment if it is still held. She worries held Talismans and spares Crystals, which want to be played. With no treated card in hand she uses a common threat.
- **People to meet.** After those bosses, and after two in five of the other fights once the Apothecary has opened, someone offers a bargain on the way to the shop. Each asks for something real in return and any can be passed by. What a choice does is stated in full, except where chance is the point. Bosses bring the bargains that bend the whole run (the Salt Merchant, the Pale Tailor, the Furnace and the Alchemist). No one is met twice while there are others. They live in `events.ts` and use their own portraits in `src/assets/events/`.
- **The third boss wins the run**, which can then continue into [Endless](#endless-seeds-and-the-daily-deal).
- **Boss forecast.** This Run (from the top-left run pill) shows the current act’s boss with portrait, affinities and traits whenever the player wants to plan ahead.
- **Choice of opponent.** Once the Apothecary has opened, leaving the shop before a normal or elite fight opens the opponent choice screen with two opponents weak to different elements. Beating the first makes the next shop’s first reroll free. The second has **Raised Stakes**: a normal has 40% more health and pays $3 more and a Specimen, an elite has 35% more health and pays $4 more and a pinned Specimen, and both gain a trait once traits are unlocked. The first is always chosen until the player says otherwise. Bosses are never a choice, so leaving the shop before a boss goes straight to the fight. The pair belongs to the seed and is drawn apart from everything else, so a seed’s deals and shops don’t depend on it. Gilded Cage gives no free reroll, and All In raises both. The lineup keeps whichever is fought.
- **Missing a fight.** The pair before a normal fight can also be passed by, and the shop after it with them, for a stated reward: two levels in the hand played most, a finish on one of the player’s Curios, a full satchel or a free crate. The goods on the shelf stay, and the elite comes next. The bot wins less by always doing it, so it suits a run that already has what it needs.
- **Secret hands.** A Full House or Five of a Kind in one element is a Flush House or Flush Five. Each uses the ordinary hand’s level, so nothing studied is wasted and the rarer hand is never the worse one. They have no Tomes of their own, and are named only once played.
- **Finishes.** About one Curio in twelve on the shelf has a finish: Lustrous (+20 Power on every play), Radiant (+4 Mult on every play) or, rarest, Weightless, which takes no slot. It adds $2 or $3 to the price.
- **Sealed crates.** Once Charters are for sale, a boss leaves a crate in its shop, and missing a fight can bring one. It holds three Curios, reagents or Tomes, and the player takes one. Its Curios lean to what is rarer and more often finished. Crates aren’t sold.
- **What an ordinary shop holds.** Three Curios, two reagents, two Tomes and the act’s Charter: eight goods. Once the player owns a Curio that belongs to a build, the shelf always has at least one that goes with it. `BUILDS` in `data.ts` lists them.
- **Act Charters.** Once the Apothecary or Tomes are open, each act offers one permanent Charter in the shop (such as +1 hand size, +1 satchel slot, +1 Curio offer, higher interest cap, or a free first reroll) that persists across rerolls until bought or the next act begins. Curio offers are weighted by rarity and shift slightly toward uncommon and rare Curios in later acts.
- **Curator Challenges.** After a first win, or on reaching act III, New Run offers five curated challenge runs (Glass Menagerie, Gilded Cage, Shifting Table, Minimalist and All In) with distinct starting rules and clears tracked in the profile. Five more (Alchemist’s Gambit, Steady Hand, Royal Court, Hall of Mirrors and High Roller) join them once Omens are open.

### Enemy traits

Health alone makes nine fights feel the same. Every elite and boss gets one **trait** that bends a rule for that fight. Normal enemies keep only their weakness and resistance until act III, where they get one from the elites’ list.

| Trait | Rule | Tiers |
| --- | --- | --- |
| Warded | Cards of its resistance add no Power or treatment effects. | Elite, boss |
| Absorbing | Heals 10% of its health when a card of its resistance scores. | Elite, boss |
| Crowding | Hand size −1. | Elite, boss |
| Relentless | One fewer discard. | Elite, boss |
| Elusive | Half your unchanged cards of its weakness stay out of the deck this fight. | Elite, boss |
| Thick Hide | Cards in a High Card or Pair add no Power or treatment effects. | Elite, boss |
| Armored | No single hit removes more than 40% of its health. | Boss |
| Fleeting | One fewer play. | Boss |
| Crownless | Face cards (J, Q, K) add no Power or treatment effects. | Boss |
| Dampening | Every hand starts with −1 Mult (min 1). | Boss |
| Shifting | Swaps its weakness and resistance after every play. | Elite, boss |
| Fickle | Repeating a hand type played earlier this fight deals half damage. | Boss |
| Exacting | Plays with fewer than 5 cards deal half damage. | Elite, boss |
| Volatile | Weakness adds +0.5× and resistance subtracts 0.5×. | Elite, boss |
| Crescendo | Your first Play deals half damage; later Plays deal ×1.25 damage. | Elite, boss |

Each of the seven bosses carries a signature trait as its first trait when traits are active.

Every trait shows on the table: an ember mark on the enemy card per trait, the trait names under the opponent’s name between plays, the card power badges during scoring, the health bar and a heal number for Absorbing.

Armored and Fleeting never appear together. Two plays capped at 40% each would leave the Iron Deck no way to win.

A trait lives on the enemy. It is visible on inspection and stated in plain words, like a cost or an unusual rule. When a trait changes a play, the enemy should react on the table, not in a log.

### Endless, seeds and the Daily Deal

- **Endless.** After a win, the player can carry the same build into act IV and beyond. Each act multiplies health by a further 2.2, and in runs with traits, normal enemies have one and elites and bosses two. From act V, bosses have three. The win is already recorded, so losing here costs nothing.
- **Seeds.** Every run has a seed. Pause Restart and holding R both reuse the original seed, deck, Omen, challenge and trait setting. Personal runs use current unlocks, so eligibility and later draws can change. The seed also sets Lodestone’s element, and a replay keeps whether the first run had enemy traits. Players can enter a seed before a run or copy one from This Run; Daily Deals can be replayed directly from the end screen and cabinet history.
- **Daily Deal.** The local date picks a seed, a deck and Omen 0, I or II, the same for everyone. New deals use the complete version 1 catalogue for starting Curios, shops, rerolls, crates, meetings and skips regardless of profile. Awards are personal. Existing saves without `dailyPool` keep personal eligibility until restarted. The deal always uses enemy traits, and it can hand a player a deck they haven’t unlocked. It joins the menu once a run has been finished, won or lost. Choosing it opens the day’s deal on the same felt as New Run: the deck large with its rule, Lodestone’s element, the player’s record for the day, and every Omen in force. A player who hasn’t unlocked traits is told the deal has them. The deal is fixed as the screen opens, so midnight can’t change it. Replays from the end of a run and the cabinet still start at once. The profile keeps each day’s tries, furthest act and best hit, so the menu and the end of a run can measure a try against the ones before it, and it counts days cleared in a row. There is no shared leaderboard, since the game has no server.
- **A Daily Deal has its own place.** It’s kept apart from the player’s own run, so either can be left and picked up again. `Daily Deal` returns to today’s while it’s under way. One left past midnight stays on the menu as `Unfinished Deal` and still counts for its own date, until it’s finished or another deal is started. `Continue` always means the player’s own run.

## Decks

A deck is the starting card set plus **one rule** that shapes the whole run. Each deck takes its name from the material of its painted back. A compass star ties the seven designs together.

| Deck | Back | Rule | Unlocked by |
| --- | --- | --- | --- |
| Vellum Deck | Plain cream vellum with a thin ink border | The standard 52 cards. | Available from the start |
| Lodestone Deck | Twin ravens circling a star veined with one element’s color | 18 of its 52 cards are one element, drawn at random for each run. Flushes come easily, but an enemy that resists it is dangerous. | Win a run |
| Reliquary Deck | Carved wood with a small glass window | Starts with a random common Curio and no gold. Holds 4 Curios instead of 5, and the shop offers one fewer. | Own 5 Curios at once |
| Marginalia Deck | Pages of handwritten notes and diagrams | Tomes cost $2 less, and every shop offers a third. Curios cost $1 more. | Study 10 Tomes in one run |
| Nacre Deck | Iridescent mother-of-pearl | Every card’s element is redrawn at the start of each fight, unless Salts have fixed it. | Defeat a boss with every play striking its weakness |
| Iron Deck | Riveted black iron | 3 plays per fight instead of 4. Every hand starts with half again as much Mult, rounded up. | Defeat a boss with 2 plays to spare |
| Porcelain Deck | Glazed white porcelain with cobalt apothecary scrollwork | Holds 3 reagents instead of 2, reagents cost $1 less, and every shop offers a specimen. Curios and Tomes cost $1 more. | Have 8 treated or pinned cards in your deck |

The rule must be legible on the deck selection screen in one or two sentences. Gold marks value only, so a deck back must not use gold to suggest rarity. New Run shows the chosen deck large, with its rule and its record beside it, and lists every Omen rule in force. The rack beneath holds the decks and then the challenges, each challenge under the Curio that says most about it. Choosing one never moves anything else. The rack shows Lodestone’s veins in the color of the current run’s element. The rack holds unlocked decks only. Locked ones keep their silhouettes in the cabinet.

The Iron Deck’s bonus goes into the starting Mult rather than the final damage, so the player sees it in the equation before the hand scores.

## Difficulty levels

Difficulty levels are called **Omens**. They stack: each adds one rule to all those below it. Winning at a level unlocks the next one. Progress is tracked once for the whole game, not per deck.

1. **Guttering Candle.** From act II, bosses allow one fewer discard.
2. **Doubled Shadow.** From act II, elites and bosses gain a second trait.
3. **Tarnished Coin.** Curios cost $1 more.
4. **Blood Moon.** From act II, elites and bosses have 25% more health.
5. **Bitter Tide.** From act II, a resisted card subtracts 0.5 from the elemental multiplier instead of 0.25, with a floor of ×0.25.
6. **Iron Binding.** From act II, some Curios in the shop are Bound and cannot be sold.

Every Omen except Tarnished Coin spares act I, because a run has no build to answer with yet. Each level should lower the win rate by a similar step, and the added losses should come in acts II and III.

## The cabinet

Progression between runs is a **cabinet of curiosities**: shelves holding every Curio, deck and difficulty level the player has found. Locked decks, Curios and reagents appear as silhouettes in their places on the shelf, and picking one out says how to find it. Shelves for the Apothecary, enemies, Omens and past runs appear with their first item, and only enemies already beaten and the next Omen are shown.

### Curio unlocks

- **The pool starts smaller.** A new player finds 24 of the 59 current Curios in shops: enough to start five of the seven builds. Obsidian Urn and Velvet Cord, which start the other two, arrive with the Apothecary, since those builds need treated cards to grow. The rest, and later additions, are unlocked.
- **Each condition teaches its Curio.** By the time the player meets it in a shop, they already know the play it rewards.

  | Curio | Condition |
  | --- | --- |
  | Lone Wolf | Finish a fight with a single card. |
  | Hourglass | Finish a fight on your final play. |
  | Prismatic Lens | Score a hand with all four elements. |
  | Mimic’s Tooth | Play a hand with three cards of one rank. |
  | Curator’s Seal | Have 6 treated or pinned cards in your deck. |
  | Pincushion | Have 3 pinned cards in your deck. |
  | Assayer’s Scale | Score 2 Gilded cards in one hand. |
  | Glazier’s Kiln | Shatter a Crystal card. |
  | Amber Matrix | Score a Fossil card. |
  | Chimera Crest | Score a Chimera card. |
  | Velvet Cord | Defeat an elite. |
  | Lingering Censer | Discard 4 cards of one element at once. |
  | Scholar’s Quill | Study 3 Tomes in one run. |
  | Obsidian Urn | Defeat an elite. |
  | Mirror Frame | Trigger 4 Curios in a single play. |
  | Four-Pointed Star | Play both a Flush and a Straight in one run. |
  | Offering Tray | Play 5 cards that make Two Pair. |
  | Twin Prism | Play 2 Flushes in one fight. |
  | Minting Die | Hold $20 or more at once. |
  | Gilded Egg | Sell a Curio in the shop. |
  | Brass Metronome | Score a card with an Echo Pin. |
  | Courtly Bell | Score 3 Face cards in a single hand. |
  | Silver Thimble | Trigger 2 Talismans held in hand at once. |
  | Prism Shard | Crack or shatter 3 Crystal cards in one run. |
  | Alchemist's Mortar | Use 4 Reagents in one run. |
  | Gambler's Mark | Win a Raised Stakes fight. |
  | Resonant Fork | Strike an enemy weakness with 4 cards in one play. |
  | Null Prism | Win a fight against an enemy with the Warded trait. |
  | Brass Vane | Win a fight against an enemy with the Shifting trait. |
  | Wax Seal | Split a card with Quicksilver. |
  | Field Press | Fill every slot in your satchel. |
  | Siphon Vial | Score 3 treated cards in a single hand. |
  | Clockwork Key | Defeat a boss without discarding. |
  | Lead Plummet | Win a fight against an enemy with the Crowding trait. |
  | Beggar’s Bowl | Win a fight with $4 or less. |

- **Rare reagents work the same way**, once the Apothecary is open. The other eleven are sold from the start.

  | Reagent | Condition |
  | --- | --- |
  | Petrifying Draught | Play 5 cards that make only a High Card. |
  | Chimera Blood | Finish a fight with a Flush. |
  | Warding Thread | Finish a fight with 3 Face cards still in your hand. |
  | Alembic | Play a Full House. |
  | Echo Pin | Play the same hand 3 times in a row. |
  | Toll Pin | Discard 12 cards in one fight. |
  | Anchor Pin | Defeat an elite without discarding. |
  | Scribe’s Pin | Raise any hand to level 3 in one run. |

- **Losses still make progress.** Some conditions are milestones reachable in a lost run, such as a first elite or first boss defeated.
- **An unlock is announced once**, at the end of the run in which it was earned, with the item placed on its shelf and the deed that earned it. Don’t interrupt a fight for it. New items lead their shelf and keep a gold mark until the player closes the cabinet.
- **A Curio remembers its best win.** Carrying one to the end of a won run puts a gold seal on it in the cabinet, with the highest Omen it has won against. It is a record to fill in and changes nothing in play. Wins from before December 25, 2026 aren’t counted, since they weren’t kept.

### Mechanic unlocks

Unlocks also introduce secondary systems one at a time, so the first runs teach the core decision without clutter.

- First runs: plays, discards, weaknesses and Curios.
- After the first elite is defeated: the Apothecary opens in the shop.
- After the first finished run: the Daily Deal.
- After the first boss is defeated: Tomes appear in the shop.
- After the first win: the Lodestone Deck, and with it the choice of a deck before each run.
- After the next finished run, won or lost: enemy traits.
- After the first win against enemy traits: Omens.

The first win used to bring all three at once. Each now gets a run of its own, and no run’s end opens two systems.
- Later systems arrive the same way.

A shelf that opens mid-run says what it sells in that first shop, once. The run summary says it again beside the unlock.

Never gate the core choice of which hand to play, or anything the player needs to understand a fight.

### The no-power rule

Nothing earned between runs changes a number in the player’s favor. An unlock only adds an option to a pool or a choice before the run. A new Curio must be a sidegrade: it can be stronger in its niche, but not strictly better than one already in the pool. Review every new Curio and deck against this rule.

## Saved state

- **Profile**, kept in local storage with a version number: unlocked Curios, reagents, decks and difficulty levels, simple stats such as wins per deck, and recent run history.
- **Run in progress**, saved at each settled moment so a refresh resumes the run. A play or a reagent saves its outcome the moment it is committed, so refreshing during its animation can’t take it back. A run saved after a winning play resumes at that fight’s shop. The player’s own run and a Daily Deal are kept under separate keys, as are Sandbox’s. A Daily Deal found in the old shared key moves to its own when the game loads.
- Preferences stay in their own key, as now.

A finished run ends on its summary, which leads to a new run or the menu. To give one up, restart it from the pause menu, or save and quit and then start another.

## Testing the late game

In development, open `http://localhost:5173/?unlock-all` to play with every deck, Curio, mechanic and Omen unlocked. That visit never saves the profile or run, so your real progress and saved run are untouched.

## Balance

`npm run balance` plays a few hundred runs per row with a simple bot and reports the win rate, how close losing fights came, and where runs end, for a new player’s first run and for every deck at Omen 0 and V. It ends with how often enemies with each trait won. Pass `--runs=`, `--decks=` and `--omens=` to narrow it, or `--reagents=off` to see what the Apothecary adds. `--tension` reports how close each of the nine fights came, and `--ordered` has the bot lay Curios that add before ones that multiply, as a player learns to. `--careful` goes further: the bot buys, sells and orders Curios by what they add to sample hands from its own deck.

The bot plays the same moves as the app, from `src/game/run.ts`, and earns unlocks as it goes. It plays the highest-damage hand, discards when a weak hand won’t win in time, buys the rarest Curio it can afford, studies Tomes for its favorite hands and spends what is left on reagents and specimens. It passes over Curios that build on cards it doesn’t have. A careful player does better, so read the rows against each other rather than as absolute difficulty. The no-power rule applies here too: an unlocked deck should not win clearly more often than the Vellum Deck.

Tuning on December 22, 2026 reordered the Omens and moved most of their weight out of act I. The Vellum Deck (500 runs per row) now wins 39% with no Omen, then 35%, 28%, 22%, 13% and 10% at Omens I to V. Before, Omens I and II changed nothing measurable, Omen IV fell to 14%, and about two thirds of Omen V runs ended in act I. That share is now about two fifths, close to its level with no Omen at some 30%. Across all seven decks (300 runs per row), no Omen gives 36–48%, Omen III 18–25% and Omen V 7–12%. A new profile’s first run wins about 44%.

Bosses end the most runs, then the act I elite. In acts II and III, normals and elites rarely end one. Later that day, normals in those acts gained health, act III normals gained a trait, and rerolls began to restock Tomes, so fewer end in a single hit. The Vellum Deck still wins 40–46% with no Omen, the other decks 38–46% (300 runs per row), and Omen V gives 7–14%. [The playtest notes](PlaytestNotes.md) say why.

Curio choices matter more than anything else in a run. The careful bot wins about 78% with no Omen, 72% at Omen II and 51% at Omen V, against 40% and 6–10% at none and V for the plain one. It almost never loses after act I. Raising act III health is the wrong answer: at 9 and 10 times instead of 7.5, even with an easier act I boss, the plain bot fell from 37% to 32% and 27% while the careful one stayed at 75–79%. Look at how multipliers stack instead, and leave difficulty for skilled players to the Omens.

On December 24, 2026 three Curios joined that change which hand is right: Harlequin Mask, Gambler’s Sleeve and Lingering Censer. The Vellum Deck’s win rate with no Omen didn’t move (1,000 runs each: 41% before, 42% after), and the careful bot stayed at 75%. Given one Curio at the start, the plain bot wins 49% with the Sleeve and 40% with the Mask, against 79% with Twin Fang and 35% with Mimic’s Tooth. It never plans a discard, so it passes over the Censer and can’t judge it. Use an AI player for that one.

On December 25, 2026 the easiest multipliers became ones that grow. Brimming Chalice, Wayfarer Compass and Lightened Pack start at ×1.5 instead of ×2.5 and build with the Flushes, Straights and discards of the run, and each says where it stands. Tally Stick fell from +2 to +1 Mult per play, and Lead Plummet from +65 to +45 Power, because they led to the most one-hit wins while asking little of the hand. The careful bot’s share of act II and III fights won in one hit fell from 56% to 51%, so skilled builds still outgrow those acts; Tally Stick’s own share fell from 77% to 58%. Win rates for the plain bot didn’t move beyond noise (800 runs each: a first run 36% before and 34% after, everything unlocked 52% and 51%).

Later on December 25, elites and bosses gained stages and threats, large poker hands gained Power and Mult, and finishes, crates, missed fights and people to meet arrived. These replace the rates above. With no Omen the Vellum and Lodestone Decks both win 45% (1,500 runs each, with `--ordered`), the other decks 32–43% (300 runs each) and a new profile’s first run about 50%. At Omen V every deck wins 12–17%. The careful bot wins 83–88% with no Omen, 66% at Omen II and 47% at Omen V (120 runs at each Omen). It now commits to a Flush or Straight in about three plays of ten, against two before. Missing every fight it can costs it about 10 points, so that is a choice and not a shortcut. Pass `--skip` to have the bot miss fights and `--events=off` to leave people out. The Porcelain Deck trails at 32% and is the first to look at.

Later still, every shop gained a crate, normals from act II a single threat, and Raised Stakes moved into the choice of opponent. The Vellum Deck didn’t move beyond noise with no Omen (`--ordered`, 300 runs: 41% before, 38% after; careful, 60 runs: 87% before, 83% after). At its old pay of $5 and $7, always fighting the raised opponent won 50%, so it was no choice. At $3 and $4 it wins 38–41% against 39–46% for never doing it (500 runs each). Pass `--raise` to have the bot always take it. The Nacre Deck matches the Vellum at 39% and 38% (440 runs each); the others win 28–39% and every deck 7–17% at Omen V (150 runs each). The Reliquary Deck trails at 28% and is the next to look at.

On December 26, 2026 secret hands began to share their ordinary hand’s level. Win rates didn’t move beyond noise: the careful bot won 87%, 85% and 84% with the Vellum, Lodestone and Nacre Decks before and 86%, 90% and 85% after (130 runs each). The bot makes a secret hand in well under 1% of plays and never builds toward one, so an AI player has to.

On December 27, 2026 seven builds got a full path, elites began to leave trophies, specimens and crates became rewards, and the starting pool grew to 24 Curios. These replace the rates above. On fixed seeds with no Omen the Vellum Deck wins 79% with the careful bot (150 runs) and 41% with the plain one (300 runs, `--ordered`), against 90% and 46% before. Of the other decks, Lodestone wins 47%, Nacre 42%, Marginalia 36%, Porcelain 34%, Reliquary 31% and Iron 29%. Vellum wins 16% at Omen V, and a new profile’s first run wins 58%. What this did to the builds is in [the competitive plan](CompetitivePlan.md#what-happened).

Later on December 27, 2026 the Blight Treant and the Forge Golem got moves of their own, and breaking a phase stopped giving its play back. On the Vellum Deck with no Omen the plain bot wins 46% (500 runs, `--ordered --paired`) and the careful one 84% (100 runs). With the play given back it was 52% and 86%, and act III bosses fell without costing a play in about a third of wins. The bot never plans around either move, so use an AI player for those.

A fourth act was tried again with these rules, at 1, 3, 8 and 20 times health. The careful bot fell to 55% and the plain one to 17%, and builds changed the cards played no more than in three acts. The run stays at nine fights.

`--offers` lists how often the bot takes each Curio it could buy, and how many wins carry it. `--commit` is the careful bot leaning toward Curios that go with the ones it has. `--decisions` replays each hand without the build and says how often the same cards would have been played.

Reports from before `run.ts` can’t be compared with these. The old bot kept its own copy of the rules, which had drifted: rerolls could offer the Curios just shown, and first runs never got Tomes.

## Next

- [Playtest](Playtest.md): the bot can’t judge whether traits read clearly, which an AI player can check, or whether fights feel fair, which is the owner’s call.
