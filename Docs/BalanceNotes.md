# Balance notes

What past changes did to the bot's results. [The run design](RunStructure.md#balance) explains the bot, holds the current baseline and keeps the lessons drawn from these.

Each entry was measured on the rules of its day, so compare the two numbers inside an entry and not one entry with another. “Plain” and “ordered” are the bot without `--careful`.

**Closer fights, January 1, 2027** (everything unlocked, paired, `--tension`). The owner asked for fewer blowouts either way, except for a great build. The careful bot won 73% of normal fights with two or more Plays to spare. Now every enemy has 3 stages (a run's first has 2), three quarters of a hit's excess carries on instead of half, and a hand worth three times a normal enemy's health still fells it at once. Close means won on the last Play, or lost with under a quarter of its health to go.

| Omen 0, Vellum | Careful before | Careful after | Ordered before | Ordered after |
| --- | ---: | ---: | ---: | ---: |
| Wins | 90% | 87% | 53% | 48% |
| Normal fights won easily | 73% | 29% | 61% | 20% |
| Normal fights close | 5% | 13% | 12% | 24% |
| Bosses beaten easily | 22% | 4% | 16% | 2% |
| Bosses close | 18% | 21% | 28% | 36% |
| Bosses lost by far | 1% | 1% | 7% | 8% |

Before is 200 runs and after is 400. In 1,200 runs each, the ordered bot won 50% both times, Porcelain 54% then 55%, and Lodestone 53% then 55%.

- **Letting the excess break stage after stage changed nothing.** Hits are so large that 71 to 76% of normal fights stayed easy. What counts is how much a hand must be worth to break through.
- **No way through at all** left 10% easy for the careful bot, but took the reward from a great build. Three times full health keeps it.
- **Half carrying on, with 3 stages,** won 83% and 45%. Three quarters gave back most of that and lost little closeness.
- **A Discard on every last Play** added 1 to 4 points of wins and little else, so it became part of the first Omen instead.
- **15 or 25% more health at every Omen** made more fights close, but moved losses into Act I.

**Omens that add close fights, January 1, 2027** (Vellum, paired). Guttering Candle gives its Discard back for the last Play, Doubled Shadow stops the breakthrough, Blood Moon no longer keeps the Discard, and Bitter Tide waits for Act II.

| Omen VI | Careful before | Careful after | Ordered before | Ordered after |
| --- | ---: | ---: | ---: | ---: |
| Wins | 72% | 80% | 22% | 36% |
| Normal fights close | 8% | 17% | 16% | 26% |
| Bosses close | 22% | 28% | 31% | 37% |
| Bosses lost by far | 3% | 2% | 18% | 11% |
| Runs ended by the first boss | 3% | 2% | 19% | 9% |

- Bitter Tide in every act won 32% at VI for the ordered bot, and its first boss ended 17% of runs.
- Omens I to IV now cost the careful bot 4 points between them. If higher Omens feel too gentle, look at a boss's later behavior before its health.

**Carrying all of a hit past a stagger was not kept, January 1, 2027** (everything unlocked, paired, ordered bot). It would have saved a sentence, but softening big hits is what keeps a boss from being killed in one. Half still carries.

| | Half, kept | All |
| --- | ---: | ---: |
| Vellum, Omen 0, 400 runs | 48% | 51% |
| Vellum, Omen V, 400 runs | 23% | 26% |
| Six other decks, Omen 0, 200 runs each, average | 45% | 53% |

**Stagger that always stops a move was not kept, December 31, 2026** (Vellum, Omen 0, 400 careful paired runs, everything unlocked). Some boss moves land even as a health bar breaks. Dropping those exceptions would save one short line of text.

| | With exceptions, kept | Without |
| --- | ---: | ---: |
| Wins | 89% | 90% |
| Moves that landed | 1,301 | 941 |
| Hands an Act III boss's move changed | 12% | 12% |

Wins stayed within chance, but 28% fewer moves landed, and Act III had just been given more bite.

**Act III opponents stand until their move is answered, December 31, 2026** (Vellum, paired seeds, everything unlocked). While an Act III opponent's move has a card left to take, the last fifth of the stage holds. A boss there marks two cards, and a broken phase no longer puts its move off.

| | Before | After |
| --- | ---: | ---: |
| Careful wins, Omen 0 (300 runs) | 91% | 89% |
| Plain wins, Omen 0 (600 runs) | 49% | 46% |
| Plain wins, Omen V (600 runs) | 24% | 22% |
| Hands an Act III boss's move changed, careful | 0% | 12% |
| Hands an Act III normal's ability changed, careful | 3% | 6% |
| Runs lost to the Act III boss, plain, Omen 0 | 18% | 21% |

With one marked card the bosses changed 9% of careful hands. Builds still play as differently as before (same cards as with no build: 33%). Every deck stayed within chance of Vellum.

**Enchanted Mirror was left alone, December 31, 2026** (150 careful runs a row, started with both Curios). It was in hand for many of the biggest late hits, but it isn't what wins: those runs were strong already.

| Start | With Enchanted Mirror | With another Curio |
| --- | ---: | ---: |
| Wayfarer Compass | 86% | 91%, Four-Pointed Star |
| Brimming Chalice | 89% | 94%, Astral Astrolabe |

**Tally Stick starts over each fight, December 31, 2026** (Vellum, Omen 0). It gave +3 Mult for every repeat in a row across the run. It now gives +6, for that fight only. The bot rarely repeats a hand on purpose, so the same six Straights from [a played Act III](PlaytestNotes.md) were scored under both rules, with seven Straights behind them:

| Fight | Before | After |
| --- | --- | --- |
| Mire Toad, 1,760 | 15,895 and 9,653 | 6,078 and 4,388 |
| Blight Beetle, 3,060 | 12,255 and 15,015 | 3,983 and 5,775 |
| Blight Treant, 6,010 | 25,266 and 32,794 | 8,590 and 14,231 |

Started with it, the careful bot won 89% against 91% (200 paired seeds, so within chance), and the top tenth of hits on the Act III boss went from 6.6 bars to 4.7. At +5 it won 91%. Each first hit still breaks the first stage, so these fights would take as many hands as before: this lowers the overshoot and doesn't end it.

**Four new Curios, December 31, 2026** (400 paired seeds, Omen 0, everything unlocked, careful Vellum). The Usurper gives 2s the rank of the highest card played. Good Neighbors makes two Pairs one rank apart a Full House, and Humble Pie does the same for five cards of 5 or lower. Bone Garden brings destroyed cards back as Fossils.

| | Before | After |
| --- | ---: | ---: |
| Wins | 89% | 91% |
| Act III same cards as with no build | 33% | 32% |
| High Card, Pair and Two Pair | 51% | 52% |
| Best hit on the last boss, top tenth, in health bars | 8.5 | 6.2 |

| | Taken | In wins | First Curio of the run, wins |
| --- | ---: | ---: | ---: |
| The Usurper | 41% | 9% | 90% |
| Good Neighbors | 15% | 4% | 85% |
| Humble Pie | 6% | 0% | 88% |
| Bone Garden | 4% | 1% | 86% |

- **The bot can't judge Humble Pie.** It doesn't throw cards away toward a hand. A player who keeps the low ones has five of them 5% of the time as dealt, 34% after one Discard and 72% after two. At 6 or lower that is 61% and 91%, which is automatic. Neither that nor a Four of a Kind made the bot want it, so its low rate isn't a reason to enlarge it.
- **The plain bot wins less**, 48% on average over seven decks against 52%, and 23% against 25% at Omen V (150 seeds). It buys whatever it is shown, and these do nothing without a plan. No deck passed Vellum by more than it did.
- **Unlocks** (150 careers, ordered bot): Good Neighbors usually comes on run 3, Bone Garden on 8, The Usurper on 11 and Humble Pie on 13, which 59% reach within 20 runs.

**Growing Curios and Swallow Tattoo, December 31, 2026** (Vellum, Omen 0, paired, careful bot; measured with the reworked Curios and opponents of the same day). [Three played runs](PlaytestNotes.md) ended with hits far past any health bar, so each growing Curio was started with and the best hit of every Act III fight was counted in health bars.

| Started with | Hits over 5 bars, holding it | Typical | Top tenth | Win |
| --- | ---: | ---: | ---: | ---: |
| Wayfarer Compass at ×3, growing ×0.4 | 50% | 5.0 | 25.8 | 82% |
| The same at ×2, growing ×0.4 | 44% | 4.1 | 17.6 | 83% |
| **The same at ×2, growing ×0.25** | 32% | 2.8 | 11.8 | 81% |
| Brimming Chalice, unchanged | 37% | 3.6 | 12.4 | 93% |

These are 120 runs a row, so a few points of win rate mean nothing. Across ordinary runs wins held: 87% and 88% for the careful bot (300 seeds), 59% and 58% for the ordered one (600), with the top tenth of Act III hits down from 11.0 bars to 8.8. Compass took the last of its three. Chalice was ordinary already, so it keeps its numbers. Tally Stick wasn't among the Curios found with big hits, but that came from the bot, which rarely repeats a hand on purpose. [A played Act III](PlaytestNotes.md) showed it worth ×2.6 on one hand after seven Straights, and its streak was cut to one fight the same day (above). Health was left alone: raising it has mostly cost the weaker builds. Mirror Frame goes with the biggest hits of all (over 5 bars in 49% of the late fights that held it, in 300 ordinary runs), so look there next if late fights still ask for nothing.

Swallow Tattoo grew by ×0.5 on any win with the last Play, which paid for stalling in easy fights. It now grows by ×1 when a boss falls that way. All In, which starts with it, went from 65% to 57% with everything unlocked and from 65% to 54% with nothing (200 seeds, ordered bot), against 57% and 50% without the challenge.

**Boss traits and enemy abilities reworked, December 31, 2026** (Vellum, everything unlocked, paired, ordered bot, 1,200 runs). Fickle, Dampening, Exacting and Crownless cut damage out of sight, and became Embrace, Snowfall, Ravenous and Rockslide, which change the hand. Brace and Mend are gone. The Ferryman, Moth, Serpent, Hearth Stalker, Spore Cap, Jelly and Idol were reworked too. Wins at Omen 0 went from 55% to 63%, so bosses went from 600 to 660 health in Act I, which carries on through the acts. That left **60%, and 32% at Omen V**, against 55% and 30% before.

- **Much of the rise is the Ferryman.** His fog ended 26% of the bot's fights with him, where an ordinary enemy in his place ends 3%. Now he ends 3%.
- **The easy ones now cost something.** The Serpent, Hearth Stalker and Idol ended almost no fights before. The Serpent and Stalker now end about 2%, which is par, and the Idol under 1%.
- **The seven traits are close together.** The bot lost 15% (Snowfall) to 22% (Armored) of its fights with each, over about 700 fights apiece.
- **Decks kept their order** (500 runs each, before and after): Vellum 56% and 60%, Nacre 59% and 60%, Porcelain 62% and 64%, Marginalia 56% and 58%.
- The bot never feeds the Bear, saves cards for the boat or collects Queens, so a player who does should find these a little easier than it did.

**No starting gold, December 30, 2026** (Vellum, paired). The owner doubted a run should begin with gold now that it begins with a Curio, so the $4 went. At Omen 0 the careful bot went from 94% to 91% (200 seeds), the plain one from 58% to 52%, and a first run, which has no first Curio either, from 56% to 49% (400 seeds). The first shop had no Curio the bot could afford in 5 runs of 400, and in 27 with the Marginalia or Porcelain Deck, whose Curios cost $1 more. In Act I the same cards as with no build went from 61% to 65% of plays.

**Finds per run, December 30, 2026** (`--career=15 --paired --ordered`, 150 careers, before and after on the same rules). Every deed got a turn and tables got harder deeds, as [the run design](RunStructure.md#how-much-a-run-finds) explains.

| First 10 runs | Finds a run | None | 3 to 5 | 10 or more | First run |
| --- | ---: | ---: | ---: | ---: | ---: |
| Plain bot, before | 5.7 | 18% | 23% | 18% | 21.2 |
| Plain bot, after | 4.1 | 9% | 41% | 2% | 5.1 |
| Loses four in five (`--slips=0.5`), before | 4.6 | 30% | 19% | 17% | 11.6 |
| Loses four in five, after | 2.9 | 22% | 30% | 2% | 3.7 |

In runs 11 to 15 the plain bot went from 1.0 finds to 3.1, and the weaker one from 1.0 to 2.6. Both won as often as before (57% and 56%, and 21% twice), and a first run won 49% and 50%, so waiting longer for Curios costs nothing that shows. After run 15 most of what is left belongs to Omens and challenges, and close to half of runs find nothing. The bot never sells a Curio or uses Quicksilver on purpose, so a person finds Golden Egg and Wax Seal as well.

**The first Curio, December 30, 2026** (Vellum, paired, Omen 0, everything unlocked). Three build starts are laid out before the first fight and one is kept. The careful bot, which picks what suits its deck, went from 85% to 94% (200 seeds). In Act I the same cards as with no build fell from 75% to 61% of plays, which is what this was for: a run plays differently from the first hand. The plain bot, which takes the first one it sees, went from 54% to 58%. Omen 0 is now gentle for a player who picks well, so if it feels too easy, look here first.

Before damage carried past a phase, the starts opened with alone won (300 plain runs each, against 41% with nothing): Glacial Prism 74%, Gilded Tray 65%, Twin Fangs and Pyre Heart 60%, Red Thread 58%, Mourning Locket 57%, Crimson Arch 54%, Wayfarer Compass 50%, Brimming Chalice, Royal Decree and Obsidian Urn 49%, Glazier's Kiln 41%, Lone Wolf 34%, Ace Up the Sleeve 26%. The top two and Twin Fangs are never offered. The last two need a way of playing the bot doesn't have, so their numbers say little. The Reliquary Deck now keeps two. On those older rules it won 35% with $0 and 39% with $4.

**Curio themes, December 28, 2026**. In 400 paired Vellum runs at Omen 0, the careful bot picked the same Act III cards as it would without a build 42% of the time, down from 50%. High Card, Pair and Two Pair fell from 68% to 60% of all plays. Wins rose from 82% to 86%. Act III one-hit normal fights rose from 51% to 56%, down from 65% in the initial rework after tuning Pyre Heart, Twin Fangs, Lead Weight and Astral Astrolabe. Twin Fangs still appeared in 43% of wins. Check that before making pairs stronger. The bot samples damage and rarely values deck edits or planned discards.

**Answering moves and the resistance floor, December 29, 2026 (Vellum, paired).** Freeze, Thirst and Heat now land through a phase break, and resistance keeps counting to 0.25x (it stopped at 0.5x). Measured apart and together, neither costs a run. Plain wins at Omen 0 went from 49% to 47% and at Omen V from 18% to 17% (1,000 seeds). Careful wins stayed at 86% (300 seeds). The share of moves that acted rose only from 27% to 28% for the careful bot, since most moves are the common ones, which a break still puts off once. If boss moves still feel easy to ignore, look at those next. The bot doesn't play around moves, so it can't say whether anyone changes a hand for these.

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

**Starts on the first shelves, December 30, 2026** (Vellum, Omen 0, 400 paired seeds, before and after). Act I shelves now hold starts of two builds until the player owns part of one, Obsidian Urn became the Glass start, and Lead Weight asks for five scoring cards instead of five played.

| | Before | After |
| --- | ---: | ---: |
| Careful wins | 82% | 82% |
| Same cards as with no build, Acts I, II and III (careful) | 83%, 51%, 40% | 81%, 47%, 36% |
| Lead Weight taken when within reach | 94% | 51% |
| Twin Fangs in careful wins | 26% | 35% |
| Plain wins, everything unlocked | 53% | 49% |
| Plain wins, first run | 72% | 63% |

- The plain bot buys the dearest thing whether or not it suits, so a shelf of build starts serves it worse. A careful bot's first run went from 97% to 90%, measured with an earlier Vessel.
- Twin Fangs passed the 30% target. It is the only start for its build, so it is offered more often. It was changed next.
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

**Iron Bear family abilities, December 30, 2026** (400 paired seeds, plain bot). The averages went from 42.6% to 43.6% at Omen 0 and from 19.7% to 20.0% at Omen V, and first runs from 61% to 60%, all within chance. No unlocked deck passed Vellum by more than chance. The bot pays every padlock it can afford, but doesn't play around the saw, the bolt or the net, and doesn't save a Frost card for the hearth. Five families now have abilities.

**Seraph family abilities, December 30, 2026** (400 paired seeds, plain bot). The averages went from 42.7% to 43.4% at Omen 0 and stayed at 19.7% at Omen V. First runs stayed at 66%. All are within chance, and no unlocked deck passed Vellum by more than chance. The bot doesn't throw Rubble out on purpose, chase the Cantor's calls or arrange its hand for the Wraith, so a player who does should fare a little better.

**Stone Titan family abilities, December 30, 2026** (400 paired seeds, plain bot). The averages went from 43.4% to 44.1% at Omen 0 and from 19.7% to 20.3% at Omen V, and first runs from 66% to 64%. All are within chance, and no unlocked deck passed Vellum by more than chance. The bot discards to bring the Wyrm up, but doesn't feed the Idol, disarm the Sentinel or grow a card for the Orchid on purpose. All seven families now have abilities.

**A second start for every build, December 30, 2026** (400 paired seeds, before and after). Crimson Arch, Mourning Locket, Serving Tray and Lone Wolf became starts, and Glazier's Kiln was reworked into one. Careful Vellum wins stayed at 80%, the same Act III cards as with no build went from 40% to 39%, and Frostbite Prism still leads careful wins at 28%. Serving Tray rose from 22% to 24% of them, so check it before making pairs stronger. On the plain bot the seven decks averaged 42.6% before and 42.1% after at Omen 0, and 19.7% and 20.4% at Omen V. A first run went from 61% to 68%, since new players now have three more Curios, two of them strong early. The bot takes the Kiln 4% of the time and Obsidian Urn 7%, but it can't value glass it will only draw in a later fight, so that says little.

**Deeds that have to be meant, December 30, 2026** (a bot that kept one profile for 30 runs, rotating decks, climbing Omens and playing challenges; the same 33 profiles before and after). A first run had opened 26 things, many by accident: Two Pair, four elements or $4 at the end of any fight. Eleven deeds now ask for more. A first run opens 21, a lost one 15 instead of 23, and each of the next nine runs 3.8 instead of 3.2. All 30 runs still open 67. First-run wins went from 67% to 65% (400 paired seeds, ordered bot), within chance. After about ten runs most losses still open nothing (about 90%), since there is little left to find, so harder deeds can't fix that. The Apothecary and Tomes still usually open in the same first run.

**Carried damage, boss traits only and later Omens, December 30, 2026** (Vellum, everything unlocked, paired). Taking traits off normal enemies moved careful wins from 83% to 80% at Omen 0 and left Omen VI at 56% (200 seeds). Carrying half of a hand's leftover damage past a phase then raised them to 87% and 70%, and most of the runs saved had been dying to Act II bosses. Giving Act II and III bosses 1.25x and 1.5x health brought careful wins at Omen 0 back to 81%, but plain first runs fell to 43% (400 seeds). At 1.15x and 1.3x they win 50% and careful ones 85%, so that is what stayed: late health mostly hurts plain play.

**Turned Coin and Blood Moon, December 30, 2026** (careful Vellum, 200 paired seeds, at 1.25x and 1.5x boss health). Three versions of a rule that turns a staggered boss's element were tried. A new Weakness at random won 80% at Omen III against 81% with no Omen, and one set to the element Held least won 78% at Omen IV. Resisting the element that broke it won 77% at III. All are within chance, and the last was kept because a player can plan around it. Blood Moon as it was won 76% at IV and 72% at VI. Giving no Discard for a stagger made that 67% and 62%. Taking away carried damage instead won 70% at IV. Losses at Omen VI to the first boss fell from 14% to 2%.

**A softer floor and a resistance shown early, December 30, 2026** (400 paired seeds, ordered bot). A resisted hand now keeps half its damage instead of a quarter, except in a Bitter Tide, and what a stagger turns an opponent to resist is shown beforehand. Vellum went from 58% to 55% at Omen 0 and from 31% to 30% at Omen V, and first runs from 56% to 55%. All are within chance. The bot already avoided resisted hands and doesn't plan for the next resistance, so this was done for fairness and not for difficulty.

**Ties, ice and the Bride, December 31, 2026** (Vellum, everything unlocked, no Omen, 400 paired seeds, plain bot). Webbed, tangled and wedded cards now follow one rule: use one and the others are discarded. Ice stays until Fire or a stagger instead of lasting a Play. Wins went from 51% to 48%, within what chance gives at that size. The bot doesn't save Fire for the ice, so a player who does should fare better.

**A smaller shop, December 31, 2026** (400 paired seeds, careful bot, everything unlocked, no Omen). The second Tome and the third reagent after a boss were cut because the shelf was crowded. Vellum went from 90% to 88%, Marginalia from 91% to 87% and Porcelain stayed at 90%. Marginalia still gets one Tome more than the others. The difference between decks is close to chance.

**Seven Curios reworked, December 31, 2026** (paired seeds, before and after, everything unlocked). Prismatic Lens, Void Prism, Winding Key (now Wind-Up Tree), Archmage's Portal, Lead Weight, Pyre Heart and Essence Extractor each got a new rule, and six Curios that need a certain kind of card now wait until the deck holds one (`hasUseFor` in `data.ts`).

| Careful Vellum, Omen 0, 400 seeds | Before | After |
| --- | ---: | ---: |
| Wins | 91% | 91% |
| Act III same cards as with no build | 38% | 36% |
| High Card, Pair and Two Pair | 57% | 53% |
| Most common Curio in wins (Frostbite Prism) | 28% | 29% |
| Prismatic Lens taken, in wins | 90%, 21% | 70%, 23% |
| Void Prism | 47%, 10% | 78%, 19% |
| Archmage's Portal | 19%, 3% | 54%, 16% |
| Lead Weight | 45%, 10% | 49%, 12% |
| Pyre Heart | 44%, 14% | 43%, 15% |
| Winding Key taken | 1% | 6% |

- **The plain bot wins more**, on average about 6 points at Omen 0 (400 seeds, seven decks). At Omen V (1,500 seeds) Vellum went from 27% to 30%, Nacre from 26% to 34%, Porcelain from 30% to 33% and Lodestone from 27% to 33%. The cause wasn't measured apart. If runs now feel easy, or Nacre pulls further ahead, look first at the Curios that wait for a use, since this bot buys whatever it is shown.
- **Rejected:** Lead Weight giving Mult equal to the lowest Held card. It was in 34% of careful wins even at $7, since any hand kept high cards for it. Pyre Heart at +2 a step was in 26%.
- **Masquerade is nearest to automatic now**, taken 82% of the time and in 26% of wins, up from 75% and 21% without being touched. Look there next.
- The bot spends its last Discard without a plan, so Winding Key's rate says little.

**Five Curios with more to decide, December 31, 2026** (400 paired seeds, Omen 0, everything unlocked). Masquerade makes faces the same rank and no longer pays Mult by itself. Sundial stops at a fight's first Discard. Overgrowth Idol turns the highest Held card to Nature. Field Press asks for a Pure Discard, and Coin Carp pays for discarding a Pair.

| Careful Vellum | Before | After |
| --- | ---: | ---: |
| Wins | 88% | 88% |
| Act III same cards as with no build | 36% | 33% |
| High Card, Pair and Two Pair | 52% | 51% |
| Masquerade taken, in wins | 75%, 20% | 50%, 12% |
| Sundial | 4%, 1% | 45%, 7% |
| Overgrowth Idol | 50%, 21% | 5%, 3% |

- **The plain bot's seven decks averaged 55% before and 54% after.** No deck moved beyond chance or passed Vellum by more than it did.
- **The bot can't judge three of these.** It doesn't see what a changed deck, a planned discard or gold is worth. Opening with Overgrowth Idol won 54% against 53% for Vellum without, so it is safe. Its low rate isn't a reason to cut it.
- **Rejected:** Overgrowth Idol turning the next scoring card. A sorted hand puts Fire before Nature, so it did nothing unless the player dragged cards about.
- Frostbite Prism leads careful wins at 30%. Look there next.
