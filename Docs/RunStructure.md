# Runs, decks and progression

**Every run should feel different from the first deal. Unlocks add choices, never raw power.**

This is how Curiosa’s runs and progression between runs work. Numbers here are starting points for tuning, not settled values. The rules live in `src/game/`: `enemies.ts` (acts), `traits.ts`, `decks.ts`, `rules.ts` (fight limits and Omens) and `progress.ts` (unlocks). `npm test` checks them. Read [the interaction design guide](InteractionDesign.md) before building any screen described here.

## A run

Before a run, the player chooses a **deck** and a **difficulty level**. The run then has three acts. Each act is a normal fight, an elite fight and a boss fight, with a shop after every fight except the last.

- **Nine fights, no repeats.** Draw three normals, three elites and three bosses from [the roster](../src/game/enemies.ts) without replacement. The roster has 12, 20 and 7.
- **Scaling by act.** Health and gold rewards rise with each act. The first boss of the run should be beatable with a starting deck and a few Curios. The last should need a build. Tune against a target of about 25–35 minutes per run.

  | Tier | Act I health | Act I gold | Discards |
  | --- | ---: | ---: | ---: |
  | Normal | 120 | $5 | 3 |
  | Elite | 300 | $7 | 3 |
  | Boss | 600 | $10 | 2 |

  Health is multiplied by 1, 2.8 and 7 in acts I–III and rounded to 10. Gold rises by $1 per act. Every fight has 4 plays, and each play left unused pays $1. A run starts with $4.
- **Bosses of acts 1 and 2 pay out** like other fights. The third boss ends the run.
- **The next opponent stays hidden** until the fight begins, as it does now. The player may know the next fight’s tier, because a boss is a known milestone, but not which enemy.

### Enemy traits

Health alone makes nine fights feel the same. Every elite and boss gets one **trait** that bends a rule for that fight. Normal enemies keep only their weakness and resistance.

| Trait | Rule | Tiers |
| --- | --- | --- |
| Warded | Cards of its resistance add no power. | Elite, boss |
| Mending | Heals 10% of its health when a card of its resistance scores. | Elite, boss |
| Crowding | Hand size −1. | Elite, boss |
| Relentless | One fewer discard. | Elite, boss |
| Elusive | Half your unchanged cards of its weakness stay out of the deck this fight. | Elite, boss |
| Thick Hide | Cards in a High Card or Pair add no power. | Elite, boss |
| Armored | No single hit removes more than 40% of its health. | Boss |
| Fleeting | One fewer play. | Boss |

Every trait shows on the table: an ember mark on the enemy card per trait, the trait names under the opponent’s name when the fight begins, the card power badges during scoring, the health bar and a heal number for Mending.

A trait lives on the enemy. It is visible on inspection and stated in plain words, like a cost or an unusual rule. When a trait changes a play, the enemy should react on the table, not in a log.

## Decks

A deck is the starting card set plus **one rule** that shapes the whole run. Each deck has its own card back, named for the back’s material, so the name works as a label and as art direction. Backs are drawn later. Until then, the name and rule are enough.

| Deck | Back | Rule | Unlocked by |
| --- | --- | --- | --- |
| Vellum Deck | Plain cream vellum with a thin ink border | The standard 52 cards. No rule. | Available from the start |
| Lodestone Deck | Dark iron-grey stone veined with a single element’s color | 20 of its 52 cards are one element, drawn at random for each run. Flushes come easily, but an enemy that resists it is dangerous. | Win a run |
| Reliquary Deck | Carved wood with a small glass window | Starts with a random common Curio, but holds 4 instead of 5. The shop offers one fewer Curio. | Own 5 Curios at once |
| Marginalia Deck | Pages of handwritten notes and diagrams | Tomes cost $2 less, and every shop offers a third. Curios cost $1 more. | Study 10 Tomes in one run |
| Nacre Deck | Iridescent mother-of-pearl | Every card’s element is redrawn at the start of each fight, unless Salts have fixed it. | Win a fight dealing only weakness hits |
| Iron Deck | Riveted black iron | 3 plays per fight instead of 4. Every hand starts with half again as much Mult, rounded up. | Defeat a boss with 2 plays to spare |

The rule must be legible on the deck selection screen in one or two sentences. Gold marks value only, so a deck back must not use gold to suggest rarity. Until the backs are painted, `src/components/menu.css` draws a placeholder for each material.

The Iron Deck’s bonus goes into the starting Mult rather than the final damage, so the player sees it in the equation before the hand scores.

## Difficulty levels

Difficulty levels are called **Omens**. They stack: each adds one rule to all those below it. Winning at a level unlocks the next one. Progress is tracked once for the whole game, not per deck.

1. **Doubled Shadow.** Elites in acts II and III gain a second trait.
2. **Tarnished Coin.** Tomes and rerolls cost $1 more.
3. **Guttering Candle.** Bosses have one fewer discard.
4. **Blood Moon.** Elite and boss health +25%.
5. **Bitter Tide.** A resisted card subtracts 0.5 from the elemental multiplier instead of 0.25, with a floor of ×0.25.

## The cabinet

Progression between runs is a **cabinet of curiosities**: shelves holding every Curio, deck and difficulty level the player has found. Locked items appear as silhouettes with their unlock condition written beneath them. The player can study the cabinet to choose a goal for the next run.

### Curio unlocks

- **The pool starts smaller.** A new player finds 10 of the 22 current Curios in shops. The rest, and later additions, are unlocked.
- **Each condition teaches its Curio.** By the time the player meets it in a shop, they already know the play it rewards.

  | Curio | Condition |
  | --- | --- |
  | Lone Wolf | Finish a fight with a single card. |
  | Hourglass | Finish a fight on your final play. |
  | Empty Quiver | Win a fight after spending every discard. |
  | Prismatic Lens | Score a hand with all four elements. |
  | Wayfarer Compass | Play 3 Straights in one run. |
  | Gilded Purse | Hold $20 at once. |
  | Ward Breaker | Finish a fight with a hand of cards it resists. |
  | Hunter’s Ledger | Defeat 3 elites in one run. |
  | Winnowing Fan | Discard 5 cards at once. |
  | Sundial | Finish a fight on your first play. |
  | Mimic’s Tooth | Play a Four of a Kind. |
  | Collector’s Loupe | Own 4 Curios at once. |

- **Losses still make progress.** Some conditions are milestones reachable in a lost run, such as a first elite or first boss defeated.
- **An unlock is announced once**, at the end of the run in which it was earned, with the item placed on its shelf. Don’t interrupt a fight for it.

### Mechanic unlocks

Unlocks also introduce secondary systems one at a time, so the first runs teach the core decision without clutter.

- First runs: plays, discards, weaknesses and Curios.
- After the first boss is defeated: Tomes appear in the shop.
- After the first win: enemy traits and difficulty levels.
- Later systems arrive the same way.

Never gate the core choice of which hand to play, or anything the player needs to understand a fight.

### The no-power rule

Nothing earned between runs changes a number in the player’s favor. An unlock only adds an option to a pool or a choice before the run. A new Curio must be a sidegrade: it can be stronger in its niche, but not strictly better than one already in the pool. Review every new Curio and deck against this rule.

## Saved state

- **Profile**, kept in local storage with a version number: unlocked Curios, decks and difficulty levels, progress toward each condition, and simple stats such as wins per deck.
- **Run in progress**, saved at each settled moment so a refresh resumes the run. A play or a reagent saves its outcome the moment it is committed, so refreshing during its animation can’t take it back. A run saved after a winning play resumes at that fight’s shop.
- Preferences stay in their own key, as now.

A run that ends in defeat or is abandoned from Options returns to the deck table.

## Testing the late game

In development, open `http://localhost:5173/?unlock-all` to play with every deck, Curio, mechanic and Omen unlocked. That visit never saves the profile, so your real progress is untouched.

## Balance

`npm run balance` plays a few hundred runs per row with a simple bot and reports the win rate, how close losing fights came, and where runs end, for a new player’s first run and for every deck at Omen 0 and V. It ends with how often enemies with each trait won. Pass `--runs=`, `--decks=` and `--omens=` to narrow it, or `--reagents=off` to see what the Apothecary adds.

The bot plays the highest-damage hand, discards when a weak hand won’t win in time, buys the rarest Curio it can afford, studies Tomes for its favorite hands and spends what is left on reagents. A careful player does better, so read the rows against each other rather than as absolute difficulty. The no-power rule applies here too: an unlocked deck should not win clearly more often than the Vellum Deck.

Tuning on December 18, 2026 used 1,000 runs per row, with reagents. With everything unlocked and no Omen, every deck won 32–41% of bot runs and Vellum 38%. Omens lowered Vellum’s rate to 36, 35, 24, 14 and 8%. Without reagents Vellum won 28%. A new player’s first run won 37% with reagents and 11% without. Bosses end the most runs, then the act I elite. In acts II and III, normals and elites rarely end one.

Earlier reports understated the Reliquary Deck, because the bot always started with the same Curio instead of a random one. Holding 4 Curios is what brings it level.

## Next

- Playtest with people: the bot can’t judge whether fights feel fair or whether traits read clearly.
- Paint the six deck backs and the reagents.
- The second slice of [deck shaping](DeckShaping.md).
