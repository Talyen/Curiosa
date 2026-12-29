# Competitive plan and gates

**Make builds change which cards you want to play, not just how hard the same hand hits.**

Curiosa already beats Balatro in three places we must protect: **opponents that fight back**, a **transparent scoring count**, and **honest suspense** (never previewing total damage). Its main long-term risk is depth: in early builds, a strong run mostly multiplied whatever Pair or Two Pair you were dealt instead of pulling you toward a distinct strategy.

This doc tracks the active plan, its stop list, and the remaining gates (verified with [the bot, a fresh AI player, and the owner](Playtest.md)).

## What is on hold (stop list)

Until Step 1's build gates pass, hold off on:

- Adding new Curios, decks, challenges, Omens, reagents, or meetings (rework existing ones instead, keeping Curios near 59).
- Extra wording, tooltip, or micro-motion polish unless it actively misled an AI player or bothered the owner.
- Raising Act III health to slow strong builds (it punishes plain play while leaving stacked multipliers untouched).

## Roadmap status

Steps 0 through 5 were implemented on December 27, 2026. Several bot and AI-player gates remain open.

| Step | Goal | Status | Open gate |
| --- | --- | --- | --- |
| **0. Baseline** | Add `--decisions` to `npm run balance`, ignore stray felt clicks near cards, run baseline AI playtests. | Done | — |
| **1. Distinct builds** | Give 7 builds (One Element, Straights, Court, Kindred, Lone Card, Glass, Held Back) a common start, growing engine, and rule-bending rare; cut generic rewards. | Built, tuning needed | Bot gates missed (see below). AI players passed up higher hands for builds; owner feel check open. |
| **2. Deck shaping out of shop** | Elite trophies for free deck edits; move specimens/crates to rewards; cap ordinary shops at 8 goods. | Done | 10.6 changed cards by final boss (target >=10); <=8 shop goods met. |
| **3. Boss signature moves** | Give each of the 7 bosses a unique move tied to its trait; breaking a phase delays a boss move once instead of cancelling it. | Built | Fresh AI player hasn't tested delayed boss moves yet; owner recall check open. |
| **4. Fourth act** | Evaluate 12-fight runs. | Rejected | Tanked plain bot wins (17%) without improving hand variety. Runs stay at 9 fights. |
| **5. First run and pitch** | 24 starting Curios (covering build starts), live growth callouts on Curios, clean title screen, owner music. | Mostly done | Owner music pending; first-fight AI pitch check and owner replay check open. |

## Step 1 gates (`npm run balance -- --decisions`)

Paired Vellum Deck runs with no Omen (checked by `scripts/balance.mjs`):

| Measure | Before | Current | Target |
| --- | ---: | ---: | ---: |
| Same cards as with no build (Act III, careful) | 50% | 42% | <= 40% |
| Same cards as with no build (Act III, plain) | 54% | 53% | <= 40% |
| High Card, Pair, and Two Pair share (careful) | 68% | 60% | <= 50% |
| Most common Curio in careful wins | 31% | 43% | <= 30% |
| Act III normals ended in one hit (careful) | 51% | 56% | <= 40% |

The careful rows compare 400 paired runs immediately before and after the Curio rework on December 28. The plain row is from December 27. Twin Fangs was bought in 80% of 255 affordable offers and appeared in 43% of wins. Watch Two Pair with Balance Scales and Serving Tray builds before tuning further. The new rules improved hand variety, though fights still end too quickly.

**Why the bot gates are still short:**
- **Finished builds do diverge** (complete Straight, Kindred, Held, Element, and Lone Card builds pick different cards from each other 52 to 100% of the time), but the bot shops opportunistically and rarely finishes one build.
- **Weak hands still win often enough**, so making larger hands easier to assemble matters more than nerfing small ones.
- **Bot blind spots:** `--offers` undervalues economy, growth, and planned-discard Curios (Carving Knife, Wax Seal, Herbarium, Golden Egg, Lingering Incense, Last Bet, Weather Vane). Use `--start=<id>` and AI playtests rather than cutting items solely on bot take rate.

## Earlier tuning before the rework (Dec 27, 2026)

To fix low-take-rate archetypes without cutting items:
- **Obsidian Urn** now crystallizes a card on Play 1 *before* scoring (cost $5; take rate rose 5% -> 35%).
- **Siphon Vial** left the Glass archetype (it stripped the glass other Glass Curios want).
- **Silver Thimble** now turns the highest held card into a Talisman on a win without needing Talismans first.
- **Minting Die** pays $2 per unused Discard (replaced random roll).
- **Brass Vane** sets enemy weakness on the first Pure Discard (still needs AI/owner testing since the bot never plans discards).
- **Glazier's Kiln** dropped to $7.
- **Collector's Loupe** (+2 Mult per Common Curio) is still taken 80% of the time and remains the top candidate if it crowds out build identity.

## Next actions

1. **AI playtest delayed boss moves:** Run a fresh AI player against late bosses to verify the once-delayed signature moves actually change plays (rather than being skipped by phase breaks).
2. **Test Weather Vane and Glass/Held builds with an AI player:** Confirm whether players deliberately plan around them.
3. **Owner feel check:** Verify whether building feels rewarding and whether bosses are memorable a day later.
4. **Add music tracks** in `src/assets/music/` when ready.
