# Curiosa design review and rebuild plan

26 December 2026, reviewing `1f5f1e7`. The original critique and proposals below refer to that build. The implementation notes supersede the original art proposals.

**The strongest game here is a collector's poker duel. The weakest version is a menu of fantasy thumbnails that pays out bigger numbers.** Spend the next development cycle making the former unmistakable. Pause additions to the roster, shop and unlock pool until players can read a hand, remember an adversary and describe how they built their deck.

## Implementation pass

**Art direction decision.** Keep the original Google Flow illustrations. The visual standard is the [canonical prompt and full-bleed composition](Artwork.md#visual-style-and-google-flow-rules). The luminous disc, small stars and world inside an object are intentional. The earlier proposals for a new illustration style, neutral object grounds and replacement paintings are withdrawn. Do not paint a nameplate or reserve empty space below the scene. The game supplies its own label. This pass changes presentation and preserves the original source artwork, including all six Curios in the trial.

| Surface | What changed | Check that still needs a player |
| --- | --- | --- |
| Start and resume | Usable title before graphics rehearsal, interruptible warming, saved deck and opponent, Daily setup beside record. | On a real cold device, start immediately and after a pause. Time both the first deal and the first hit. |
| Learning and fights | Starting numbers have labels, extras fade before commitment, guide shows a spare Ace, and phone sorting names the result. The deck distinguishes held cards from spent cards. Chimeras keep the four pictures of their rank, joined by gold seams. Copper and brass pins have different shapes. | Do players understand the difference between spending a card and scoring it? Can they identify a pin and a crack without magnifying? |
| Threats and counting | Compact timing captions, a crossed-out interrupted move, an explicit discard reward with the Key exception, more time for the first Curio and fast stage breaks. | Check recognition of changed resistance, timing of the next attack and the order of an extended chain. |
| Shop and meetings | Trade comparison includes outgoing effects. Held goods can show the rival and payout. The forward button identifies the route. An open crate names the single choice. This Run shows interest and available payout details. The Library shows the level change, the Tailor the new capacity and the Furnace the losses. | Can a player explain a trade on a full shelf, a skipped shop and a permanent bargain? Short windows still require prioritizing the selected item over the forecast. |
| Setup and return | Rack shortcut where groups can slide, starting Curio rules and inherited costs, explicit zero Omens, stable Cabinet order and a jump to fresh or marked entries. The ending gives the health gap and last hand. New Ledger entries record the finishing hand. Victory makes the status of the win explicit. | Confirm discovery and voluntary replay. Observe a player entering Endless. |
| Fairness and saves | New Dailies share a versioned pool. Old saves retain their eligibility. Holding R and Pause Restart replay the same seed. Personal eligibility can change after an unlock. Pause identifies local or session-only storage. | Test physical inputs and screen reader focus through a full run. Check recovery when browser data is cleared. |

**Replayed example.** Compare the [original selection](DesignReviewImages/sel0.jpg) with the [new desktop](DesignReviewImages/pair1366start.jpg) and [phone](DesignReviewImages/pair390start.jpg) views. Prepared local saves reproduced the same eight cards. The three extras faded. The two Nines counted, the Goblin went from 140 to 82 and the new hand became playable. With one play left and health set to 63, the same selection produced [this five-health loss](DesignReviewImages/pair390lost.jpg). This tests presentation, not the frequency of close fights. A separate Treant test went from 301 to the 300 notch, stopped Brace and returned one discard. Reload during a count and after a purchase, both replay paths, blocked storage and touch selection through a sort were checked in local Chrome. Keyboard Curio reordering kept focus. Cancelling inspection returned focus to the offer. A victory survived reload and continued into Endless. Touch emulation reached Challenges and cleared Omen VI.

### Launch measurements

Local production build, headless Chrome on one Mac. For each viewport, ten fresh browser contexts and ten repeat navigations. Timing runs from navigation until a menu control is visible. Fresh contexts share the browser process and system graphics caches. A phone viewport does not model a physical phone or a mobile connection.

| Viewport | Fresh median / worst | Repeat median / worst | Cards visible, one fresh / repeat | First hit after Play, fresh / repeat |
| --- | --- | --- | --- | --- |
| 1366 × 768 | 70.5 / 190 ms | 49.5 / 60 ms | 793 / 650 ms | 2821 / 2813 ms |
| 390 × 844 | 70 / 82 ms | 48 / 67 ms | 299 / 663 ms | 2819 / 2821 ms |

The first context at each size entered New Run on both visits and played one card. The hit timing includes the deliberate teaching pauses. The old two-run 19–20 second observation used the blocking path. Neither measurement is a hosted performance guarantee.

**Open performance issue.** A first launch still has to build its graphics programs. On 27 December 2026, on a quiet M5 Mac, the warm game dropped 1 frame in 3,637. A new player's first launch (`npm run perf -- --cold --only=first`) did worse, and depended on how long they read the title. Each figure is one run, except that the last “after” is the range of five.

| Time on the title | Worst frame, before / after | Dropped, before / after |
| --- | --- | --- |
| 2.6 s | 883 / 983 ms | 140 / 138 |
| 3.2 s | 817 / 1017 ms | 148 / 195 |
| 5 s | 767 / 150 ms | 113 / 78 |
| 9 s | 700 / 100 to 216 ms | 84 / 8 to 29 |

The change plays the first fight before the sheet of samples and lets the rehearsal go on after the pointer moves. It costs a little to someone who presses in its first second, and does nothing for someone who presses at once (933 ms). Continuing a late boss at once on a cold machine reached 1800 ms. Closing that gap means fewer different effects in the first fight, or a short wait behind the cloth, which would give up the immediate title.

### Mechanical screening

Run `node scripts/balance.mjs --paired --runs=20 --omens=0,1,2,3,4,5,6` three times, plain, with `--ordered` and with `--careful`. These reuse the same 20 deal seeds and separately seeded bot samples in each cell. The totals below are wins across seven Omens, **140 attempts with repeated seeds** per column entry. They are useful for deciding what to test again. They cannot estimate player win rates.

| Bot | Vellum | Lodestone | Reliquary | Marginalia | Nacre | Iron | Porcelain |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Plain | 30 | 49 | 34 | 35 | 38 | 32 | 34 |
| Ordered | 32 | 51 | 33 | 38 | 39 | 36 | 39 |
| Careful | 87 | 103 | 84 | 91 | 97 | 91 | 91 |

Lodestone stood out. On 250 paired ordered runs per cell, Vellum and Lodestone won 44% and 53% at zero, 33% and 40% at II, and 19% and 21% at V. The difference narrowed with difficulty. Next separate matchups by resistance and attunement, replicate on fresh seeds and check careful play before changing an existing deck. No power, cost or health changes were made.

Use `node scripts/balance.mjs --paired --ordered --only=unlocked --decks=vellum --omens=0 --runs=120` for the route comparison. Change one policy at a time.

| Policy | Wins | Reading |
| --- | ---: | --- |
| Ordinary | 41% | Mean gold before the payout was 1.76. Mean interest was 0.07. This bot spends readily. |
| `--shape-first` | 38% | In 106 runs the bot bought a legal first-shop edit before Curios. A targeted card was present on 415 plays and scored on 214. This includes later changes to that same card. |
| `--raise` | 47% | Taking the raised route whenever offered deserves a separate reward comparison. |
| `--skip` | 51% | Passing every eligible fight also changes which threats and shops are seen. Review skip value with a human before changing rewards. |

These are policy comparisons. They do not isolate the value of one reagent or a particular enemy. The seeds match at entry. Choices can change subsequent random draws. The edit test buys from existing stock and never grants free power. The bank numbers do not test a deliberate saving strategy.

**Next decision.** Use the [observation sheet](Playtest.md#follow-up-after-the-first-unprompted-run) before commissioning new artwork, expanding music or changing progression. The full set of physical controls, device audio, voluntary replay, alternate boss poses, an Endless rival experiment and a complete balance retune remain outside this implementation pass.

## Three moments that explain the problem

1. **Before the first decision, the game spends the player's patience.** Two fresh headless Chrome sessions against the local production build took 19.0 and 20.0 seconds from navigation to a visible menu. About 8.16 MB transferred by then in each. This is a warning about the cold path, not a prediction for real devices. One run shared resources with layout checks.
2. **The first Pair makes an honest question hard to answer.** [I picked A, 9, 9, 7, 6](DesignReviewImages/sel0.jpg). All five rose together. Both the Ace and a Nine were Fire. Only the Nine counted toward weakness. [During the count](DesignReviewImages/hit03.jpg) the other three finally went dark. The Pair started at 5 × 2, became 23 × 2, received one 25% bonus and hit for 58. A player should have to judge whether to spend the Ace. They should know whether it contributes.
3. **The best story in the run got the smallest mark.** [I lost to the Goblin by five health with two discards left](DesignReviewImages/settle3.jpg). The game gave five statistics equal billing and drew the shortfall as a tiny red sliver. “Goblin survived with 5 health” is the line that would make me replay. Give it the space currently spent saying I ran out of plays.

## What looks mass-produced

![The late fight, with six Curios and a Pair selected](DesignReviewImages/1440x900-hand-chosen.jpg)

This is a judgment about the finished composition. It says nothing about how any asset was made.

- **Three illustrators seem to share one table without an art director.** The Vampire uses thick black contour, angular shadow and a restricted palette. The hand moves from finely painted foliage to faceted crystals to a whimsical mouse at a piano. The Curios alternate between a glossy product shot, a complete landscape and a purple light effect. Each picture asks to be a poster. At play size the eye gets detail everywhere and a hierarchy mostly supplied by image size.
- **The pictures often share a recipe more than a world.** Center an object, put a luminous disc behind it, add atmospheric depth and rim light. Look at Twin Fang and Lone Wolf together in the [shop](DesignReviewImages/1440x900-shop-two-opponents.jpg). Even the wolf offered for purchase and the wolf you can fight feel unrelated. The moon makes both sale items memorable in the same way. Their different jobs disappear.
- **The interface exposes the website underneath.** A very wide rounded notification over the Vampire's forehead, underlined traits, a segmented sort switch, a hamburger, little dark Bound labels and a raised yellow submit button all use familiar web conventions. Individually clear, collectively borrowed. On the [phone shop](DesignReviewImages/390x844-shop-two-opponents.jpg) the illustrated goods meet a flat diagram of a shipping crate and a certificate. That sudden drop in finish is especially costly near a paid mystery choice.
- **Everything floats at about the same depth.** The diagonal weave, center light and dark corners repeat across menus, fights and shops. Changing the cloth color helps orientation. It does little to distinguish a shop from a fight once the contents are removed. The [challenge view](DesignReviewImages/1440x900-challenge.jpg) exposes a huge vacant center between the explanation and the rack. Empty space earns its keep in combat because cards land there. Here it looks like a responsive page waiting for content.
- **The strongest original motif is saved for the end.** The compass back and [broken star](DesignReviewImages/settle3.jpg) belong together. The huge typeset title, four Aces and Queen primarily sell poker. Little connects that opening to collecting, mounting, breaking and cataloguing objects. The [Furnace](DesignReviewImages/390x844-someone-met-with-cards.jpg) has much better direction. One silhouette, one action, a limited palette and a cost visible in your own cards.

### Art direction to prototype

Make the player the keeper of a travelling specimen cabinet. Use the existing compass as the maker's mark. Keep Fraunces, Work Sans, cream paper, clean rank corners, generous felt and the four recognizable element shapes. Keep the deliciously odd piano mouse. Give that oddness a consistent drawing style.

| Surface | Direction | Reject the pass if |
| --- | --- | --- |
| Title and acts | Draw one custom wordmark with a compass cut into the letterforms. Let the title fan reveal one mounted card. Reuse a seam, a recognizably worn corner and a single light direction across rooms. Change an act's light and edge material along with its color. | The opening could advertise any poker app, or room scenery competes with the hand. |
| Opponents | Keep the inked silhouettes. Reserve the top strip for intent during composition. Give each boss a second authored pose or damage state at a stage break. Start with one. | A face sits behind text, or a stage change is visible only on a meter. |
| Playing cards | Make consecutive ranks within each element feel like plates from one natural history book. Set a fixed quiet corner for rank and sigil, common paper grain and shadow density. Let courts carry more detail than low ranks. | A player needs to read the illustration to identify a card, or art becomes identical recolors. |
| Curios and goods | Draw owned objects at a consistent angle against restrained grounds. Give each a distinctive outside contour. Reserve strong light for an actual trigger. Paint the crate and print the Charter in the same materials. | A 44 px silhouette test confuses two objects often carried together, or rarity reads as permanent activation. |
| Controls | Keep clear text and generous hit areas. Replace the thick yellow bevel with a pressed brass action surface, the threat pill with a compact caption set into the portrait edge, and the mixed selection borders with one ink keyline. | Removing decoration makes a control harder to find, a disabled state ambiguous, or focus indistinguishable from selection. |

Review **one whole screenshot** before commissioning batches. Compare at native phone size, at desktop size, in grayscale and with the title cropped off. Ask which pieces seem to come from another game. Correct outlines, lighting and crops before adding animation. No global sepia wash, decorative frames around everything, particle layer or fake handwriting for rules.

## Review by player decision

P0 risks losing trust or blocking the first meaningful choice. P1 affects repeated play or the game's identity. P2 deepens a working system. Each entry pairs the problem with the first change worth testing.

### Arriving and learning

| Priority and surface | Where it loses the player | First change |
| --- | --- | --- |
| P0 Launch and return | [Launch](../src/components/Launch.tsx) can wait up to 12 seconds for art with the bar still at zero, then [rehearsal](../src/components/Rehearsal.tsx) stages later scenes before entry. The build-specific marker can make this recur. | Show a usable title after its assets load. Prioritize the saved scene or opening deal, warm its effects first, defer other rooms to idle time. Count actual fetch progress during any unavoidable wait. Check first-hand stalls as well as time to title. |
| P1 Menu and Continue | The lively fan is decorative. Continue's small act and fight note gives little recognition after a break. Daily's best-result note replaces its setup. | Put the saved deck back in the fan and name the current opponent or shop next to Continue. Keep today's deck and Omen available before replacing a save. Keep the safe confirmation. |
| P0 First hand | “Pick up to 5 cards” gives a limit without the goal. A 140 bar, Play 4 and Discard 3 assume knowledge of what expires. The hint disappears as soon as the player experiments. | Try “Beat the Goblin in 4 plays. Pick up to 5 cards.” Use actual names and limits. On first selection label the starting numbers and separate scoring cards from extras. Let the first discard teach redraw by visibly retaining the other cards. Retire each cue when demonstrated. |
| P1 Guide and terminology | The illustrated Pair works. A player seeking the basic loop first meets a hand-ranking reference. Rules, Fights & Cards and inspection distribute critical exceptions. The guide's stage paragraph omits the extra discard shown in inspection. | Open Rules from a fresh title and the relevant reference during play. Use the same Pair with an extra off-rank Fire card in the figure. Use one shared stage explanation. Spell out Multiplier once, then use Mult consistently. |
| P1 Setup, decks and challenges | Deck backs have character. The combined horizontal rack hides later challenges on phones. Glass Menagerie names Glazier's Kiln without showing what it does. Royal Court also inherits Iron's rule. A player can start with only a partial mental model. | Give Decks and Challenges explicit rack headings that jump to each group. Use vacant space for the actual starting objects with inspectable rules and the inherited deck effect. Keep quick entry for a single choice. |
| P1 Omens | Six lit pictures resemble independent switches. Pressing the current highest steps down one. There is no equally obvious zero. Cumulative prose forces rereading. | Show a clear None position and one selected endpoint. Keep prior rules visible, emphasize the newly added restriction and say when it begins. Test going from VI to zero without help. |

### Playing a hand

| Priority and surface | Where it loses the player | First change |
| --- | --- | --- |
| P0 Selection and poker | Equal lift conflates spent cards with scoring cards. A player can infer the wrong elemental rule from a correct highlight. Hidden hands and unusual cards make that inference brittle. | Keep all spent cards raised. Echo the guide's faded extras with a lighter ink treatment on non-scoring art, preserving rank contrast. Drive this from the actual scoring IDs. Respect Fossils, Chimeras and effects that score extra cards. Never preview final damage, lethal outcomes, draw odds or undiscovered names. |
| P1 Sorting, dragging and deck inspection | The desktop Rank and Element control becomes an abstract shapes icon on phone. The two-row hand changes how to read order. The remaining-deck grid uses darkened cards for absences, hard to parse among naturally dark art. | Let the phone sort briefly name the resulting order. Preserve selected IDs and keyboard focus through sort. Give absent cards a consistent cutout and distinguish a card held now from one already spent on inspection. Retain rank and element counts. |
| P1 Count, impact and pace | The count is the game's strongest explanation. It also puts card pulses, Curio lifts, the changing equation and the hit in different places. Speeding through a long chain sacrifices the evidence needed to learn it. | Give one cause visual priority per beat. Keep the total's flight. Make the first trigger and the stage stop readable at fast speed, compress repeats. Under reduced motion use the same sequence of static emphasis. Offer the last resolved calculation on inspection if tests still show confusion. |
| P0 Threats, stages and traits | [“Next: braces”](DesignReviewImages/390x844-fight.jpg) does not tell me **which** play loses damage. It resolves after this play and reduces the following one. A narrow notch can make a big hit seem broken. Shifting plus a stage change makes resistance hard to track. A reorder hint competes for the same attention. | Try “After this play, braces” then “This play deals 25% less” while active. At a break, stop the hit at the notch, cross out the threat, turn the resistance sigil and pulse the returned discard in order. Show the final affinity once. Defer reorder coaching until a quiet hand. |
| P1 Enemy identity | The same generic threat vocabulary can make a Vampire and a construct feel interchangeable. Boss signatures arrive late for beginners. A darker room and recoil alone cannot carry nine fights. | Give one boss a recognizable anticipation pose and a signature response tied to its existing rule. Let a novice see its personality without adding traits. Test recall of the counterplay as well as the portrait. |
| P1 Curio order, counters and finishes | Desktop splits the trigger chain around the enemy. Phone puts Curios and carried reagents in one similar-looking row. “Drag Curios to reorder” teaches motion without explaining the stakes. A finish, focus and readiness all need distinct marks. | On first relevant drag show “Left to right. Add before multiplying.” Trace the crossing between groups once. Give bottles a distinct seat and finishes a permanent material edge. Keep changing counts on inspection. Provide an equivalent reorder action without dragging. |
| P1 Reagents, pins and treatments | In the specimen sheet, Etched drains color, Crystal and cracked Crystal can be close at small size, and brass versus copper asks a lot of a tiny pin. Chimera's four pictures add noise. Permanent edits are intimidating when replacement consequences are unclear. | Reserve separate corners for identity and pin. Give pin heads different cuts and cracks a broken edge. Use one illustration with a four-color register for Chimera. Before use, show the affected cards and name anything overwritten or destroyed. Test a pinned, cracked card in the actual phone hand. |

### Spending and choosing a route

![A full shop with two opponents](DesignReviewImages/1440x900-shop-two-opponents.jpg)

| Priority and surface | Where it loses the player | First change |
| --- | --- | --- |
| P1 Economy and bounty | Gold arrives quickly. A newcomer can miss the connection between saved plays, interest and the next purchase. Dollar signs, gold language and coin effects compete for the unit. | Keep the fast payout. On first interest earned, let the purse briefly name interest and spare plays separately. Make the purse inspectable for the cap and last payout. Choose one currency convention across shop, guide and bargains. |
| P0 Shop navigation | This example offers eleven goods, reroll, two opponents, a skip, a boss to study and inventory. The largest action leaves. Picking up merchandise replaces the very matchup detail needed to value it. On phone, two tiny portraits near Next Fight carry the route decision. | Keep goods still and one deliberate purchase. Retain a compact chosen opponent, threat-relevant traits and payout when inspecting. On phone let the portraits open comparison directly and name the route on the forward control. Keep the boss forecast distinct from the next fight. |
| P1 Buying, selling and trading | [This trade](DesignReviewImages/390x844-shop-a-Curio-to-trade.jpg) clearly says what I pay. I can see the outgoing name but lose its effect while comparing. Bound makes a mistaken swap particularly painful. | Use the existing selected trade row for the outgoing effect and current counter. Keep net cost and permanent restriction adjacent to confirmation. Test switching trade targets, changing one's mind and full shelves with no eligible sale. |
| P1 Tomes, Charters and specimens | A permanent run rule can be visually smaller than a single consumable. A newcomer must learn whether a purchase goes to a hand level, inventory, deck or the whole run. Shared secret levels add terminology. | Keep Tome before/after values and use count. On inspection lead with destination and duration, then the exact effect. Give a Charter the same seal in This Run. Label a specimen as an addition to the deck. Mention a shared hand only after discovery. |
| P1 Rerolls and crates | A sealed crate replaces the ordinary Curios with three similar-looking offers. Leave Them sounds harmless after spending $6. Reroll scope is hard to infer from the varied stock. | Leave the open lid behind the three choices and state “Take one” once. If leaving forfeits the purchase, say so at the action. On reroll focus, lift only stock that will change. Never hint at unseen results. |
| P1 Raised Stakes, skipping and boss planning | Identical portrait sizes and a thin selection edge hide the default. The first opponent's free reroll and the second's bonuses are paid later. Skip gives up both a fight and access to another shop. | Put extra health beside the harder opponent's pay, keep its full trait terms on selection, and name the chosen opponent on commit. Keep the existing explicit skip terms. Let the reward visibly change the hand level, shelf or satchel before the elite appears. |
| P2 Meetings | The Furnace sells its fiction beautifully. Repeated centered illustration, short paragraph and outlined choice rows can turn meetings into forms. A dimmed Sell Notes can look unavailable without explaining the missing level. | Give the Library a page that gains or loses a line, the Tailor an actual new seat and the Furnace its charred gaps. Explain a closed choice in its own space. Keep Walk On, exact costs and randomness explicit. |

### Finishing and coming back

| Priority and surface | Where it loses the player | First change |
| --- | --- | --- |
| P0 Defeat | The exact near miss disappears, and total damage across earlier fights cannot recover it. The ending artwork has more personality than the account of what happened. | Print remaining health and the final hand. Promote a relevant recorded detail such as two unused discards, without claiming it would have changed the result. Keep earned discoveries and immediate replay. |
| P1 Victory and Endless | The [winning fan](DesignReviewImages/390x844-victory.jpg) works. The unlock list competes with it and the gold New Run button outranks continuing. “Play on to Act IV” leaves the status of the win implicit. Endless risks becoming a repeated health check. | Say “Win recorded” beside continuation. Keep one personal achievement prominent and group the rest for inspection. In Endless mark the furthest act and a personal best. Test a recurring rival with a changed tell before adding more scaling. |
| P1 Cabinet, goals and Ledger | The [Curio shelf](DesignReviewImages/1440x900-cabinet-Curios.jpg) is dominated by blurred rectangles and clipped names. Locked deck backs can look like unloaded images. A full catalogue is a poor first reward for discovering one thing. | Land on the actual new find or chosen goal. Give unknowns deliberate stamped backs, keep positions stable and show full names on focus. Preserve seals as history. Let a Ledger entry bring back its decisive hand or build where recorded. Keep old records readable. |
| P1 Unlock cadence | Milestones can arrive in a burst while traitless runs postpone some of the game's distinctive resistance play. A Daily or challenge can then expose advanced rules all at once. | Teach the first new rule at its object even outside normal progression. In the summary separate a new way to play from more items in the pool. Keep every unlock a sidegrade and never interrupt a hand for a badge. |
| P0 Daily, seed sharing and replay | Same date, deck and Omen do not guarantee comparable shops. Replaying after an unlock can alter the pool. Pause Restart reuses the seed while holding R normally rolls another. Both are described as restarting. | Give Daily a fixed, versioned eligible pool independent of permanent unlocks. Keep progress awards separate. For personal seeds either preserve starting eligibility or describe exactly what repeats. Make Restart mean the same thing everywhere and label a fresh deal separately. |
| P1 Pause, This Run and saving | The unobtrusive act dots hide an important reference for persistent bargains. Save and Quit sounds durable even when progress lives in this browser. Backup, sandbox and reset share one utility page. | Give the act line a visible focus/press response and bring new lasting effects there. State the destination of a save. Separate destructive controls from backup and show what a restore replaces. Check reload during scoring, after a purchase, at victory and with storage unavailable. |
| P1 Input, options and accessibility | A control list in Options cannot teach a phone-only icon or controller focus in a sliding rack. Token contrast checks cannot guarantee legibility over painted cards. A small scaled table can pass overflow checks. | Show bindings only for the active input on focus. Exercise a complete purchase, reorder, inspect and cancel loop by touch, keyboard and controller. Verify focus returns, announced remaining plays, distinct selected and scoring states, and no outcome spoilers with a screen reader. Test enlarged type and contrast together on a short phone. |
| P2 Sound, motion and haptics | The [music hooks](../src/music.ts) exist but this checkout has no music tracks. The intended act and boss changes therefore rely on art, effects and ambience. If every small press gets similar emphasis, major hits lose contrast. | Mix one quiet table, one busy chain and one boss break on phone speakers and headphones. Reserve the strongest low impact and vibration for the hit. Test restrained original music against ambience alone before scoring every room. Respect mute, reduced motion and vibration settings. |

### Two reproducible trust problems

- **Daily Deal.** In [run.ts](../src/game/run.ts), pass the 26 December deal from `dailyDeal(new Date(2026, 11, 26))` to `startRun` with `dailyDate: deal.dateKey`, traits enabled and each profile's Curios. Call `openShop` with enemy health set to zero and the corresponding profile. Lodestone, Omen I, seed `DAILY-20261226` yielded `elemental-chalice, twin-fang-dagger, ember-signet` with the starter pool and `twin-prism, glacial-prism, twin-fang-dagger` with the complete pool. This isolates eligibility, bypassing the menu gate and combat. Test two eligible histories next, including Reliquary's starting Curio, rerolls, crates, reagents and event choices. Require equality after identical actions within a rules version.
- **Restart.** In [App.tsx](../src/App.tsx), compare `handleReplaySeed` with `quickRestartRef.current`. Outside Daily the latter supplies an undefined seed. Cover an entered seed, a challenge and Daily with both input paths. Do not change an existing saved run's rules during migration.

## The longer-term mechanical risk

There is plenty of content. The risk is that getting good collapses the number of interesting choices. [The latest recorded comparison](RunStructure.md#balance) after the secret-hand change reports careful-bot wins of 86%, 90% and 85% on Vellum, Lodestone and Nacre in 130 runs each. Earlier ordered-bot screens flagged Reliquary. These are different strategies and samples. They do not establish human difficulty, a current deck ranking or a tuning target.

1. **Ask whether a fight changes the hand.** Record by act and tier how often a player changes selection after reading a threat, saves a scoring card for a later stage, spends a discard to avoid resistance or moves a Curio. Stages can merely turn one oversized hit into several mandatory clicks. Compare a stage with an intelligible counterplay opportunity against the same fight with a simple cap.
2. **Make deck shaping compete with shopping for multipliers.** Compare a run offered an early targeted alteration with the same seed's ordinary shop. Measure how often the edited card is drawn, deliberately held, scored or used to make a rare hand. If it never matters, test access or timing before raising its bonus. Keep the surprise of secret hands and shared Tome investment.
3. **Test the cost of saving.** Interest and unused plays can reward an already strong opening twice. Track bank, skipped purchases, first meaningful buy and losses by early offer quality. Test a flatter first interest step only if saving consistently crowds out experimentation. Compare safe, raised and skipped routes separately.
4. **Preserve deck identities.** Vellum is the control. Check Lodestone's resistance matchup, Nacre's investment in fixed elements, Reliquary's reduced choice, Marginalia's Tome dependence, Iron's stage budget and Porcelain's satchel use. Look for Omens that remove options without creating a decision, especially permanent Bound restrictions. Screen paired seeds across all seven decks and Omens 0 through VI with plain, ordered and careful bots. Follow large differences with more seeds and human runs. Reject a clear unlocked advantage. Never infer enjoyment from bot wins.

## Delivery order and acceptance tests

These are proposed gates for small iterations. The player counts are practical playtest targets, not survey results.

| Order | Deliverable | How to decide whether to keep it |
| --- | --- | --- |
| 1. Repair trust | Separate small changes for cold launch, restart semantics and Daily eligibility. Instrument navigation, input-ready title, first deal and first hit. | Compare ten cold and ten warm starts per target device. Aim for a usable title within two seconds on the agreed reference connection. Publish the slowest and median, check cold frame drops with the existing perf script and reject a faster title that strands New Run. Daily and restart regression tests pass. |
| 2. Rebuild one first fight | Title, Goblin, one Fire Pair with a spare Fire Ace, one discard, one purchase and a five-health defeat. Produce the current and proposed versions at desktop and phone size with identical cards. | Give five new players the same deal without narration. At least four can point to the scoring cards, explain the weakness, name plays left and explain the loss. Nobody is shown predicted damage. Ask what they would try next. |
| 3. Prove the look under pressure | One late boss, one stage break, one full shop, six representative Curios, a Charter, crate, pinned card and one meeting. Apply the art direction to these together. | At a glance players find the threat and selected opponent. After resolution they can say what was prevented and what changed. At least four of five can compare a trade and identify the permanent cost before committing. Review unbranded screenshots for a common world. |
| 4. Prove a second run | Setup, inherited rules, Cabinet landing, a chosen goal, victory into Endless, Ledger and a repeat Daily. | Returning testers can find a challenge, lower an Omen to zero, locate yesterday's unlock and tell whether continuing risks their win. Observe a voluntary replay without prompting. |
| 5. Expand only the proven changes | Batch art by family, starting with the objects most often seen together. Run the paired mechanical experiments separately from cosmetic changes. | Compare full runs with the baseline for time waiting, misunderstood outcomes, deliberate build changes and middle-act decisions. Keep wins that survive phone, controller, reduced-motion and large-text checks. Remove cues that no longer teach anything. |

For implementation, keep shared rules in `src/game/run.ts`, presentation in the components and visual values in the existing tokens. Update [Interaction Design](InteractionDesign.md) and [Run Structure](RunStructure.md) alongside decisions. In particular the latter still describes borrowed event portraits and hidden upcoming normals despite dedicated event art and opponent choice. Run the repository's tests, color audit, build, layout including large text, relevant performance and balance checks, and real interaction passes before shipping game changes. Preserve existing profiles.

## Evidence and limits

I reviewed the design documents, game rules, UI and presentation code, sampled the development specimen sheet, played a fresh production fight with scripted mouse and keyboard input through discard, scoring, redraw and defeat, and inspected the production layout captures. The layout runner checked 93 states across 1440 × 900 and 390 × 844 with no reported faults. The played fight was 1366 × 768. Later scenes use prepared saves, including deliberately crowded inventories and artificial totals. The screenshots are review records, not balance evidence.

This was an expert critique. I did not observe new human players, play every seed or combination, run a new balance study, listen to a device mix, or verify a physical phone, gamepad, screen reader or packaged desktop build. Use [the playtest protocol](Playtest.md) to challenge the judgments, especially whether the opening teaches enough and whether players actually want another run.
