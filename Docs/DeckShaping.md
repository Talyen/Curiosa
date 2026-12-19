# Deck shaping

**Your deck is a collection. Shape it the way a collector would: treat specimens, mount them, cut what doesn’t belong and cultivate what does.**

Without this, a run’s 52 cards never change and every build comes from Curios. Deck shaping adds the missing layer: permanent changes to individual cards. It aims for the depth of the genre’s best deckbuilders while keeping each piece explainable in one sentence, and each change visible on the card itself, both at rest and when it acts.

Status: both slices are built.

Review the visuals at `http://localhost:5173/?specimens` during development.

## Principles

- **A change is a physical thing done to a card.** Gold leaf is pressed on. Acid etches lines. A pin goes through the corner. The player should be able to guess roughly what a treatment does from what it looks like.
- **The mechanic follows from the material.** Gold is worth money. Glass is strong and fragile. Stone has no element. If a mechanic needs a paragraph to justify its theme, change one of the two.
- **Readable at rest, vivid in action.** Each change has a quiet resting look that reads at phone size, and a moment in the scoring sequence where it visibly does its job. No change lives only in a tooltip. Inspection adds the exact numbers.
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

Crystals always score after the other cards, so sorting the hand never changes the damage.

| Treatment | Rule | Theme | At rest | When it acts |
| --- | --- | --- | --- | --- |
| **Gilded** | +$1 when it scores. | Gilt is worth money. | Gold-leaf frame, worn through in places | A coin lifts off the card and arcs away with “+$1” |
| **Etched** | +25 power when it scores. | Acid-cut lines add weight and bite. | The picture becomes a grey engraving under fine crosshatching; the index keeps its color | The lines fill with blue light (power’s color) and the badge reads larger |
| **Runed** | +4 Mult when it scores. | Inked runes channel force. | A dark margin down the right edge, inked with red runes | The runes ignite in red (Mult’s color), one after another |
| **Crystal** | ×2 Mult when it scores. It cracks; a cracked Crystal shatters the next time it scores. | Glass is strong and fragile. | Translucent glassy sheen; a visible crack once used | A bright ring, then a crack spreads across it, or it bursts into shards and leaves the deck |
| **Fossil** | No rank or element. Scores with any hand, for +50 power. | A petrified specimen: solid, but no longer itself. | Grey stone with an ammonite imprint; rank and sigil erased | Lands with a heavy thud; dust shakes loose |
| **Chimera** | Counts as every element: completes any flush, strikes any weakness and is never resisted. | A creature stitched from all four. | The four elements’ pictures of its rank, stitched together, with a four-color sigil | The quarters flash in turn |
| **Talisman** | ×1.5 Mult while it stays in your hand. Played, it scores as a plain card. | A charm works by being kept close. | Red thread wound around the card, holding a charm | Stays in view below the hand being scored, then glows and pulses |

Fossil and Chimera are rare because they change how hands form.

- A Fossil never helps a pair, a Straight or a Flush, but it always scores. Its power counts as a treatment, so Warded and Thick Hide leave it alone. Stone can’t be infused, sharpened or treated again, only pinned, copied or burned.
- A Chimera fixes flushes. For effects that count different elements, such as the Prismatic Lens, it stands in for one of them, not all four.

### 3. Pin: how the card is mounted

A specimen is pinned to its board. At most one pin per card, shown as a pin head at the top edge. Pins trigger on events rather than on scoring math, which keeps them easy to tell apart from treatments.

| Pin | Rule | Theme | When it acts |
| --- | --- | --- | --- |
| **Brass Pin** | Scores twice. A fresh Crystal cracks, then shatters. | Pinned twice over, it counts twice. | The card pops, settles, then pops again while the pin glints |
| **Copper Pin** | +$2 when you discard it. | Copper is the coin of small trades. | A coin flips from the pin as the card leaves |
| **Iron Pin** | Always in your opening hand. | Pinned at the front of the cabinet. | Dealt first, sliding in ahead of the rest |

## Getting changes: reagents

**Reagents** are single-use preparations bought in the shop and carried in a **satchel** with two slots. During a fight, tap a reagent, select its targets in your hand, and confirm. It costs no play and no discard. The card changes on the spot, in your hand, with its animation. The change is permanent for the run.

Cards the reagent can’t change step back while it is in hand. Burning doesn’t draw a replacement until the next play or discard. A split card’s copy goes into the draw pile.

Using reagents only during fights is deliberate: it puts the choice in front of the cards you can see, and asks whether to use one now on this hand or hold it.

| Reagent | Effect | Targets | Price |
| --- | --- | --- | ---: |
| **Ember Salts**, **Rime Salts**, **Verdant Salts**, **Aether Salts** | Infuse with Fire, Frost, Nature or Arcane | Up to 3 | $3 |
| **Whetstone** | Rank +1. The Archmage can’t be raised. | Up to 2 | $3 |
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
| **Brass Pin**, **Copper Pin**, **Iron Pin** | Mount the pin | 1 | $5, $3, $4 |

The Alembic goes by the order cards are chosen, because the hand sorts itself and left and right aren’t the player’s to set. The table names the result before it is applied: “4 of Nature becomes Runed Queen of Fire.”

Burned cards visibly char, curl and crumble into embers. Copies from Quicksilver slide out from under the original, as if it had split like a bead of mercury.

### In the shop

A third shelf, the **Apothecary**, sits under the Tomes. It holds two reagents and, a little under half the time, one **specimen**: a single prepared card for sale, such as a Runed 9 of Frost, that joins your deck when bought. Specimens use only treatments and pins the player has unlocked. Rerolls restock it along with the Curios.

The deck view (Options, View Deck) shows every card with its treatment at rest and explains the treatments on the page. Between fights it shows the whole deck. That is where the player checks what their collection has become.

## How it plays

- **Steering toward a hand.** Salts thin your deck toward one element for flushes, while Quicksilver and Alembic build up a rank for Four and Five of a Kind. Brimstone cuts what you don’t want.
- **Stacking on the cards you play.** Treatments and pins make individual cards worth building around. A Brass-pinned Runed Archmage is a small engine.
- **Planning around enemies.** Infusing toward a boss’s weakness, or a Chimera to dodge resistance, gives traits and affinities more counterplay.
- **Hand management.** Talismans reward keeping cards back. Copper Pins reward discarding. Iron Pins promise an opening.

### With existing systems

- **Nacre Deck** redraws every element each fight, which would erase Infusions. Infused cards keep their element on the Nacre Deck, so its puzzle becomes deciding which cards to fix in place.
- **Lodestone Deck** pairs naturally with Salts.
- **Elusive** removes half the weakness cards for one fight. It never removes treated cards, so investment isn’t lost to a coin flip.
- **Curios** build on the layer. Curator’s Seal gives Mult for each treated or pinned card in the deck, and Pincushion for each pinned card that scores. Assayer’s Scale makes Gilded cards pay $3. With Glazier’s Kiln, Crystals crack but never shatter.
- **Unlocks**: the Apothecary opens after the first elite is defeated. The Petrifying Draught, Chimera Blood, Warding Thread, Alembic and pins each have a condition that teaches what they are for. See [the run structure](RunStructure.md#curio-unlocks).

### What a player needs to learn

One new object (the satchel), one new shelf, and a short list of materials whose looks suggest their effects. Exact numbers appear on inspection: pick up a single treated card and its name and rule take the hand name’s place.

## Building it

### Foundations

1. **Move run state out of `App.tsx`.** Done. `src/game/run.ts` holds a run and every move in it, tested and free of the screen. `App.tsx` saves each move’s result and animates toward it, and the balance bot plays the same moves.
2. **Give every card a permanent identity for the run.** Done. The deck becomes a list of cards with stable ids, a treatment and a pin. Each fight copies it instead of rebuilding from a template. Saves carry it.
3. **A specimen sheet** in development (`?specimens`). Done: every treatment, pin and reagent effect on drawn and illustrated cards, at rest and animating on a loop, at desktop and phone sizes. Visuals get reviewed here before they go into the game.

### First playable slice (built)

- The satchel, the Apothecary shelf and applying reagents from the hand.
- Salts, Whetstone, Brimstone, Quicksilver, Gold Leaf, Etching Acid, Rune Ink and Molten Glass.
- Gilded, Etched, Runed and Crystal, with their scoring beats.
- The deck view showing changes, and `npm run balance` teaching the bot to use reagents.

### Second slice (built)

- Fossil, Chimera, Talisman, Alembic, the three pins and specimens for sale.
- Unlock conditions for the rare reagents and the Apothecary.
- Four illustrated Curios that build on treatments and pins.
- Painted portraits for all 18 reagents, shared by the Apothecary, Satchel, Cabinet and specimen sheet.

### Later

- Playtest whether reagents feel good mid-fight, and whether a first run with the Apothecary is too easy.
