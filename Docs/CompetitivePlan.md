# Curiosa against Balatro: flaws and plan

December 27, 2026, reviewing `3082aba`. This is a proposal. Nothing in it has been built. The [earlier review](DesignReview.md) covered screens one by one. This one asks why someone would play Curiosa for a hundred hours instead of three.

**Curiosa looks finished before it plays deep.** Its table, scoring count and opponents are strong. But a build mostly makes the same hand hit harder. In Balatro a build changes what you are trying to do. Fix that first. More polish, content or run length won't fix it.

## How this was checked

- Played the first two fights and the start of the first boss on a new profile.
- Looked at 111 captured screens at 1440 × 900 and 390 × 844. The layout check found no faults.
- Ran the balance bot, plus a scratch copy that compared its best hand with the best hand it would have had with no Curios and no Tome levels.
- Prototyped a fourth act in a scratch copy of the rules.

The bot plays the biggest hit available and doesn't plan toward a build, so a committed person will do better than it on variety. The careful results come from small samples: 100 runs for win rates, 50 for hand choices and 20 for each fourth-act test. No equivalent figures exist for Balatro. Treat these as reasons to act and test, not as proof of what players feel.

## Where Curiosa is already ahead

Protect these.

- **An opponent who fights back.** Balatro's blinds are a number and a rule. Curiosa's opponents announce a move the player can stop, accept or play around.
- **The count.** Power, Mult and each Curio's part are easy to follow.
- **Honest suspense.** The table shows a hand's starting numbers and never the total. Balatro's designer also [left out a score preview](https://gmtk.substack.com/p/balatros-cursed-design-problem) so that players would set up the machine and watch it run.
- **Care around the game.** Phone layout, keyboard and controller input, seeds, a Daily Deal and saves are already here.

## The flaws, worst first

### 1. Your build rarely changes your hand

| Act | Best hand scores the same cards it would with no build: plain bot | Careful bot |
| --- | ---: | ---: |
| I | 84% | 85% |
| II | 60% | 59% |
| III | 56% | 57% |

By act III a careful build multiplies the hit by about 40 at the median, yet more than half the time the right cards are the ones a player with nothing would pick. With no Omen, about 70% of the careful bot's plays are a High Card, Pair or Two Pair.

The Curios explain it. 40 of the 59 act through a bonus to the hand being scored. Several of the most successful ask for almost nothing: Collector's Loupe, which pays on every hand, was in about half of careful wins. Only 12 Curios are common, and none of those starts a Straight, Crystal or single-card build.

### 2. Early luck ends fights, and strength arrives as a lump

In my second fight, two $4 common Curios and a dealt Full House hit for 1,580. The elite had 350 health. The final boss has 4,200. The first two fights took one play each.

The bot shows the same pattern. It ends 36 to 52% of first fights in one hit, and the careful bot ends 61 to 65% of act III normals that way. Stages stop this for bosses and later elites, but normals remain a formality for a good build.

### 3. A run has too few steps to build in

| | Curiosa | Balatro |
| --- | --- | --- |
| Fights to a win | 9 | [24 blinds](https://balatrowiki.org/w/Blinds_and_Antes) |
| Shops before the last fight | 8 | Up to 23 |
| First target to last | 140 to 4,200, 30 times | 300 to 100,000, about 333 times |

The bot's deck barely becomes its own. In act III it has about 50 cards, 5 or 6 of them changed. The [deck shaping guide](DeckShaping.md) promises a collection the player cultivated. Most runs end before that exists.

### 4. Many systems, each used briefly

Curios, finishes, reagents, treatments, pins, specimens, Tomes, Charters, crates, meetings, traits, stages, threats, Omens and challenges all compete for eight shops. A fully unlocked late shop can show eleven goods, a reroll, two opponents, a skip and a boss. Balatro's parts are simple and the depth comes from how they combine. Curiosa has more kinds of thing and fewer combinations.

### 5. New players get the thinnest version

A new profile finds 10 of 59 Curios. Balatro starts with [105 of its 150 Jokers](https://balatrowiki.org/w/Jokers). The first run is where someone decides whether builds are interesting, and here it has almost none to offer. All four element Curios are in that starting ten, so it also teaches "match the element", the least distinctive idea in the game.

### 6. Bosses share one vocabulary

Six threats serve every elite and boss. The Stone Titan marked a card, then prepared to heal. Any boss could have done either. This is the one area where Curiosa can clearly beat Balatro, and it is generic.

### 7. It is hard to say what Curiosa is

The title screen shows a fan of poker cards and nothing of the opponents, which are the reason to choose it. Fantasy monsters and elements are also crowded ground. Balatro's designer [avoided that language on purpose](https://rogueliker.com/balatro-interview/). There is no music in the build yet.

### 8. No recorded player has tested it

*There are no outside playtesters, as the owner confirmed on December 27, 2026. The gates below now use [the bot, an AI player and the owner](Playtest.md). This remains a known limit.*

The [playtest notes](PlaytestNotes.md) come from Claude and end with "A newcomer still hasn't confirmed any of this." The project has made about sixty commits in two days without that answer. Everything above, including this plan, is weaker evidence than five people playing.

### A small one worth fixing now

Clicking bare felt clears the selection. The cards are tilted, so a click a couple of pixels off a card's edge wipes a five-card pick with no way back. It happened to me three times.

## The plan

Each step has a gate. Don't start the next until it passes.

### Step 0. Get a true baseline

1. Have a fresh [AI player](Playtest.md#the-ai-player) play a first run on the current build, once on desktop and once at phone size.
2. Add the comparison above to `npm run balance` as `--decisions`, so later steps are measured the same way.
3. Ignore a click on felt within a few pixels of a card. Let one press restore a cleared selection.

**Gate:** both runs written up, and `--decisions` reproduces the table above.

### Step 1. Make every build ask for something

This matters most. Rework Curios instead of adding them, and keep the total near 59.

**Give seven builds a full path.** Each needs a common that starts it, an engine that grows and a rare that changes the rules.

| Build | What it makes you do | Already here | Missing |
| --- | --- | --- | --- |
| One element | Hold out for Flushes | Brimming Chalice, Twin Prism, Lingering Censer | A common start for any element |
| Straights | Keep connectors, break up Pairs | Wayfarer Compass, Four-Pointed Star | A common start |
| Court | Hoard Face cards | Royal Decree, Courtly Bell, Mourning Locket | An engine that grows |
| Kindred | Copy one rank | Twin Fang, Quicksilver, Alembic | A rare that changes the rules |
| Lone card | Play one perfected card | Lone Wolf, Wax Seal, Carving Knife | A common start |
| Glass | Spend cards for a burst | Prism Shard, Glazier's Kiln | A common start |
| Held back | Win with what you don't play | Velvet Cord, Silver Thimble, Talismans | A common start |

**Remove rewards for playing normally.** First candidates:

- **Collector's Loupe:** +2 Mult for each Common Curio owned. It belongs to a cheap, wide shelf, and every upgrade to a rarer Curio costs it something. Counting the Curios a hand set off was tried first, and it still suited every build.
- **Twin Fang:** drop the +10 Mult for three of a rank. It caused the 1,580.
- **Lead Plummet, Dawn Dial and Tally Stick:** give each a condition the player can plan around.

**Let builds pull against each other.** A Straight Curio should make Pairs worse to keep. If a Curio suits every build, it belongs to none.

**Gate, plain and careful bots:**

| Measure | Now | Target |
| --- | ---: | ---: |
| Same cards as with no build, act III | 56 to 57% | 40% or less |
| High Card, Pair and Two Pair, careful bot | about 70% | 50% or less |
| Most common Curio in careful wins | about 50% | 30% or less |
| Normals ended in one hit, careful bot, act III | 61 to 65% | 40% or less |

Then watch it played. In four of five AI runs, the player should name its build and a hand it passed up for it, and its log should show that hand. If the bot numbers move and the log shows no such hand, the step has failed. The owner then says whether building felt worth it.

### Step 2. Move deck shaping out of the shop

- **An elite leaves a trophy.** After each elite, pick one of three permanent card changes, free, on cards from your deck. This uses the existing reagents and shop sample.
- **Specimens and crates become rewards** for Raised Stakes and bosses, and leave the regular shelf.
- **The shop keeps** Curios, two reagents, Tomes and the act's Charter.

**Gate:** at least 10 changed cards by the last boss, up from about 5, and no more than eight goods in an ordinary shop. An AI player on its first run can say what each shelf is for before buying from it.

### Step 3. Give every boss its own fight

Give each of the seven bosses one move nobody else has, tied to its signature trait and shown in its art. Elites keep the shared six. For example:

- **The Stone Titan** turns the marked card to Fossil if you still hold it. Some builds will want that.
- **The Forge Golem** heats one Curio. Set it off and the Golem takes more damage, but that Curio rests next play.
- **The Blight Treant** roots a card in your hand. It can't be discarded until you break a stage.

Each new move names one build it worries and one it spares: the Countess worries held Face cards and spares a Court, the Frostwarden worries Flushes and spares mixed hands, the Iron Bear worries Kindred and spares thin decks, and the Seraph worries Talismans and spares Crystals.

The plan was to build one and wait for a playtest before the rest. On December 27, 2026 the owner asked for the rest without waiting, so the gate below now judges all seven.

**Gate:** AI players change a play because of each boss's move, and the owner can name a boss and how they beat it a day later.

### Step 4. Decide on a fourth act

I tried 12 fights with act health at 1, 3, 8 and 20 times, and again at 1, 3, 9 and 30.

| | Three acts | Four, gentler | Four, steeper |
| --- | ---: | ---: | ---: |
| Careful bot wins | 80% | 75% | 75% |
| Plain bot wins | 43 to 45% | 26% | 13% |
| Plays per run, careful | 18 to 20 | 29 | 30 |
| Changed cards in the last act, careful | about 5 | 9 | 9 |
| Same cards as with no build, last act, careful | 57% | 48% | 42% |

A longer run gives a build room, and the careful bot still wins. It also adds about half again as many plays, punishes weaker play hard and leaves the weak hands on top. **So don't do this first.** If Step 1 works and the owner finds that runs end just as a build arrives, use the gentler curve, with extra gold and an easier act II. A run already in progress must finish on its nine fights.

### Step 5. Open the first run and sharpen the pitch

- **Start with about 24 Curios**, including every build's common and one engine each. Keep rares and oddities as finds. This adds options without raw power, so it fits the unlock rule.
- **Keep the title to the name, the menu and the fan.** An opponent stood across from it for a while, and the owner took it off on 27 December 2026.
- **Show growth on the Curio itself.** When a Compass goes from ×2 to ×2.25, its new number should appear on it for a moment, then fade.
- **Add the owner's music** when it is ready. `src/music.ts` already picks up tracks for the title, acts and bosses.

**Gate:** an AI player shown only the title and first fight can finish the sentence "It's like Balatro, but…" with something true, and the owner wants another run. Whether strangers do can't be tested here.

## What to stop until Step 1 passes

- New Curios, decks, challenges, Omens, reagents or meetings.
- Further passes on wording, tooltips and small motion, except for things that misled an AI player or bothered the owner.
- Raising late health to slow strong builds. [Earlier tests](RunStructure.md#balance) showed it mostly hurts weaker play.

## What the owner needs to decide

1. **Change of priority.** The current priority is polish over balance. This plan puts the Curio rules first, because they limit how good the polish can make the game.
2. **Rewriting familiar Curios.** Some favorites will change. Wins already recorded with them would stay.
3. **What feels good.** The bot and an AI player can't judge it.

## What happened

On December 27, 2026 the owner approved the plan, and Steps 0 to 5 were worked through in one go. No one but the bots has played the result, so every gate that needs an AI player or the owner is still open.

**The bot gates for Step 1 are not met.** These are paired runs on the Vellum Deck with no Omen. The first column replaces the "Now" figures above, whose sample of careful runs was too small: it gave 80% wins where larger ones give 90%.

| Measure | Before | After | Target |
| --- | ---: | ---: | ---: |
| Same cards as with no build, act III, careful | 49% | 48% | 40% or less |
| The same, plain | 54% | 53% | 40% or less |
| High Card, Pair and Two Pair, careful | 74% | 68% | 50% or less |
| Most common Curio in careful wins | 42% | 37% | 30% or less |
| Normals ended in one hit, act III, careful | 53% | 50% | 40% or less |
| Changed cards at the last boss, careful | 5.5 | 10.6 | 10 or more |
| Careful bot wins | 90% | 79% | |
| Plain bot wins | 46% | 41% | |

- **Finished builds do disagree.** Given the same 400 hands, a complete Straight, Kindred, Held or element build scores the cards another build would only 15 to 48% of the time. Lone Card agrees with nothing. Court is the closest to playing with no build, at 73%.
- **Runs rarely finish one.** The bot buys whatever helps its next hands, so it carries parts of several builds. A bot told to stick to a build changed its cards more, to 45%, and won less, 73%.
- **A weak hand is often enough.** The bot plays the best-scoring cards it holds, so a Pair that wins is a Pair played. Making large hands reachable matters more here than making small ones worse.

**Many Curios are rarely wanted.** `--offers` counts how often the bot takes a Curio it could buy. Over 400 careful runs (Vellum, no Omen, everything unlocked):

- **Thirteen of 59 are taken 7% of the time or less,** among them Minting Die, Carving Knife, Siphon Vial, Wax Seal and Silver Thimble. Glazier’s Kiln was never taken in 69 chances.
- **Glass has no way in.** Its common start, Obsidian Urn, is taken 7% of the time, Siphon Vial 5% and Prism Shard 23%.
- **Collector’s Loupe is still taken 80% of the time,** the most of any, after the rework meant to make it a choice.

The bot judges a Curio by its next few hands, so it undervalues gold, growth and planned discards. These say where to look, not what to cut. `--start=<id>` starts every run with a Curio, which shows what it is worth once owned.

**What changed because of it (2026-12-27).** Nothing was cut. Win rates are the plain bot's over 400 runs that start with the Curio, against 32 to 62% for the other commons.

| Curio | Now | Win rate when started with | Taken when affordable |
| --- | --- | --- | --- |
| Obsidian Urn | Turns a card to Crystal on the first Play, before it scores | 66% to 71% | 5% to 35% |
| Collector's Loupe | +2 Mult per Common Curio | 55% to 60% | 87% to 80% |
| Silver Thimble | A win turns the highest Held card to a Talisman, where it used to need Talismans already | 44% to 57% | 9% to 5% |
| Minting Die | $2 per unused Discard, in place of a die roll | 48% to 51% | 5% to 8% |
| Brass Vane | The first Pure Discard sets the enemy's Weakness | 39% to 38% | 5% to 6% |
| Glazier's Kiln | Costs $7, not $8 | 42% to 50% | 0% to 6% |

- **The Urn was never weak.** It was already the best common to start with. It looked weak because nothing happened until a win. It now costs $5, not $4. With Prism Shard it went from 75% to 83%, and with the Kiln from 69% to 81%.
- **Siphon Vial left the Glass build,** since it strips the glass the others want.
- **The bot can't judge Brass Vane.** It never plans a discard, so only an AI player or the owner can say whether the Vane is worth buying.
- **Carving Knife, Wax Seal, Field Press, Gilded Egg, Lingering Censer, Gambler's Mark and Assayer's Scale** stay as they are. Each pays over several fights, which is what the bot misses.

| Step | State |
| --- | --- |
| 0. Baseline | `--decisions` is in, stray clicks no longer clear a hand, and the playtest asks for a build and the hand passed up for it. Three AI runs happened on December 27, 2026. |
| 1. Builds | Seven builds have a common, an engine and a rare. Bot gates missed, as above. |
| 2. Trophies | Built. 10.6 changed cards, and at most eight goods in an ordinary shop. |
| 3. Bosses | All seven have a move of their own. The last four left win rates where they were: careful 84% to 83% (300 runs) and plain 45% to 44% (500 runs). Three AI players then won without one of the new moves landing, because every hand broke a phase ([notes](PlaytestNotes.md)). The owner then chose that a broken phase puts a boss's move off once and doesn't cancel it. When every hand breaks one of three phases, the boss now acts in 85 to 100% of fights, up from none. Win rates held on the same seeds: first run 65% to 65% (1,200 runs), Lodestone 48% to 47% (1,000), careful 83% to 82% (300). No AI player has met it yet, so the gate is still open. |
| 4. Fourth act | Tried again and turned down. The careful bot fell to 55% and the plain one to 17%. |
| 5. First run and pitch | 24 starting Curios and growth shown on the Curio. The music is the owner’s. |

**Next:** have a fresh AI player fight a boss under the delayed moves, and see whether they change a play. All three AI players passed up a higher hand for their build at least once, so builds are doing their work.
