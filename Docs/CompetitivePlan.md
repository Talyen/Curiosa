# Competitive plan and gates

**Make builds change which cards you want to play, not just how hard the same hand hits.**

Curiosa already beats Balatro in three places we must protect: **opponents that fight back**, a **transparent scoring count**, and **honest suspense** (never previewing total damage). Its main long-term risk is depth: in early builds, a strong run mostly multiplied whatever Pair or Two Pair you were dealt instead of pulling you toward a distinct strategy.

This doc tracks the active plan, its stop list, and the remaining gates (verified with [the bot, a fresh AI player, and the owner](Playtest.md)).

## What is on hold (stop list)

Until Step 1's build gates pass, hold off on:

- Adding new decks, challenges, Omens, reagents, or meetings (rework existing ones instead). New Curios are fine: the owner lifted that limit on December 31, and there is no target number. Each one still has to change which cards a player wants to play.
- Extra wording, tooltip, or micro-motion polish unless it actively misled an AI player or bothered the owner.
- Raising Act III health to slow strong builds (it punishes plain play while leaving stacked multipliers untouched).

## Roadmap status

Steps 0 through 5 were implemented on December 27, 2026. Several bot and AI-player gates remain open.

| Step | Goal | Status | Open gate |
| --- | --- | --- | --- |
| **0. Baseline** | Add `--decisions` to `npm run balance`, ignore stray felt clicks near cards, run baseline AI playtests. | Done | — |
| **1. Distinct builds** | Give 7 builds (One Element, Straights, Court, Kindred, Lone Card, Glass, Held Back) a cheap start, growing engine, and rule-bending payoff; cut generic rewards. | Built, tuning needed | Bot gates missed (see below). AI players passed up higher hands for builds; owner feel check open. |
| **2. Deck shaping out of shop** | Trophies from each act's second fight for free deck edits; move specimens/crates to rewards; cap ordinary shops at 8 goods. | Done | 10.6 changed cards by final boss (target >=10); <=8 shop goods met. |
| **3. Boss signature moves** | Give each of the 7 bosses a unique move tied to its trait; breaking a phase delays most boss moves once instead of cancelling them, and Freeze, Thirst and Heat always land. | Built | Freeze and Thirst have now landed and changed hands for AI players. No delayed move has landed in a logged fight; owner recall check open. |
| **4. Fourth act** | Evaluate 12-fight runs. | Rejected | Tanked plain bot wins (17%) without improving hand variety. Runs stay at 9 fights. |
| **5. First run and pitch** | 27 starting Curios (covering build starts), live growth callouts on Curios, clean title screen, owner music. | Mostly done | The seven boss songs are in; title and act music pending; first-fight AI pitch check and owner replay check open. |

## Step 1 gates (`npm run balance -- --decisions`)

Paired Vellum Deck runs with no Omen (checked by `scripts/balance.mjs`):

| Measure | Before | Current | Target |
| --- | ---: | ---: | ---: |
| Same cards as with no build (Act III, careful) | 50% | 33% | <= 40% |
| Same cards as with no build (Act III, plain) | 54% | 51% | <= 40% |
| High Card, Pair, and Two Pair share (careful) | 68% | 51% | <= 50% |
| Most common Curio in careful wins | 31% | 29% | <= 30% |
| Act III normals ended in one hit (careful) | 51% | 31% | <= 40% |

The careful “Before” column is from before the Curio rework on December 28. “Current” is 400 paired runs on December 30, after the first shelves began offering starts, enemy abilities came to every run and Twin Fangs asked for two Pairs. Frostbite Prism leads careful wins at 30%. The careful figures except the last row were measured again on December 31, after [five more Curios were reworked](BalanceNotes.md).

**When adding a batch of Curios:** list each in `BUILDS` (`src/game/data.ts`) if it starts or follows a build, and leave it out if it is general power. Every build has two starts, and a test keeps it so. The second should pull another way from the first: Royal Decree scores faces where Mourning Locket throws them away. A start must cost what a first shop can pay, work on its own, and ask for something a run without it wouldn't do.

**Why the bot gates are still short:**
- **Finished builds do diverge** (complete Straight, Kindred, Held, Element, and Lone Card builds pick different cards from each other 52 to 100% of the time), but the bot shops opportunistically and rarely finishes one build.
- **Weak hands still win often enough**, so making larger hands easier to assemble matters more than nerfing small ones.
- **Bot blind spots:** `--offers` undervalues economy, growth, and planned-discard Curios (Carving Knife, Wax Seal, Field Press, Golden Egg, Lingering Incense, Weather Vane). Use `--start=<id>` and AI playtests rather than cutting items solely on bot take rate.

## Next actions

1. **Make Act III ask something of a strong build.** [An AI player replayed it](PlaytestNotes.md) after Wayfarer Compass and Swallow Tattoo were slowed: it still played Straights alone, no fight was close and no opponent's move changed a hand. Tally Stick's streak has since been cut to one fight, which lowers a Straight build's hits by half or more, but one hand still breaks a stage every time. Since half the damage left over is the most that carries on, smaller hits alone won't change how many hands a fight takes. Look next at what an opponent can ask of a build that plays one hand, then at Mirror Frame.
2. **Test a Glass build with an AI player.** None has chosen one in a full run. A Held build and Weather Vane were both planned around, and Held gave way to Straights by Act III.
3. **Owner feel check:** Verify whether building feels rewarding and whether bosses are memorable a day later.
4. **Add the title and act tracks** to `src/assets/music/` when the owner has them. [The artwork guide](Artwork.md#music) names the files.
