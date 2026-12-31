# Runs, decks, and progression

**Every run should feel different from the first deal. Unlocks add choices, never raw power.**

This guide defines how Curiosa structures a run, scales difficulty, and gates progression. Exact tables and numbers live in `src/game/` (`run.ts` and the `runState.ts`, `runCombat.ts` and `runShop.ts` behind it, `rules.ts`, `enemies.ts`, `traits.ts`, `threats.ts`, `decks.ts`, `events.ts`, `progress.ts`) and are verified by `npm test`. Don't duplicate full item tables here; document the rules and invariants that govern them.

Read [Interaction Design](InteractionDesign.md) before changing any player-facing screen described here.

## Run structure

A standard run has **three acts** (9 fights, roughly 25 to 35 minutes): two normal enemies and one boss per act, with a shop after every fight except the final boss. There is no third kind of enemy: the second fight is tougher for its place in the act, whoever stands in it.

- **No repeats:** Draw 3 bosses from `src/game/enemies.ts` without replacement, then 2 normals from each boss's [family](Enemies.md#boss-families).
- **Scaling:** Act I is beatable with a starter deck and a few Curios; Act III requires a real build. Base Act I health is 140 (first fight), 350 (second), and 600 (boss), scaling across acts by 1x, 3x, and 7x (with extra act II/III bumps for the first two fights, rounded to 10; see `enemies.ts`).
- **Economy:** Runs start with $4 (except Reliquary). Act I bounties are $5 / $7 / $10 and rise by $1 per act. Every fight grants 4 plays (3 discards for normals, 2 for bosses). Unused plays pay $1 each, plus **$1 interest per $5 held** (up to $4). Bottomless Purse adds another $1 per $5 outside that cap.
- **Secret hands:** A Flush House or Flush Five shares its ordinary hand's Tome level so studied levels are never wasted. They have no Tomes of their own and are named only once played.

### Phases, stages, and threats

Health alone makes fights feel identical. Three layers force the player to adapt:

- **Stages and phases:** The player only ever sees one word for breaking either, **Stagger**, because “stage” and “phase” describe our rules and not what happens to the opponent. An act's second enemy splits its health into notched stages (2 stages from Act II), and so does a normal enemy with [an ability](Enemies.md#abilities) in either place. From Omen II, and in All In, every normal enemy has 2 stages from the first fight. Bosses fight across separate health bars that flip into an awakened phase on break (2 phases in Act I, 3 after). Until traits are unlocked, bosses stop at 2 phases and only normal enemies with an ability have stages. Breaking a stage or phase caps overflow damage, swaps resistance, grants +1 Discard, and costs the play that broke it. Armored enemies skip stages/phases since their trait already caps hits.
- **Threats (`threats.ts`):** Opponents telegraph their next move (take a marked card, steal $2, take a discard, brace for -25% damage; bosses can also heal 10% or silence a Curio). Breaking a stage cancels a normal enemy's threat permanently, but **only delays a boss's threat once** (its seal fills red and fires after the next play even if that breaks another phase). From Omen IV a broken phase doesn't delay it at all. Heals cannot be delayed onto a fresh phase, so the boss picks another move. **Moves the player's own hand sets off always land** (Freeze, Thirst and Heat), because a hand strong enough to break a phase used to cancel the only penalty for playing it. Thirst can't heal a fresh phase, so on a break it discards the Held Face cards. Nothing threatens before the final play. An act's first enemy only threatens once (before play 1), from Act III onward, and only once traits are unlocked. Enemies with [an ability of their own](Enemies.md#abilities) use that instead, in any act and from the first run on.
- **Boss signature moves:** Each of the seven bosses opens with its own signature threat and returns to it every other turn (e.g., Stone Titan petrifies a held card, Blight Treant roots the lowest card, Forge Golem overheats a Curio, Blood Countess heals off held Face cards, Frostwarden discards matching held elements, Iron Bear mauls a repeated rank, Seraph strips a treatment). Every signature move must pressure one build, spare another, and have an in-hand answer.

### Between fights: shops, choices, and rewards

- **Ordinary shop:** Holds up to 8 goods: 3 Curios, 2 reagents (3 after a boss), 2 Tomes, and 1 persistent Act Charter (once the Apothecary or Tomes open). `BUILDS` in `data.ts` says which Curios start each build and which follow. In Act I, until the player owns one from any build, a shelf holds starts of two different builds and one open place. Once a build is under way, the shelf holds at least one Curio that goes with it. The player is never told either rule. Roughly 1 in 12 shelf Curios carries a **finish** (Lustrous +20 Power, Radiant +4 Mult, or Weightless for 0 slots) at +$2 to $3. The finish leads the Curio's name (Lustrous Red Thread) and shows only in its picture: see [the interaction guide](InteractionDesign.md#shop-routes-and-rewards).
- **Second thoughts:** Anything bought in a shop sells back for what it cost until a reroll or the next fight, then for half. Deals can also be undone, last first, until something new is revealed. Undo is kept only while the shop stays open, so a refresh ends it. The full price survives a refresh.
- **Sealed crates:** Awarded by Act I/II bosses (in their shop) once Charters are open. Crates are never sold; opening one offers 3 Curios, reagents, or Tomes, and the player keeps one. Its Curios are drawn as if for the next act and more often carry a finish.
- **Trophies:** Once the Apothecary is open, winning an act's second fight offers 3 free deck changes before the shop (wider-target reagent effects applied to up to 7 laid-out cards). Trophies do not count as reagents used.
- **Next fight:** Leaving a shop leads straight to the next opponent in the lineup. The owner removed the choice between two opponents, and skipping a fight, in December 2026. Raised stakes went with it.
- **Meetings (`events.ts`):** Bargain encounters appear after Act I/II bosses (run-bending deals like the Furnace or Pale Tailor) and after 40% of other fights once the Apothecary opens, skipping trophy screens. Every bargain has a real cost, states its full terms (unless randomness is the point), can be declined, and never repeats while unseen events remain. The text is only what a choice costs and does, and then what changed, with no story. A choice the player can't take isn't shown, and nobody appears with nothing to offer.

## Enemy traits

Once unlocked, every opponent has one trait (`src/game/traits.ts`), from the first fight and at every Omen, beside its ability if it has one. First runs have none. Nobody ever has two traits, so an Omen or a challenge can't add difficulty by handing them out. A boss's trait is always its signature.

Design rules for traits:

- **Visible on the table:** A trait shows as a mark and a name beside the opponent's Weakness and resistance, and through direct reactions during scoring (suppressed badges, heal numbers, missing hand seats). Its full rule opens with a tap or on hover. Never hide a trait's effect in a log.
- **Always winnable:** Armored caps a hit at 40% of health. Minimalist has 2 plays, so its Armored bosses cap at 50%.
- **Ask a specific question:** Prefer traits that force different hands or card order (Warded, Shifting, Fickle, Exacting, Crownless, Crescendo) over flat stat walls.

### Curios have no rarity

A Curio has a price and a rule, and nothing ranks it. Don't bring back tiers, a colored word or a “better” pool under another name. What tiers once did is now done by:

- **Offers** (`pickRandomShopRelics` in `data.ts`): any unlocked Curio is as likely as another, except that those at $7 or more turn up less often in acts I and II, when the purse can rarely reach them. A crate is packed as if for the next act.
- **The Reliquary Deck** (`RELIQUARY_GIFTS` in `decks.ts`): the gift is one of the Curios that start a build (`BUILDS` in `data.ts`), which every player has and which work from the first hand.
- **The Old Collector** (`events.ts`): takes a named Curio for a random one that is always Lustrous or Radiant. The other offer adds a finish to the Curio you have, for $5.

## Decks

A deck is a 52-card starting set plus **one defining rule** (`src/game/decks.ts`). Every deck rule must fit in one or two sentences on the New Run screen, and deck backs must never use gold (it marks value only).

| Deck | Core rule | Unlock |
| --- | --- | --- |
| **Vellum** | Standard 52 cards (the balance baseline). | Starter |
| **Lodestone** | 18 cards share one random element per run. | Win a run |
| **Reliquary** | Starts with a random Curio from a short set that each start a build, and $0; 4 Curio slots, 1 fewer shop offer. | Win at Omen VI |
| **Marginalia** | Tomes cost $2 less, shops offer a 3rd Tome; Curios cost $1 more. | Win at Omen III |
| **Nacre** | Card elements redraw each fight unless fixed by Salts. | Win the Shifting Table challenge |
| **Iron** | 3 plays per fight; every hand starts with ×1.5 Mult (rounded up, shown in starting Mult). | Beat a boss with 2 plays to spare |
| **Porcelain** | 3 satchel slots, reagents -$1, shops offer a specimen; Curios +$1. | Hold 8 treated or pinned cards in deck |

New Run deals immediately until there is a second deck or an Omen to choose. After that it asks one thing per screen: which deck, with one word that opens the Omens on a screen of their own once there are any. An Omen not yet won names what its first win opens. Beginning sends the chosen deck to the table, where it deals the opening hand and goes up to its button. Keep challenges, seed entry and cosmetics off this screen.

**Curator Challenges** open after a first win or on reaching Act III. A challenge is met only on the thing its first win opens (`opens` in `challenges.ts`): picking that up in the Collection while it is still locked shows the rules and begins the run. Most lend what they open, so the player has used it before owning it.

| Challenge | Opens | Rule |
| --- | --- | --- |
| **Shifting Table** | Nacre Deck | Played on it. Every opponent swaps its weakness and resistance after each play |
| **Minimalist** | Carving Knife | 28 cards and 2 plays, which shows what a thin deck does |
| **All In** | Gambler's Mark | Every normal enemy has 2 stages, with the Mark |
| **Alchemist's Gambit** | Alchemist's Mortar | The Mortar, and room for no other Curio |

Six others were cut on December 30, 2026. What they lent was already open, belonged to an Omen, or was part of a build in `BUILDS`, and a build should never wait on a whole run being won. Add a challenge only with something of its own to open.

## Difficulty levels

Difficulty levels are **Omens** (`src/game/rules.ts`). They stack cumulatively, progress globally (not per deck), and unlock one by one on victory. All active Omens apply from the start of the run.

1. **Guttering Candle:** Bosses allow 1 fewer discard.
2. **Doubled Shadow:** Normal enemies have 2 stages, so none falls to a single hand.
3. **Tarnished Coin:** Curios cost $1 more.
4. **Blood Moon:** Breaking a boss phase no longer delays its move.
5. **Bitter Tide:** Resisted cards subtract 0.5x instead of 0.25x (floor 0.25x).
6. **Iron Binding:** Some shop Curios are Bound and cannot be sold.

**What each Omen opens.** The first win at an Omen opens one thing that answers the rule just beaten, and nothing else opens it. This is why a player would pick one. Rework this list with existing content, never with bonuses or cosmetics.

| Omen | Opens | Why |
| --- | --- | --- |
| I | Weather Vane | One Pure Discard sets the weakness, so a scarce Discard counts for more |
| II | Enchanted Mirror | It doubles the Curio beside it |
| III | Marginalia Deck | The same price rule, with cheaper Tomes in return |
| IV | Winding Key | Each phase broken gives a Discard, and every third Discard restores a Play |
| V | Void Prism | Resisted cards stop lowering the multiplier |
| VI | Reliquary Deck | Four Curios at most, so each is a commitment |

None of the four Curios belongs to a build in `BUILDS`, so every build can be finished before Omens open.

Each Omen should drop win rates by a steady step. Watch early losses as well as the win rate.

## Progression and the Collection

### The no-power rule

**Nothing earned between runs may improve a number in the player's favor.** Unlocks only widen the pool of options or add new ways to play. Every unlockable Curio must be a sidegrade: stronger in its niche, never strictly better than a starter. Every unlocked deck should perform roughly in line with the Vellum Deck.

### Mechanic unlocks

Secondary systems unlock one per run so early runs stay clean and readable. Never unlock two major systems on the same run end, and never gate the core combat loop.

1. **First runs:** Plays, discards, elemental affinities, Curios, and enemies' own abilities.
2. **An act's second fight won:** Apothecary (reagents and trophies).
3. **First finished run (win or loss):** Daily Deal.
4. **First boss defeated:** Tomes in the shop.
5. **First win:** Lodestone Deck.
6. **Next finished run:** Enemy traits. Abilities don't wait for these.
7. **First win with traits:** Omens.

A newly opened shop shelf introduces itself once in that shop and again on the run summary.

### Tables

Green Felt keeps the original act colors. Tables are cosmetic. The profile stores the active table and derives ownership from existing milestones, so old profiles receive credit and restoring a backup cannot equip an unearned table. A new table appears at run end alongside other unlocks. Sandbox choices stay separate.

### Curio unlocks

New players start with **24 of 59 Curios**, including a start for every build (Ward Breaker comes with the same win that opens the Apothecary). The remaining Curios and 8 reagents unlock through specific deeds defined in `src/game/progress.ts`.

Design rules for unlock conditions:

- **Teach the item:** Apart from the Omen rewards, each condition requires the play pattern that the unlocked Curio or reagent rewards, so the player already understands it when it shows up in a shop.
- **Reward losses too:** Keep other milestones reachable in lost runs so a failed run still feels productive.
- **Challenges:** A challenge is named on the locked item it opens.
- **Announce at run end:** Never interrupt combat for an unlock. The end of the run deals out everything it found. In the Collection it is then simply one of the things found: there is no mark for new.
- **Record mastery without power:** The Collection says the highest Omen each Curio has won against. Locked items keep their places in gray and say what earns them when picked up.

### The end of a run, seeds and the Daily Deal

- **A win ends the run.** Beating Act III is the end, and New Run is the next thing to do. Players could once go on to Act IV and beyond. That was removed on December 30, 2026: of 150 bot runs that always played on, about half beat Act III and 3% got through Act VI, so nearly every win became a loss. Omens carry difficulty for players who want more. Runs saved while playing on can still be finished, which is why `endless` and `createEndlessAct` remain.
- **Seeds:** Every run has a seed that determines deals, shops, and Lodestone's element (threats, meetings and crates draw from independent streams so choices don't scramble deals). Pause Restart and holding `R` both replay the exact seed, deck, Omen, challenge, and trait flag.
- **Daily Deal:** Deterministic from the local date (seed, deck, and Omen 0 to II). Always uses enemy traits and the full versioned v1 item catalogue regardless of the player's personal unlocks, while still awarding personal unlocks. Fixed once opened so midnight cannot shift it mid-setup.
- **Separate save slots:** The player's own run (`Continue`), the Daily Deal (`Daily Deal` / `Unfinished Deal`), and Sandbox each keep separate storage keys. Every committed play or reagent saves immediately so refreshing cannot undo an outcome.

In development, open `http://localhost:5173/?unlock-all` to test with everything unlocked without touching your saved profile or run.

## Balance

`npm run balance` runs a bot through the shared rules in `src/game/run.ts` to compare win rates, fight closeness, and build behavior across decks and Omens.

### Useful flags

- `--runs=N`, `--decks=...`, `--omens=...`, `--paired`: scope and seed-pair runs for clean A/B checks.
- `--only=first` or `--only=unlocked`: just the new player's run, or everything but it.
- `--mix`: the hands played, and the Curios carried to a win.
- `--ordered`: orders additive Curios before multiplicative ones (use this as the baseline plain bot).
- `--careful`: buys, sells, and orders Curios by simulating sample hands from its own deck.
- `--offers`: reports Curio take rate when affordable and presence in winning runs.
- `--decisions`: replays hands without the build to measure how often the build actually changed which cards were played.
- `--challenges`: each challenge beside the same deck played plainly. Name some with `--challenges=minimalist,all-in`.
- `--tension`, `--commit`, `--shape-first`, `--start=<id>`, `--reagents=off`, `--events=off`: diagnostic policies.

### Reading the numbers

The bot is for **relative comparisons**, not absolute player difficulty. It does not plan multi-turn discards, hold cards for future hands, or counter boss moves, so it undervalues economy, growth, and discard-driven Curios (use an AI player for those).

**Curio themes, December 28, 2026**. In 400 paired Vellum runs at Omen 0, the careful bot picked the same Act III cards as it would without a build 42% of the time, down from 50%. High Card, Pair and Two Pair fell from 68% to 60% of all plays. Wins rose from 82% to 86%. Act III one-hit normal fights rose from 51% to 56%, down from 65% in the initial rework after tuning Pyre Heart, Twin Fangs, Lead Weight and Astral Astrolabe. Twin Fangs still appeared in 43% of wins. Check that before making pairs stronger. The bot samples damage and rarely values deck edits or planned discards.

**Answering moves and the resistance floor, December 29, 2026 (Vellum, paired).** Freeze, Thirst and Heat now land through a phase break, and resistance keeps counting to 0.25x (it stopped at 0.5x). Measured apart and together, neither costs a run. Plain wins at Omen 0 went from 49% to 47% and at Omen V from 18% to 17% (1,000 seeds). Careful wins stayed at 86% (300 seeds). The share of moves that acted rose only from 27% to 28% for the careful bot, since most moves are the common ones, which a break still puts off once. If boss moves still feel easy to ignore, look at those next. The bot doesn't play around moves, so it can't say whether anyone changes a hand for these.

**Current baseline, December 30, 2026** (400 paired seeds per row, ordered bot; each rate is good to about 5 points either way). It includes build starts on the first shelves, the new Twin Fangs, abilities for four families, one trait for everyone, and stages from Omen II.

| Vellum Deck at Omen | 0 | I | II | III | IV | V | VI |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Wins | 44% | 36% | 30% | 28% | 27% | 19% | 22% |
| Runs ended by the first boss | 11% | 19% | 20% | 26% | 26% | 32% | 31% |

| Deck at Omen 0 | Marginalia | Porcelain | Iron | Vellum | Nacre | Lodestone | Reliquary |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Wins | 48% | 47% | 44% | 44% | 43% | 41% | 38% |

- A first run wins 63%.
- **Omens III, IV and VI barely move the bot.** Guttering Candle (I), Doubled Shadow (II) and Bitter Tide (V) each cost it a step. The bot doesn't plan around boss moves (IV) or being unable to sell a Curio (VI), so those may still matter to a person.
- No deck clearly leads. Reliquary is lowest, 6 points behind Vellum, which is about as far as chance alone could put it.

**Curios without rarity, December 29, 2026** (same seeds and bot before and after). Careful Vellum wins at Omen 0 went from 84% to 82% (800 seeds). In Act III the same cards as with no build fell from 42% to 39%, and High Card, Pair and Two Pair from 60% to 56% of plays. Twin Fangs fell from 36% to 23% of careful wins, and Lead Weight now leads at 30%. On the ordered bot (1,000 seeds) Vellum went from 49% to 52%, Reliquary from 40% to 44%, and no deck passed Vellum by more than 1 point. Fully equal offers measured about the same (83% against 84% careful, 1,200 seeds), so the early odds on dear Curios are a precaution, not a proven need.

**Challenges, December 30, 2026** (`--challenges`, 200 paired seeds, ordered bot; everything unlocked, then nothing). Shifting Table 57% and 63%, Minimalist 58% and 58%, Alchemist's Gambit 56% and 62%, against 49% to 54% and 67% to 78% on the same decks played plainly. The Gambit had been 87% and 94%, and Minimalist 77% and 79%, both easier than an ordinary run. Letting the Gambit hold only the Mortar, with no free reagents or gold, and giving Minimalist 2 plays, fixed both. All In was 86% and 82%. Dropping its extra gold alone only reached 83% and 78%, since the Mark's growth was what won. The Mark then changed to grow ×0.5 on a **Final Play** win, so that it works in any run. All In no longer needed extra health: another trait on every opponent, bosses included, wins **48% and 56%** (400 seeds, against 55% and 76% for Vellum played plainly). The bot never holds a winning hand back, so a person should do better with the Mark than it does. Starting an ordinary Vellum run with the Mark wins 63% against 55% without, where Runic Compass wins 54% and Elemental Chalice 57%. If every win counted it would be 91%, so if players stall through easy fights to grow it, count only an act's second fight and boss. Taking Carving Knife out of the starting Curios moved a first run from 71% to 77% (800 seeds), and the bot plays the Knife badly.

**Beatable Armored bosses, December 30, 2026** (400 paired seeds, plain bot; everything unlocked, then nothing). Two hits capped at 40% could not beat an Armored boss in Minimalist, and the bot lost about half those fights. A 50% cap, the lowest that two hits can beat, took Minimalist from 53% and 56% to **63% and 67%**, against 54% and 77% for Vellum played plainly. If Minimalist should be harder, change something other than this cap. All In did not move (47% and 46% to 48% and 45%) when its extra trait began to follow the same limits.

**Omen rewards, December 30, 2026** (Vellum, Omen 0, 1,600 paired seeds, ordered bot). Wins were 52% before and 54% after, and 53% with none of the four Omen Curios open. All are within chance, so holding them back costs a player without Omens almost nothing. The same change read 53% to 49% at 400 seeds, so don't act on a gap that size without more runs.

**Forge Golem family abilities, December 30, 2026** (400 paired seeds, plain bot, everything unlocked). The seven decks averaged 49.9% before and 51.1% after at Omen 0, and 20.6% and 20.1% at Omen V. No deck moved beyond chance. The bot frees cards only by luck, since it doesn't plan around fire, webs or cages, so this shows the abilities are safe and says nothing about whether they are interesting. One family is a seventh of the fights, so measure again as others follow.

**Frostwarden family abilities, December 30, 2026** (the same 400 seeds and bot). The averages were 51.1% before and 50.0% after at Omen 0, and 20.1% and 20.4% at Omen V, both within chance. The bot doesn't lay out its hand against the ice or plan around the duel, the tentacles or the gale, so a player who does should fare a little better.

**Abilities in first runs, December 30, 2026** (400 paired seeds, Vellum, nothing unlocked). Abilities no longer wait for traits, and their enemies have 2 stages from Act II. The plain bot won 76% before and 74% after, the careful bot 98% and 97%. Act III's first enemy fell to one hit 27% of the time instead of 42% (careful 35% instead of 50%). Runs with everything unlocked play exactly as before.

**Blight Treant family abilities, December 30, 2026** (the same 400 seeds and bot). The averages went from 50.0% to 47.7% at Omen 0 and from 20.4% to 19.7% at Omen V. No unlocked deck pulled ahead of the Vellum Deck. The bot doesn't plan around the heron or the mushrooms, and can't guess at cards in the fog. First runs, which meet these enemies too, went from 74% to 69%.

**One trait at most, December 30, 2026** (400 paired seeds, plain bot). Second traits are gone, and Omen 2 gives everyone one instead. Nothing changed at Omen 0 or in first runs. Omen V went from 18.4% to 23.4% on average, because bosses there no longer have two. If later Omens should bite as hard as before, change an Omen, and don't bring second traits back.

**A trait for everyone, and stages at Omen II, December 30, 2026** (400 paired seeds, ordered bot, Vellum). Once second traits were gone, Omen II only gave a trait to the few enemies without one, and cost the bot nothing (36% at both I and II). Now every enemy has a trait in ordinary runs, and Omen II gives every normal enemy 2 stages.

- The extra traits cost almost nothing at Omen 0: 45% before, 44% after. The seven decks averaged 46% and 44%. First runs didn't change.
- Omen II went from 36% to 30%. In Act I, normal fights won in one hand went from about a third to none, and first fights won on the last play from 10% to 22%.
- All In takes the same stages in place of its trait, since every run has that now. It wins **58%** with everything unlocked and 58% with nothing, level with the other challenges.
- A boss that repeated its own move every turn was tried for Omen II instead. The bot won 38%, so it added nothing.
- The bot can't say whether two-hand opening fights feel tense or slow. That is for the owner.

**Blood Countess family abilities, December 30, 2026** (the same seeds and bot). The averages went from 45.6% to 47.0% at Omen 0 and from 23.4% to 23.0% at Omen V, both within chance, and first runs from 63% to 62%. The bot doesn't count the Knight's second life or keep a couple together.

**Starts on the first shelves, December 30, 2026** (Vellum, Omen 0, 400 paired seeds, before and after). Act I shelves now hold starts of two builds until the player owns part of one, Vessel of Ashes became the Glass start, and Lead Weight asks for five scoring cards instead of five played.

| | Before | After |
| --- | ---: | ---: |
| Careful wins | 82% | 82% |
| Same cards as with no build, Acts I, II and III (careful) | 83%, 51%, 40% | 81%, 47%, 36% |
| Lead Weight taken when within reach | 94% | 51% |
| Twin Fangs in careful wins | 26% | 35% |
| Plain wins, everything unlocked | 53% | 49% |
| Plain wins, first run | 72% | 63% |

- The plain bot buys the dearest thing whether or not it suits, so a shelf of build starts serves it worse. A careful bot's first run went from 97% to 90%, measured with an earlier Vessel.
- Twin Fangs passed the 30% target. It is the only start for its build, so it is offered more often. It was changed next, below.
- The careful bot judges a Curio on shuffled hands, not on a dealt fight, so it can't see what Vessel does and takes it 2% of the time. Runs that open with it win 47% on the plain bot, about the same as an ordinary run. Two earlier versions, turning the highest or lowest scoring card of the first Play, won 33% and 36%, and hurt a player who bought them.
- No deck passed Vellum by more than chance.
- A fresh AI player opened with Vessel, described it correctly before buying, and twice passed up a higher hand (a pair of Aces, then two pair) to score its Crystal.

**Twin Fangs asks for two Pairs, December 30, 2026** (the same 400 seeds). It gave +4 Mult for each Pair, which any hand could use. It now gives +12 for scoring two.

| | +4 each Pair | +12 for two Pairs | ×2.5 for two Pairs | ×3 for three of a rank |
| --- | ---: | ---: | ---: | ---: |
| Taken when within reach | 80% | 75% | 69% | 39% |
| In careful wins | 35% | 20% | 17% | 10% |
| Careful wins | 82% | 79% | 76% | 74% |

With +12, plain wins went from 49% to 44% with everything unlocked and from 63% to 60% on a first run. A plain run that opens with it wins 63%, down from 74%, still above an ordinary run. High Card, Pair and Two Pair fell from 61% to 59% of plays. Frostbite Prism now leads careful wins at 28%. Decks stayed level at 400 runs each: Vellum 44%, Lodestone 43%, Nacre 45%, Reliquary 45%. A fresh AI player predicted it correctly both times, and doubted only whether a Full House counts, so the rule now says “Hands with 2 Pairs”.

**Key lessons from tuning (keep these in mind before changing numbers):**
- **Don't solve strong builds by inflating Act III health.** Higher late health punishes plain play hard while leaving careful multiplier stacks untouched. Tune how multipliers stack and let Omens carry skilled-player difficulty.
- **Keep runs at 3 acts.** Prototyping a 4th act tanked plain win rates (to 17%) without making builds change card choices any more than 3 acts already do.
- **Curio choice drives win rate more than anything else.** Watch `--offers` and `--decisions` so builds pull players toward different hands rather than rewarding generic play.
- **Watch trailing decks.** When one falls behind Vellum, check whether that reflects bot blind spots or real friction before buffing it.

Next: use [the playtest guide](Playtest.md) whenever a change affects readability (AI player) or feel (owner).
