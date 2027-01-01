# Deck shaping

**Your deck is a collection. Shape it the way a collector would: treat specimens, mount them, cut what doesn’t belong and cultivate what does.**

Without this, a run’s 52 cards never change and every build comes from Curios. Deck shaping adds the missing layer: permanent changes to individual cards. It aims for the depth of the genre’s best deckbuilders while keeping each piece explainable in one sentence, and each change visible on the card itself, both at rest and when it acts.

Review the visuals at `http://localhost:5173/?specimens` during development.

## Principles

- **A change is a physical thing done to a card.** Gold leaf is pressed on. Acid etches lines. A pin goes through the corner. The player should be able to guess roughly what a treatment does from what it looks like.
- **The mechanic follows from the material.** Gold is worth money. Glass is strong and fragile. Stone has no element. If a mechanic needs a paragraph to justify its theme, change one of the two.
- **Readable at rest, vivid in action.** Each change has a quiet resting look that reads at phone size, and a moment in the scoring sequence where it visibly does its job. No change lives only in a tooltip. Inspection adds the exact numbers.
- **The element stays plain.** A treatment adds material or texture. It never outlines the card, covers the corner index or takes away the element’s color. What it adds is printed small under the index (+25, +4, ×2, ×1.5), or where the index would be on a Fossil, so the line beside a chosen card only says what the card can’t. Gilded has no number, because Assayer’s Scale changes what it pays. Fossil and Chimera replace the element because their rules do.
- **Few layers, each with one job.** A card has its identity (element and rank), at most one treatment (what it’s made of) and at most one pin (how it’s mounted). Three questions, three places to look.
- **Work happens at the table.** Changes are applied to cards in your hand, by selecting them, as with any other action. The hand is where the player already looks and where we already have room to animate.

## The layers of a card

### 1. Identity: element and rank

What the card is. Reagents can change both.

| Change | Rest | In action |
| --- | --- | --- |
| New element | Corner sigil and color change; illustrated cards switch to that element’s art, or the drawn face | Color washes in from one edge like a dye, the old sigil dissolves, the new one draws itself |
| Rank +1 | New numeral | The numeral is ground away with a spray of sparks and recut one higher |

### 2. Treatment: what the card is made of

At most one per card. Applying a new treatment replaces the old one, and the old one visibly peels or flakes away first. The table says what would be replaced before the player applies it.

Cards score left to right in the order they lie in your hand, so dragging a selected card (or pressing Shift+Arrow) lets you sequence Runed, Crystal, Brass Metronome, and Tuning Fork effects.

| Treatment | Rule | Theme | At rest | When it acts |
| --- | --- | --- | --- | --- |
| **Gilded** | +$1 when it scores. | Gilt is worth money. | Torn gold leaf over the lower right corner, with loose flakes | A coin lifts off the card and arcs away with “+$1” |
| **Etched** | +25 power when it scores. | Acid-cut lines add weight and bite. | The whole picture becomes an engraving in its element’s ink, crosshatched toward the lower right | The lines fill with indigo light (power’s color) and the badge reads larger |
| **Runed** | +4 Mult when it scores. | Inked runes channel force. | A dark margin down the right edge, inked with red runes | The runes ignite in red (Mult’s color), one after another |
| **Crystal** | ×2 Mult when it scores. It cracks; a cracked Crystal shatters the next time it scores. | Glass is strong and fragile. | Translucent glassy sheen; a visible crack once used | The glass flashes, then a crack spreads across it, or it bursts into shards and leaves the deck |
| **Fossil** | No rank or element. Scores with any hand, for +50 power. | A petrified specimen: solid, but no longer itself. | Grey stone with an ammonite imprint; rank and sigil erased | Lands with a heavy thud; dust shakes loose |
| **Chimera** | Counts as every element: completes any flush, strikes any weakness and is never resisted. | A creature stitched from all four. | The four elements’ pictures of its rank, stitched together, with a four-color sigil | The quarters flash in turn |
| **Talisman** | ×1.5 Mult while it stays in your hand, before Curios act. Played, it scores as a plain card. | A charm works by being kept close. | Red thread wound around the card, holding a charm | Stays in view below the hand being scored, then glows and pulses |

Fossil and Chimera are rare because they change how hands form.

- A Fossil never helps a pair, a Straight or a Flush, but it always scores. Stone can’t be infused, sharpened or treated again, only pinned, copied or burned.
- A Chimera fixes flushes. For effects that count different elements, such as the Motley Rooster, it stands in for one of them, not all four.

### 3. Pin: how the card is mounted

A specimen is pinned to its board. At most one pin per card, shown as a pin head at the top edge. Pins trigger on events rather than on scoring math, which keeps them easy to tell apart from treatments.

| Pin | Rule | Theme | When it acts |
| --- | --- | --- | --- |
| **Echo Pin** | Its Power and treatment score twice. Curios count the card once. A fresh Crystal cracks, then shatters. | Rings twice over, it counts twice. | The card pops, settles, then pops again while the pin glints |
| **Toll Pin** | +$2 when you discard it. | A copper coin paid as a toll when you cast the card away. | A coin flips from the pin as the card leaves |
| **Anchor Pin** | Always in your opening hand. | Anchored at the front of the cabinet. | Dealt first, sliding in ahead of the rest |
| **Scribe’s Pin** | If held in hand on your winning play, levels up that hand by 1. | A silver bookmark recording the winning hand. | Kept in hand as the final blow lands |

## Getting changes: reagents

**Reagents** are single-use preparations bought in the shop and carried in a **satchel** with two slots. During a fight, tap a reagent, then its targets in your hand. Chosen cards already look as they will, the line above them says what would be replaced instead of the rule, and nothing is used until its button is pressed. Until January 1, 2027 the last card it could take used it at once, and two AI players lost a treatment that way. Tapping another card moves a reagent that takes only one. It costs no play and no discard. The card changes on the spot, in your hand, with its animation. The change is permanent for the run. In the shop, a reagent you carry sells for half its price, or for all of it if it was [bought there](RunStructure.md#between-fights-shops-choices-and-rewards), which makes room for another. It can also be used there, on seven cards laid out from the deck.

Cards the reagent can’t change step back while it is in hand. Burning doesn’t draw a replacement until the next play or discard. A split card’s copy goes into the draw pile.

Either way, the choice is about the cards in front of you: use it now on these, or hold it for better ones. Only a fight can also ask whether it saves this hand.

| Reagent | Effect | Targets | Price |
| --- | --- | --- | ---: |
| **Ember Salts**, **Rime Salts**, **Verdant Salts**, **Aether Salts** | Infuse with Fire, Frost, Nature or Arcane | Up to 3 | $3 |
| **Whetstone** | Rank +1. An Ace can’t be raised. | Up to 2 | $3 |
| **Brimstone** | Burn: remove from your deck for the rest of the run | Up to 2 | $3 |
| **Quicksilver** | The card splits into two identical copies | 1 | $5 |
| **Alembic** | The first card chosen becomes a copy of the second, with its treatment and pin | 2 | $4 |
| **Gold Leaf** | Gilded | Up to 2 | $3 |
| **Etching Acid** | Etched | Up to 2 | $3 |
| **Rune Ink** | Runed | Up to 2 | $3 |
| **Molten Glass** | Crystal | 1 | $4 |
| **Petrifying Draught** | Fossil | 1 | $4 |
| **Chimera Blood** | Chimera | 1 | $6 |
| **Warding Thread** | Talisman | 1 | $4 |
| **Echo Pin**, **Toll Pin**, **Anchor Pin**, **Scribe’s Pin** | Mount the pin | 1 | $5, $3, $4, $5 |

The Alembic goes by the order cards are chosen, because the hand sorts itself and left and right aren’t the player’s to set. After the first card, the table says what the next one will do: “4 of Nature becomes a copy of the second.”

Burned cards visibly char, curl and crumble into embers. Copies from Quicksilver slide out from under the original, as if it had split like a bead of mercury.

### In the shop

A second shelf, the **Apothecary**, sits under the Curios, beside the Tomes. It holds two reagents, or three after a boss, which rerolls restock along with the Curios and Tomes.

A **specimen** is a single prepared card, such as a Runed 9 of Frost, that joins your deck. Only the Porcelain Deck finds them for sale. Specimens use only treatments and pins the player has unlocked.

### From an act’s second fight

Most of a deck’s changes come from **trophies**. The second enemy of each act leaves three, and the player makes one of them to cards laid out from the deck. A trophy does what its reagent does on more cards: Salts reach 4, the Whetstone 3, and treatments, pins and Quicksilver one more than usual. Brimstone and the Alembic are never offered, since a trophy only adds. The three are always of different kinds.

The deck view (the deck pile, or V) shows every card with its treatment at rest. Inspect a treated card to read what it does. Between fights it shows the whole deck. That is where the player checks what their collection has become.

## How it plays

- **Steering toward a hand.** Salts thin your deck toward one element for flushes, while Quicksilver and Alembic build up a rank for Four and Five of a Kind. Brimstone cuts what you don’t want.
- **Stacking on the cards you play.** Treatments and pins make individual cards worth building around. An Echo-pinned Runed Ace is a small engine.
- **Planning around enemies.** Infusing toward a boss’s weakness, or a Chimera to dodge resistance, gives traits and affinities more counterplay.
- **Hand management.** Talismans reward keeping cards back. Toll Pins reward discarding. Anchor Pins promise an opening.

### With existing systems

- **Nacre Deck** redraws every element each fight, which would erase Infusions. Infused cards keep their element on the Nacre Deck, so its puzzle becomes deciding which cards to fix in place.
- **Lodestone Deck** pairs naturally with Salts.
- **Curios that change the deck** each ask for a different play. Overgrowth Idol turns the highest Held card to Nature whenever Nature scores, so a deck slowly grows over. It first turned the next scoring card, but a sorted hand puts Fire before Nature, so it asked for dragging instead of thought. Field Press gives the matching Salts for each fight's first Pure Discard: throwing away one element is what lets you turn other cards into it. Carving Knife removes a card discarded alone. Wax Seal copies the card that wins a fight as a Solo. Silver Thimble turns the highest untreated card held at a win into a Talisman, so it never paints over a better one. Essence Extractor strips the treatments that score and grows for each, and is the only thing that turns a Fossil back. The last card in the deck is protected.
- **Crystal** builds start two ways, from any deck. Obsidian Urn opens each fight by turning the lowest untreated card in hand to Crystal, for good. Glazier’s Kiln fires the highest untreated card of each fight’s first Discard, so a better card means giving it up now. Glass Cat grows for each one broken. The Kiln used to stop Crystal shattering, which did nothing without glass and took away its risk with it. The question is how to fit that card into a hand that scores it, and a low card is no great loss when it shatters.
- **Other Curios** reward different investments. Letter of Provenance rewards treated cards, Pincushion rewards pins, Assayer’s Scale pays more for Gilded cards, Dragon in Amber repeats Fossils and Red Thread rewards keeping matching ranks in hand.
- **Bone Garden** turns a destroyed card into a Fossil for the next fight, whether it shattered, burned, was cut or was torn away. The card keeps its place in the deck but not its rank or element, so Crystal still costs something and burning no longer thins the deck. It feeds Dragon in Amber.
- **Unlocks**: the Apothecary opens after an act’s second fight is first won. The Petrifying Draught, Chimera Blood, Warding Thread, Alembic and pins each have a condition that teaches what they are for. See [the run structure](RunStructure.md#curio-unlocks).

### What a player needs to learn

One new object (the satchel), one new shelf, and a short list of materials whose looks suggest their effects. Exact numbers appear on inspection: pick up a single treated card and its name and rule take the hand name’s place.

## Open question

Do reagents feel good mid-fight? That is for the owner to say. Is a first run with the Apothecary too easy? The bot can answer that with `--only=first`, with and without `--reagents=off`.
