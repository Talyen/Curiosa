# Enemies

There are only normal enemies and bosses. Curiosa has **49 enemies** (7 bosses, and 6 family enemies for each of them). The authoritative roster, IDs, tiers, and affinities live in `src/game/enemies.ts` and are checked by `npm test` (every roster slot, distinct affinity pair, and local WebP).

See [Runs, decks, and progression](RunStructure.md) for act scaling, stages, threats, and traits, and [Interaction Design](InteractionDesign.md) for how opponents appear on the table.

## Weakness and resistance

- Each scoring card matching the enemy's **Weakness** adds `+0.25x` to the elemental multiplier.
- Each scoring card matching its **Resistance** subtracts `-0.25x`, and a hand always keeps half its damage. In a [Bitter Tide](RunStructure.md#difficulty-levels) each subtracts twice as much and only a quarter is safe. The floor was 0.25x everywhere from December 29 to 30, 2026, which let a resistance nobody could see coming take three quarters of a Flush.
- What it will resist after its next Stagger is settled as each stage begins and told in its details, so a player can choose what to keep for the next stage. Under Turned Coin it follows the chosen cards instead (`nextResistance`).
- Affinities should follow intuitive logic: Fire melts frost and burns wood/webs, Frost quenches flame and freezes liquid/metal, Nature covers living growth, venom, and acid, and Arcane breaks bindings and overcomes mundane foes.
- Combat uses a 4:3 portrait for a normal enemy and a 16:9 one for a boss, with health along the bottom. Other screens crop a boss to its middle 4:3; inspection shows the full illustration. The shop preloads the next opponent and names it, and shows a picture only of a boss.

## Bosses that move

In a fight every boss is drawn in layers that move apart (`BossPainting.tsx`), so the frame is a living scene. Generated video was tried several times and rejected: it floated, stopped and restarted at the loop, and things in it came and went. The owner wants these idles beautiful and interesting to watch, with no attack animations, since the player has no health to lose.

1. **Get what is behind.** Ask Flow to paint the figure, or its wings, out of the finished 16:9 painting. It leaves everything else exactly in place, which gives real paint for whatever a moving part uncovers.
2. **Cut it.** Draw round each part in `scripts/boss-layers.py`, which finds the true edges, carries the paint on under whatever stands in front, and records where each layer lies. Add `--check=<picture>` to see the cuts on green. Keep the body whole and separate only what truly moves alone: a head, a hand, a wing. Where the empty scene lines up, `matte` finds the figure by what differs. `all-*.webp` are the mist, water, rain, snow, embers, fireflies and motes any boss can use.
3. **Move it.** Give each part a depth, so far things slide one way and near things the other, then a movement of its own that suits what it is: a hillside breathes, a wing beats from its shoulder, an arm works at the elbow. `Waves` runs one unbroken wave through cloth, hair or smoke. Feet stay planted: put the ground at the figure's own depth and lean the figure from its feet. Give it one act of its own (the Titan takes a new grip and stones fall), and let light, weather and living things cross the scene around it. Never make things pop in or fall back on glowing eyes.
4. **Close the loop.** Every movement divides evenly into sixteen seconds, and each element has only one, so nest an element to combine two. Movements that turn back should do so at different moments, or the whole scene stops and starts. Then watch all sixteen seconds, and compare the change from frame to frame across the join with the frames either side.

## Boss families

Each act belongs to its boss. Its family in `BOSS_FAMILIES` (`src/game/enemies.ts`) fills both normal fights before it. Family members never appear in another boss's act, so meeting them foreshadows who waits at the end of the act. The second fight keeps its extra health and trophy whoever stands in it.

Each family has six enemies, and three of them share their boss’s resistance.

| Boss | Family | Shared resistance |
| --- | --- | --- |
| **Blight Treant** | Spore Cap, Blight Heron, Wicker Sentinel, Mire Toad, Blight Beetle, Fen Ferryman | Nature |
| **Blood Countess** | Blood Serpent, Stone Angel, Ghost Bride, Death Moth, Tomb Knight, Belfry Owl | Arcane |
| **Forge Golem** | Hook Hunter, Smoke Wraith, Molten Crawler, Haunted Cage, Iron Spider, Brander | Fire |
| **Iron Bear** | Log Reaver, Ridge Scout, Briar Hound, Hearth Stalker, Gorge Angler, Toll-Keeper | Nature |
| **Seraph** | Veiled Cantor, Gilded Templar, Flame Inquisitor, Hymnal Wraith, Reliquary Archivist, Cloister Statue | Fire |
| **Frostwarden** | Icicle Lurker, Cave Stalker, Frozen Duelist, Frost Jelly, Frost Moth, Blizzard | Frost |
| **Stone Titan** | Canyon Wyrm, Stone Idol, Crystal Scorpion, Jade Sentinel, Lapis Cobra, Marble Orchid | Fire |

Every normal enemy belongs to a family. The 32 shared enemies that came from Alchemy were removed on December 30, 2026.

## Abilities

Each normal enemy has one ability of its own. They live in `THREATS` (`src/game/threats.ts`) with `ability: true`, and `src/game/runCombat.ts` carries them out.

| Enemy | What it does | What stops it |
| --- | --- | --- |
| **Hook Hunter** | Hooks a Curio and takes it for the fight after 2 Plays | Nature |
| **Smoke Wraith** | Smoke silences one Curio, and drifts to the next after each Play | |
| **Molten Crawler** | Sets a card alight. Held through a Play, it is ash for the fight | Frost |
| **Haunted Cage** | Cages the marked card, which can't be played or discarded. Four cards always stay free | Fire |
| **Iron Spider** | Playing or discarding a webbed card discards the others. The web grows by one each Play, up to 4 cards | Frost |
| **Brander** | Turns the marked card to Fire, which it resists, for the fight | Play the card first |
| **Icicle Lurker** | Freezes the outermost Held cards, then the next ones in, and always leaves 4 free. Ice stays until Fire or a stagger | Fire |
| **Cave Stalker** | Takes on the element you score most, and resists it. Its picture takes the color | Vary your elements |
| **Frozen Duelist** | Lays down a card each Play and marks your highest. The marked card is discarded if Held | Score a higher card than his |
| **Frost Jelly** | Tangles 3 cards after each Play. They can be played, but not discarded | Nature frees them all |
| **Frost Moth** | Wraps the marked card, your highest, if Held. It is locked for one Play, then hatches into two Frost copies for the fight | Play the card, or let it hatch for a pair |
| **Blizzard** | Discards every Held card after each Play, and the hand is dealt again | |
| **Spore Cap** | Mushrooms spread to the next card each Play and turn it to the same rank, which is shown first | Fire burns them off, or arrange the hand and let them make a set |
| **Blight Heron** | Watches your highest card, and spears it if you discard anything else. Playing is safe | Discard that card |
| **Wicker Sentinel** | Regrows 8% HP after each Play. Once alight it loses 8% each Play for the rest of the fight | Fire |
| **Mire Toad** | Swallows the marked card if Held, up to 3. They show in its belly | Frost brings them all back |
| **Blight Beetle** | Eats the element off the marked card for the fight. The card turns gray | Play the card first |
| **Fen Ferryman** | Takes 2 marked cards in his boat if Held, and their places stay empty. They come back after the next Play, on top of a full hand | Play them, or save them for the bigger hand |
| **Blood Serpent** | Bites off the marked card, your highest, for the fight if Held. Its Weakness changes after each Play and its coils take that element's color | Score its Weakness, or play the card |
| **Stone Angel** | Steps closer with each Discard. The third step takes every Face card Held, and it starts again. One step away, a hand reaches for those cards and the Discard button | Play the Face cards before then |
| **Ghost Bride** | Weds the highest and lowest cards. Playing or discarding one discards the other | Play or discard both |
| **Death Moth** | Sits on a Curio and silences it. Scoring Fire draws it to the next one along | |
| **Tomb Knight** | Gets back up once with 25% HP | Arcane in the hand that fells it |
| **Belfry Owl** | Carries off your highest card for the fight if Held. Discard that card and it wants the next | Play the card |
| **Log Reaver** | Saws your highest card in two if Held. Each half has half its rank, rounded down, and keeps its element, treatment and pin. The hand grows by one | Play the card, or feed him an 8 for a pair of 4s |
| **Ridge Scout** | Aims at the rank you hold most of, and discards every card of it still Held. Cards drawn since are safe | Play the whole set |
| **Briar Hound** | Brings one card back, a little chewed, each time you Discard | Discard several at once |
| **Hearth Stalker** | Each Discard sets a Held card alight. Held through a Play, it is ash for the fight | Play the burning card, or discard a Frost card. Its fire is then out until the next Play |
| **Gorge Angler** | Nets three cards, and discards the ones still Held. It casts again after each Play | Play the netted cards |
| **Toll-Keeper** | Padlocks two Curios. They do nothing until paid for | Tap a lock to pay $2 |
| **Veiled Cantor** | Calls a hand each Play, never the one just played. Any other hand costs a Discard | Play the hand she calls, for an extra Discard |
| **Gilded Templar** | Turns a card Gilded as he arrives and after each Play, and takes every Gilded card Held for the fight | Play the Gilded card and keep the gold |
| **Flame Inquisitor** | Sets one card alight, and the fire spreads to the cards beside it. A burning card is ash if Held. Fire and Frost cards don't catch, so where a card lies matters | Frost |
| **Hymnal Wraith** | After each Play, the elements of Held cards move one card to the right for the fight. The last one goes round to the first | Arrange the hand so the colors land where they help |
| **Reliquary Archivist** | Puts a scoring Curio in her box and lends a stranger in its place | Stagger her |
| **Cloister Statue** | Drops Rubble into the hand as it arrives and after each Play, up to 3 pieces. It can't be played and never enters the deck | Discard the Rubble |
| **Canyon Wyrm** | Dives after each Play. No hand can reach it until you Discard. With no Discards left, it stays up | Discard, or stagger it |
| **Stone Idol** | Wants an element each Play. Without it, the marked card turns to Rubble for the fight if Held, up to 3 | Score or discard a card of that element, or play the marked card |
| **Crystal Scorpion** | Stings a card as it arrives, then the marked card if Held. A stung card is cracked Crystal: it gives ×2 Mult once more, then shatters for good | Play or discard the marked card |
| **Jade Sentinel** | Holds a blade for each element. After each Play, each blade cuts one Held card, highest first | Score an element to knock its blade away |
| **Lapis Cobra** | Charms a card each Play. It must be in your next hand and can't be discarded | Build the hand around it |
| **Marble Orchid** | Roots in your lowest card. While it is Held, the card gains 1 rank each Play and the Orchid heals 6% HP | Play or discard it, or let it grow on purpose |

**The owner's test:** a player should understand an ability from the table without reading it. It should come from what the creature is, and visibly change cards or Curios. Avoid “your first X”, cards that silently give no Power, and effects that are only a number. The element that stops an ability is always the enemy's Weakness.

**One of each.** A normal enemy has one ability, one Weakness and one resistance, and nothing else, whatever the Omen or the act. A boss has its move and its trait. The owner asked for this in December 2026, to keep fights readable.

**How they run:** An ability is already at work when the fight opens and acts again after each Play. Breaking a stage ends it. Scoring its element stops that Play's move and clears what it did. From Act II these enemies have 2 stages in either normal place. Abilities are in every run, including the first, and a run's first fight never picks an enemy that needs a Curio.

### Boss traits

A trait works after every Play the boss survives, whatever move it makes as well. Four used to be a silent damage cut (Fickle, Dampening, Exacting, Crownless). On December 31, 2026 they became things the boss does to the hand, and Brace and Mend, which any boss could do, were cut.

| Boss | Trait | What it does | The way to use it |
| --- | --- | --- | --- |
| **Blood Countess** | Embrace | Turns your lowest Held card into a Queen for the fight. The card shows it first | Collect Queens, but her Thirst feeds on Face cards |
| **Frostwarden** | Snowfall | Turns 2 cards you draw to Frost for the fight | Draw few cards, or build a Frost Flush he resists |
| **Iron Bear** | Ravenous | Mauls a card every Play and makes no other move | Discard a Face card, and it skips one |
| **Stone Titan** | Rockslide | Drops a boulder into a place in your hand, up to 3. It can't be moved | Stagger it, and they all go |
| **Blight Treant** | Absorbing | Heals 10% HP when Nature scores | Leave Nature out |
| **Forge Golem** | Armored | Caps the damage of a single hand | Spread damage over hands |
| **Seraph** | Shifting | Swaps its Weakness and Resistance after each Play | Save the other element for the Play after |

### Shared effects

Every ability uses one of these, so a player who has met one enemy can read the next. A new enemy should pick from this list, and needs art of its own only if none fits.

| Effect | Looks like | Used for |
| --- | --- | --- |
| **Taken** | A dark clawed hand reaching in | Cards, Curios, the purse and Discard about to be taken or cut |
| **Changed** | The new surface and index seeping up from the foot | Brands, gnawing, stone and anything else that alters a card |
| **Burning** | Paper eaten away with a glowing edge, and embers. Never drawn flames | Cards that burn away, and a heated Curio |
| **Locked** | Iron bars, or ice | Cards that can't be played or discarded |
| **Tied** | Silk, tendril, ribbon or coil | Cards that go together, where lifting one tugs the rest, or that the Jelly won't let go. Wound right round, silk is a cocoon |
| **Silenced** | Smoke, over a darkened Curio | Curios that don't work, or cost gold to use |
| **Healing** | A pale band ahead of the health bar | Health about to come back or burn away. |

The bosses add roots, claws, a red mist and frost along Play. The mist in brown is spores. `scripts/material-art.py` draws the Sentinel's blades, the Wyrm's ridge and the Wraith's light. `scripts/burning-art.py` draws the burnt paper, the coals, the ash and the Wicker Sentinel's embers. `scripts/enemy-effects.py` draws every texture in code, into `src/assets/effects/`. `CardEffect.tsx` chooses which one a card wears, and `effects.css` moves it.

**Keeping cards readable:** Cards already carry treatments and pins, so an ability adds one effect and nothing else.

- It stays in the lower two thirds. The corner index and the pin are always clear.
- It never recolors the face, and a fight uses only one kind.
- A lasting change, like a brand, leaves no overlay. The card simply is Fire.
- What is about to happen shows at the card's edge only. An outline read as a selection, and a seal had to be learned.
- An effect that takes a card should be seen taking it. The saw, the bolt and the net each act on the card once the hand is face up, and nothing shows of the next move until they are done.
- An ability set off by a Discard puts the hand on the Discard button, and the hand always means harm. A Discard that feeds the Idol or the Bear doesn't show it, since an AI player read the same claws both ways.
- An effect with somewhere better to be stays off the cards. The Duelist's card and the Stalker's color are on the portrait, and the Blizzard only makes the hand sway.
- The Ferryman's cards stand in his boat while he has them, so nobody has to remember what is coming back.
- Nothing covers a whole card. Fog once did, and hid cards for no reason a player could use: it cost the bot ten times more runs than an ordinary enemy.
- Rubble isn't a card, so it has no card behind it. It is a lump of stone lying in the hand, and Play dims while it is chosen. The Titan's boulder is bigger, and can't be picked up at all.
- Where a painting shows the thing itself, change the painting. The Sentinel's blades are lifted out of hers and drawn in their elements' colors, and the Wyrm leaves its canyon empty.
- The Cobra's card is raised by itself, because it is already part of the hand.
- A lent Curio wears the Archivist's tag, and the player's own stands in her box on the portrait, so nobody has to remember which it was.
- The Wraith's cards show a pane of glass with the element on its way to them, and it follows what is picked. Without it, a fresh AI player couldn't tell which cards would change or into what.
- A gnawed card really has no element (`pale`), so gray always means that.
- A change nobody saw happen isn't understood. The Frostwarden's snow falls only on cards just drawn, in view, because cards already turned at the deal looked ordinary.
- A cutout for part of a portrait, such as the Serpent's coils, goes in `src/assets/enemies/parts/`, named for the enemy (`canyon-wyrm-body.webp`) so it loads with the fight.
- Check every new one over every treatment at `/?specimens`.

## Affinity balance

| Element | Families (weak / resist) | Boss (weak / resist) | Total (weak / resist) |
| --- | ---: | ---: | ---: |
| **Fire** | 10 / 12 | 2 / 3 | 12 / 15 |
| **Frost** | 9 / 8 | 1 / 1 | 10 / 9 |
| **Nature** | 12 / 13 | 2 / 2 | 14 / 15 |
| **Arcane** | 11 / 9 | 2 / 1 | 13 / 10 |

**Balance rules:** Half of a family shares its boss's resistance, so no element can be even across the families. Keep each between 8 and 13 weaknesses and resistances. Bosses may lean slightly thematic (Fire currently has the toughest boss draw: resisted by Forge Golem, Seraph, and Stone Titan).

## Artwork provenance

- **Original Curiosa art:** All 7 bosses and all 42 family members (2K masters in Drive under `Curiosa/Enemies/<Boss> act/Masters 2K`; the Frostwarden and Stone Titan family masters are 1K originals in `Masters 1K`, because Flow's upscaler was failing). The 16:9 boss paintings, with what stands behind the ones that move, are in `Curiosa/Enemies/Bosses 16x9 (2K)`. They are exported as WebPs in `src/assets/enemies/`: 720px wide, or 1280px for the 16:9 bosses.
- **Filenames:** The display name in kebab-case. Bosses keep their "The" (`the-seraph.webp`), except `iron-bear.webp`.
