# Runs, decks, and progression

**Every run should feel different from the first deal. Unlocks add choices, never raw power.**

This guide defines how Curiosa structures a run, scales difficulty, and gates progression. Exact tables and numbers live in `src/game/` (`run.ts` and the `runState.ts`, `runCombat.ts` and `runShop.ts` behind it, `rules.ts`, `enemies.ts`, `traits.ts`, `threats.ts`, `decks.ts`, `events.ts`, `progress.ts`) and are verified by `npm test`. Don't duplicate full item tables here; document the rules and invariants that govern them.

Read [Interaction Design](InteractionDesign.md) before changing any player-facing screen described here.

## Run structure

A standard run has **three acts** (9 fights, roughly 25 to 35 minutes): two normal enemies and one boss per act, with a shop after every fight except the final boss. There is no third kind of enemy: the second fight is tougher for its place in the act, whoever stands in it.

- **No repeats:** Draw 3 bosses from `src/game/enemies.ts` without replacement, then 2 normals from each boss's [family](Enemies.md#boss-families).
- **Scaling:** Act I is beatable with a starter deck and a few Curios; Act III requires a real build. Base Act I health is 140 (first fight), 350 (second), and 600 (boss), scaling across acts by 1x, 3x, and 7x (with extra act II/III bumps for the first two fights, rounded to 10; see `enemies.ts`).
- **Economy:** Runs start with no gold: [the first Curio](#the-first-curio) is the start, and the first fight pays for the first shop. Act I bounties are $5 / $7 / $10 and rise by $1 per act. Every fight grants 4 plays (3 discards for normals, 2 for bosses). Unused plays pay $1 each, plus **$1 interest per $5 held** (up to $4). Bottomless Purse adds another $1 per $5 outside that cap.
- **Secret hands:** A Flush House or Flush Five shares its ordinary hand's Tome level so studied levels are never wasted. They have no Tomes of their own and are named only once played: the first time, the name turns over a letter at a time before the count.

### Phases, stages, and threats

Health alone makes fights feel identical. Three layers force the player to adapt:

- **Stages and phases:** The player only ever sees one word for breaking either, **Stagger**, because “stage” and “phase” describe our rules and not what happens to the opponent. Every opponent has 3, except a run's first enemy, which has 2. A normal enemy's are notches on one bar, and a boss's are separate health bars that flip into an awakened phase on break. Three quarters of the damage left over from the hand that breaks one carries into the next, which always keeps at least a tenth of itself, so one hand breaks one stage (`healthAfter` in `threats.ts`). **The exception is a build's reward:** a hand worth three times a normal enemy's whole health (`OVERWHELMS`) fells it at once, until Omen II and in All In. All of it was lost until December 30, 2026, and against Act III bosses that wasted 61% of a careful bot's damage. Breaking one also swaps resistance, grants +1 Discard, and costs the play that broke it. Armored enemies skip stages/phases since their trait already caps hits.
- **Threats (`threats.ts`):** Opponents telegraph their next move (take a marked card, steal $2, take a discard; bosses can also silence a Curio). Breaking a stage cancels a normal enemy's threat permanently, but **only delays a boss's threat once** (its hold tightens and it lands after the next play even if that breaks another phase). From Omen IV a broken phase doesn't delay it at all. **From Act II a boss answers every broken phase with its signature move**, announced as it turns over, and no later break puts that one off (`FURY_ACT`). **In Act III nothing is put off, and the last fifth of a stage holds** while the opponent's move still has a card to take (`standsGround`, `GRIT`). Playing that card, or the element that stops an ability, lets the stage fall. A boss there marks two cards, and discarding one only moves its eye to the next. This is what an opponent asks of a strong build, which breaks a stage with every hand and so never felt a move before December 31, 2026. It costs a Play at most once a stage, since nothing holds below that fifth, and nothing holds against the last Play. If there is nothing for the move to act on, it chooses another as usual. Heals cannot be delayed onto a fresh phase, so the boss picks another move. **Moves the player's own hand sets off always land** (Freeze, Thirst and Heat), because a hand strong enough to break a phase used to cancel the only penalty for playing it. Thirst can't heal a fresh phase, so on a break it discards the Held Face cards. Nothing threatens before the final play. An act's first enemy only threatens once (before play 1), from Act III onward. Enemies with [an ability of their own](Enemies.md#abilities) use that instead, in any act and from the first run on.
- **Boss signature moves:** Each of the seven bosses opens with its own signature threat and returns to it every other turn (e.g., Stone Titan petrifies a held card, Blight Treant roots the lowest card, Forge Golem overheats a Curio, Blood Countess heals off held Face cards, Frostwarden discards matching held elements, Iron Bear mauls a repeated rank, Seraph strips a treatment). Every signature move must pressure one build, spare another, and have an in-hand answer.

### The first Curio

Before the first fight the shopkeeper opens three drawers and says **The First One Is Free** (`OpeningRoom.tsx`). The player keeps one Curio and the others go back. A shop gives the first away because whoever carries one comes back for more, and the same drawers and keeper are met again after the fight.

- The three each start a different build (`OPENERS` in `data.ts`), and every player has all of them, so no unlock makes the opening stronger. The player is never told that these start builds.
- Three starts are left out (`NEVER_FREE`). Opened with, Glacial Prism, Gilded Tray and Twin Fangs win far more than the rest and would be the answer every time. They still turn up in shops.
- The Reliquary Deck keeps two. A challenge lends its own Curio and skips this. So does a player's first run, which teaches the hands before anything changes them.
- The offer comes from the run's seed and never changes who is met. It is saved, so leaving and returning finds the same three (`run.opening`).

### Between fights: shops, choices, and rewards

- **Ordinary shop:** Holds up to 6 goods: 3 Curios, 2 reagents and 1 Tome, and a crate after a boss. The second Tome and a boss shop's third reagent were cut on December 31, 2026 because the shelf was crowded. Charters, small permanent upgrades sold one per act, were cut on December 30, 2026: they crowded the shelf, and none asked for a different hand. A saved run gets the price of each back. `BUILDS` in `data.ts` says which Curios start each build and which follow. In Act I, until the player owns one from any build, a shelf holds starts of two different builds and one open place. Once a build is under way, the shelf holds at least one Curio that goes with it. The player is never told either rule. A Curio that only acts on a certain kind of card, such as Dragon in Amber on Fossils or Pincushion on pins, isn't offered until the deck holds one (`hasUseFor` in `data.ts`). Roughly 1 in 12 shelf Curios carries a **finish** (Lustrous +20 Power, Radiant +4 Mult, or Weightless for 0 slots) at +$2 to $3. The finish leads the Curio's name (Lustrous Red Thread) and shows only in its picture: see [the interaction guide](InteractionDesign.md#shop-routes-and-rewards).
- **Second thoughts:** Anything bought in a shop sells back for what it cost until a reroll or the next fight, then for half. Deals can also be undone, last first, until something new is revealed. Undo is kept only while the shop stays open, so a refresh ends it. The full price survives a refresh.
- **Sealed crates:** Awarded by Act I/II bosses (in their shop) once the Apothecary or Tomes open. Crates are never sold; opening one offers 3 Curios, reagents, or Tomes, and the player keeps one. Its Curios are drawn as if for the next act and more often carry a finish.
- **Trophies:** Once the Apothecary is open, winning an act's second fight offers 3 free deck changes before the shop (wider-target reagent effects applied to up to 7 laid-out cards). Trophies do not count as reagents used.
- **Next fight:** Leaving a shop leads straight to the next opponent in the lineup. The owner removed the choice between two opponents, and skipping a fight, in December 2026. Raised stakes went with it.
- **Meetings (`events.ts`):** Bargain encounters appear after Act I/II bosses (run-bending deals like the Furnace or Pale Tailor) and after 40% of other fights once the Apothecary opens, skipping trophy screens. Every bargain has a real cost, states its full terms (unless randomness is the point), can be declined, and never repeats while unseen events remain. The text is only what a choice costs and does, and then what changed, with no story. A choice the player can't take isn't shown, and nobody appears with nothing to offer.

## Boss traits

Each boss has one trait of its own (`src/game/traits.ts`), in every run from the first. A normal enemy has none: it has one ability, one Weakness and one resistance. Every opponent had a trait until December 30, 2026, when the owner cut them, because an ability and a trait together were two things to learn about someone met once. Seven traits that no boss used went with them. The Shifting Table challenge still gives everyone Shifting, since that is its rule.

Design rules for traits:

- **Visible on the table:** A trait shows through what it does to the table and during scoring (suppressed badges, heal numbers). Its name and rule open with a tap or hover on the boss. Never hide a trait's effect in a log.
- **Always winnable:** Armored caps a hit at 40% of health. Minimalist has 2 plays, so its Armored bosses cap at 50%.
- **Ask a specific question:** Prefer traits that force different hands or card order (Shifting, Embrace, Rockslide) over flat stat walls.

### Curios have no rarity

A Curio has a price and a rule, and nothing ranks it. Don't bring back tiers, a colored word or a “better” pool under another name. What tiers once did is now done by:

- **Offers** (`pickRandomShopRelics` in `data.ts`): any unlocked Curio is as likely as another, except that those at $7 or more turn up less often in acts I and II, when the purse can rarely reach them. A crate is packed as if for the next act.
- **[The first Curio](#the-first-curio)** (`OPENERS` in `data.ts`): a short set that every player has and that works from the first hand.
- **The Old Collector** (`events.ts`): takes a named Curio for a random one that is always Lustrous or Radiant. The other offer adds a finish to the Curio you have, for $5.

## Decks

A deck is a 52-card starting set plus **one defining rule** (`src/game/decks.ts`). Every deck rule must fit in one or two sentences on the New Run screen, and deck backs must never use gold (it marks value only).

| Deck | Core rule | Unlock |
| --- | --- | --- |
| **Vellum** | Standard 52 cards (the balance baseline). | Starter |
| **Lodestone** | 18 cards share one random element per run. | Win a run |
| **Reliquary** | Keeps two of the first three Curios instead of one; 4 Curio slots, 1 fewer shop offer. | Win at Omen VI |
| **Marginalia** | Tomes cost $2 less, shops offer a 3rd Tome; Curios cost $1 more. | Win at Omen III |
| **Nacre** | Card elements redraw each fight unless fixed by Salts. | Win the Shifting Table challenge |
| **Iron** | 3 plays per fight; every hand starts with ×1.5 Mult (rounded up, shown in starting Mult). | Beat a boss with 2 plays to spare, after 4 finished runs |
| **Porcelain** | 3 satchel slots, reagents -$1, shops offer a specimen; Curios +$1. | Hold 14 treated or pinned cards in deck, after 9 finished runs |

New Run deals immediately until there is a second deck or an Omen to choose. After that it asks one thing per screen: which deck, with one word that opens the Omens on a screen of their own once there are any. An Omen not yet won names what its first win opens. Beginning sends the chosen deck to the table, where it deals the opening hand and goes up to its button. Keep challenges, seed entry and cosmetics off this screen.

**Curator Challenges** open after a first win or on reaching Act III. A challenge is met only on the thing its first win opens (`opens` in `challenges.ts`): picking that up in the Collection while it is still locked shows the rules and begins the run. Most lend what they open, so the player has used it before owning it.

| Challenge | Opens | Rule |
| --- | --- | --- |
| **Shifting Table** | Nacre Deck | Played on it. Every opponent swaps its weakness and resistance after each play |
| **Minimalist** | Carving Knife | 28 cards and 2 plays, which shows what a thin deck does |
| **All In** | Swallow Tattoo | No hand breaks through a normal enemy, with the Tattoo |
| **Alchemist's Gambit** | Alchemist's Mortar | The Mortar, and room for no other Curio |

Six others were cut on December 30, 2026. What they lent was already open, belonged to an Omen, or was part of a build in `BUILDS`, and a build should never wait on a whole run being won. Add a challenge only with something of its own to open.

## Difficulty levels

Difficulty levels are **Omens** (`src/game/rules.ts`). They stack cumulatively, progress globally (not per deck), and unlock one by one on victory. All active Omens apply from the start of the run.

1. **Guttering Candle:** From Act II, a boss holds 1 Discard until the last Play, then gives it back.
2. **Doubled Shadow:** A hand never staggers a normal enemy more than once, however strong it is.
3. **Turned Coin:** From Act II, a staggered boss resists the element that scored most in the hand that broke it. If that was its Weakness, it becomes weak to what it used to resist. One color carries a build only so far, and the player can choose what to break a phase with. Two gentler rules were tried first: a new Weakness at random, and one set to the element Held least. Neither cost a careful bot anything.
4. **Blood Moon:** From Act II, staggering a boss no longer delays its move.
5. **Bitter Tide:** From Act II, resisted cards subtract 0.5x instead of 0.25x, and a hand can fall to 0.25x instead of 0.5x.
6. **Iron Binding:** Some shop Curios are Bound and cannot be sold.

**What each Omen opens.** The first win at an Omen opens one thing that answers the rule just beaten, and nothing else opens it. This is why a player would pick one. Rework this list with existing content, never with bonuses or cosmetics.

| Omen | Opens | Why |
| --- | --- | --- |
| I | Marginalia Deck | Higher hand levels make the hand you hold worth playing when Discards run short |
| II | Enchanted Mirror | It doubles the Curio beside it |
| III | Weather Vane | One Pure Discard makes it Weak again to the color it has hardened against |
| IV | Wind-Up Tree | Nothing puts a boss's move off now, so the last Discard buys a Play |
| V | Void Prism | Resisted cards cost more now, so each one feeds something |
| VI | Reliquary Deck | Four Curios at most, so each is a commitment |

None of the four Curios belongs to a build in `BUILDS`, so every build can be finished before Omens open.

**Difficulty belongs in Acts II and III.** Until December 30, 2026 the Candle also held in Act I and Omen III raised every Curio's price by $1. Both hurt most before there was a build, so higher Omens mostly ended runs early. Prefer a rule about how a later boss behaves over one that adds health or takes money.

**An Omen should add more close fights than losses.** The owner asked for this on January 1, 2027. Prefer a rule that stops a blowout or holds something back until the last Play over one that only takes something away. Watch early losses as well as the win rate.

## Progression and the Collection

### The no-power rule

**Nothing earned between runs may improve a number in the player's favor.** Unlocks only widen the pool of options or add new ways to play. Every unlockable Curio must be a sidegrade: stronger in its niche, never strictly better than a starter. Every unlocked deck should perform roughly in line with the Vellum Deck.

### Mechanic unlocks

Secondary systems unlock one per run so early runs stay clean and readable. Never unlock two major systems on the same run end, and never gate the core combat loop.

1. **First runs:** Plays, discards, elemental affinities, Curios, and enemies' own abilities.
2. **An act's second fight won:** Apothecary (reagents and trophies).
3. **First boss defeated:** Tomes in the shop.
4. **First win:** Lodestone Deck and Omens.

A newly opened shop shelf introduces itself once in that shop and again on the run summary.

### Tables

Green Felt keeps the original act colors. Tables are cosmetic. The profile keeps the active table and every table found, so a deed can be made harder without taking a table back. Profiles from before December 30, 2026 worked their tables out from easier deeds, and keep all that those had earned (`once` in `TABLES`). A new deed must include the old one. A new table appears at run end alongside other unlocks. Sandbox choices stay separate.

### How much a run finds

**A run should find 3 to 5 things on average.** Few runs should find nothing, and almost none 10 or more. There are about 70 things in all, tables and Omens included, which is enough for some 15 runs. Before December 30, 2026 a first run found over 20, and by the eighth run a third found nothing.

- **Every deed has its turn** (`TURNS` in `progress.ts`). Two or three open with each finished run, and playing one before then doesn't count. A locked piece in the Collection says how many more finished runs until it can be found, and its deed from then on. A run left or started over doesn't count.
- **A turn, not a queue.** Holding back finds for later runs would even the numbers out too, but a player would do the deed and get nothing for it. What a run finds should come from that run.
- **Systems, Omens, challenges and the decks and Curios they open have no turn.** A win already spaces them.
- **Order:** the Curios that follow a build come in the first seven turns. A deed that needs a reagent comes after that reagent.
- **Something for a lost run:** the first table asks only for one enemy beaten, and others count enemies met and runs finished.
- **Measure it** with [the balance report](#balance) and `--career=20 --paired --ordered`, and again with `--slips=0.5` for a player who loses four runs in five. `--finds` says which run each thing usually turns up in.

### Curio unlocks

New players start with **27 of 63 Curios**, including both starts of every build (Ward Breaker comes with the same win that opens the Apothecary). The remaining Curios and 8 reagents unlock through specific deeds defined in `src/game/progress.ts`.

Design rules for unlock conditions:

- **Teach the item:** Apart from the Omen rewards, each condition requires the play pattern that the unlocked Curio or reagent rewards, so the player already understands it when it shows up in a shop.
- **Ask for something meant:** A deed that nearly every first run does by accident teaches nothing, and buries the end of that run in finds. Ask for the version a player has to choose, such as two Gilded cards in a hand or a boss beaten with $1.
- **Reward losses too:** Keep other milestones reachable in lost runs so a failed run still feels productive.
- **Challenges:** A challenge is named on the locked item it opens.
- **Announce at run end:** Never interrupt combat for an unlock. The end of the run deals out everything it found. In the Collection it is then simply one of the things found: there is no mark for new.
- **Record mastery without power:** The Collection says the highest Omen each Curio has won against. Locked items keep their places in gray and say what earns them when picked up.

### The end of a run, seeds and saves

- **A win ends the run.** Beating Act III is the end, and New Run is the next thing to do. Players could once go on to Act IV and beyond. That was removed on December 30, 2026: of 150 bot runs that always played on, about half beat Act III and 3% got through Act VI, so nearly every win became a loss. Omens carry difficulty for players who want more. Runs saved while playing on can still be finished, which is why `endless` and `createEndlessAct` remain.
- **Seeds:** Every run has a seed that determines deals, shops, and Lodestone's element (threats, meetings and crates draw from independent streams so choices don't scramble deals). Pause Restart and holding `R` both replay the exact seed, deck, Omen and challenge.
- **No Daily Deal:** A fixed deal for each date was cut on December 30, 2026. With no one to compare it with, it was New Run with the choices taken away, and it needed its own save, catalogue and records. One left unfinished becomes the player's run once they have no other.
- **Separate save slots:** The player's own run (`Continue`) and Sandbox keep separate storage keys. Every committed play or reagent saves immediately so refreshing cannot undo an outcome.

In development, open `http://localhost:5173/?unlock-all` to test with everything unlocked without touching your saved profile or run.

## Balance

`npm run balance` runs a bot through the shared rules in `src/game/run.ts` to compare win rates, fight closeness, and build behavior across decks and Omens. Reports play on GitHub, with any of these flags: `gh workflow run balance.yml --ref <branch> -f args='--paired'`. A Mac of the owner's plays at most 30 runs a row.

### Useful flags

- `--runs=N`, `--decks=...`, `--omens=...`, `--paired`: scope and seed-pair runs for clean A/B checks.
- `--only=first` or `--only=unlocked`: just the new player's run, or everything but it.
- `--mix`: the hands played, and the Curios carried to a win.
- `--ordered`: orders additive Curios before multiplicative ones (use this as the baseline plain bot).
- `--careful`: buys, sells, and orders Curios by simulating sample hands from its own deck.
- `--offers`: reports Curio take rate when affordable and presence in winning runs.
- `--decisions`: replays hands without the build to measure how often the build actually changed which cards were played.
- Every `--paired` report also says how often an Act III opponent's move would have caught the best hand, how often it changed the hand played, and how often a stage held. An opponent that changes nothing asks nothing.
- `--challenges`: each challenge beside the same deck played plainly. Name some with `--challenges=minimalist,all-in`.
- `--career=N`: how many things each of a player's first N runs finds. `--finds` lists when each is found.
- `--slips=0.5`: misses the best hand that often, to stand in for a weaker player.
- `--tension`, `--commit`, `--shape-first`, `--start=<id>`, `--reagents=off`, `--events=off`, `--opening=off`: diagnostic policies.

### Reading the numbers

The bot is for **relative comparisons**, not absolute player difficulty. It does not plan multi-turn discards, hold cards for future hands, or counter boss moves, so it undervalues economy, growth, and discard-driven Curios (use an AI player for those).

**Since January 1, 2027** every fight has stages and the Omens were reworked: [the balance notes](BalanceNotes.md) hold the current numbers by Omen. At Omen 0 the ordered bot wins as often as before (50% in 1,200 runs). Omens I to VI now read 45%, 46%, 43%, 43%, 33% and 36%.

**Older baseline, December 30, 2026** (400 paired seeds per row, ordered bot; each rate is good to about 5 points either way). It includes abilities for all seven families, traits on bosses only, damage that carries past a phase, the Omens as listed above, and [the first Curio](#the-first-curio), which this bot takes without looking at it. The Curios reworked on December 31 came after it and raised this bot's wins by about 6 points at Omen 0. The enemy reworks of the same day raised them by about 5 more: see [the balance notes](BalanceNotes.md).

| Vellum Deck at Omen | 0 | I | II | III | IV | V | VI |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Wins | 52% | 45% | 45% | 43% | 33% | 27% | 30% |
| Runs ended by the first boss | 7% | 7% | 8% | 8% | 8% | 12% | 13% |

| Deck at Omen 0 | Lodestone | Porcelain | Marginalia | Vellum | Iron | Nacre | Reliquary |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Wins | 57% | 56% | 54% | 52% | 52% | 49% | 41% |

- A first run wins 49%. It has no first Curio to choose.
- **Omens II, III and VI barely move the bot.** Guttering Candle (I) and Bitter Tide (V) each cost it a step, and Blood Moon (IV) the largest. The bot doesn't choose what to break a phase with (III), so that one may matter more, or less, to a person.
- No deck clearly leads. Reliquary is lowest, 11 points behind Vellum: the plain bot takes its two Curios unseen and then has one slot and one offer fewer.

What each change did to these numbers is in [the balance notes](BalanceNotes.md). Look there before trying something that may have been measured already, and add an entry when a result would change a later decision.

**Key lessons from tuning (keep these in mind before changing numbers):**
- **Don't solve strong builds by inflating Act III health.** Higher late health punishes plain play hard while leaving careful multiplier stacks untouched. Tune how multipliers stack and let Omens carry skilled-player difficulty.
- **Keep runs at 3 acts.** Prototyping a 4th act tanked plain win rates (to 17%) without making builds change card choices any more than 3 acts already do.
- **Curio choice drives win rate more than anything else.** Watch `--offers` and `--decisions` so builds pull players toward different hands rather than rewarding generic play.
- **Watch trailing decks.** When one falls behind Vellum, check whether that reflects bot blind spots or real friction before buffing it.

Next: use [the playtest guide](Playtest.md) whenever a change affects readability (AI player) or feel (owner).
