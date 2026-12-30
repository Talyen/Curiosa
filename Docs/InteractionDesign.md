# Curiosa interaction design

**Make the action clear. Leave the outcome to the player.**

Curiosa should feel like sitting at an enchanted card table, not filling out a web form. Attention belongs on the cards, the opponent, and the decision in front of you. Empty felt gives objects room to breathe and gives played hands somewhere to land.

## Information boundaries

Before putting anything on screen, decide whether the player should know it at all. Progressive disclosure applies only to intended information; suspense is a feature.

| Moment | What belongs here | Examples |
| --- | --- | --- |
| **At rest** | Actable objects and current resources | Cards in hand, enemy name/affinities/health, plays and discards left on their buttons |
| **While acting** | Confirmation of input | Selected cards lift; hand name, level, and starting Power/Mult appear |
| **On inspection** | Details worth an intentional look, attached to the object | Enemy trait rules, Curio effects and live counters, remaining deck |
| **After commitment** | Cause and effect, step by step | Scoring cards pulse, Curios flare in order, total flies and lands, health drops |
| **Withheld** | Suspense and player judgment | Final damage total, lethal indicators, redraw odds, hidden crate contents, unseen shop offers, draw order, undiscovered secret hand names |

Never leak withheld information through a tooltip, sound, vibration, button glow, sort order, or accessibility label.

## Core principles

- **No instructions on the table.** Never write "Pick up to 5 cards", "Tap to buy", or "Drag to reorder" on the play surface, even on a first run. Teach through how objects look, stir, and respond. Rules, costs, and states are fine as plain facts attached to an object ("Holds 3 Curios. You keep one."). Controls live only in How to Play and Options.
- **Act through the object itself.** Lift selected cards, leave a gap when a Curio is bought, drain the health bar on impact. Avoid separate selection panels, receipts, or combat logs.
- **One press commits.** Buying, selling, using, and starting take one press on the object itself. Never add "Are you sure?" modals (only erasing the entire profile asks first). If a press ends or costs something unseen ("Ends your run in Act II"), state it beside the button beforehand.
- **A slip costs nothing.** Where one press spends or gives something up, make it reversible and leave the press alone. Undo is better than a question, since only the mistake pays for it. It ends where something unseen has been revealed.
- **Easy to undo before committing.** Selection changes freely, survives sorting and inspection, and clears cleanly on a bare-felt tap (ignoring stray taps a few pixels off a card; a second tap restores the cleared hand).
- **Plain language for rules.** Use concise shorthand where nothing is lost ("+4 Mult per Pair"), but write costs and rules as clear sentences ("Curios cost $1 more", not "Curios +$1"). Always name elements in colored words, never by sigil alone, and state who is helped (Weak / Resists) and how long an effect lasts.
- **Keyword reminders.** Lead with the effect in bright body text. Spell out simple conditions when that saves a definition. Reserve the smaller, muted footer for unfamiliar conditions or a treatment the choice introduces. Keep costs, timing and current values in the effect even with reminders off. How to Play illustrates the keywords in `glossary.ts`.
- **One home per fact.** Prices sit under goods, remaining uses sit on Play/Discard, and empty inventory controls hide when unused.
- **Reveal systems when met.** Don't show locked shells for mechanics the player hasn't unlocked yet. New Run deals immediately until there is a deck or an Omen to choose; Daily Deal waits for a finished run; categories join the Collection with their first item.
- **Progress keeps itself.** Never mention "Save" or "saved" in UI; only note when browser storage is unavailable ("Session only").

## Spatial grammar: felt vs. paper

**Things you play lie on the felt. Things you read are paper. Places you go are dealt.**

- **Felt:** Cards, Curios, the satchel, opponents, the score, and the deck viewer (`.is-felt`). No boxes or panels around played objects. Each act recuts the felt tokens (`room.css`): emerald, midnight blue, oxblood, then slate for Endless, with bosses lighting the room in their portrait's palette.
- **Dealt:** The pause menu, This Run, How to Play and Options are each one of the deck's cards, thrown down large, whose painting becomes the room. [Dealt screens](DealtScreens.md) holds the rules for the look, its motion and where else it may go.
- **Paper:** Enemy inspect plates (`paper.css`). Set sheets like catalogue pages using hairlines and typography rather than nested boxes or chips. Differentiate effect numbers by color alone (indigo for Power, rose for Mult, kept distinct from Frost cyan and Fire orange). A poker hand is a keyword: `RichEffectText` finds its name and sets it in citrine (`--hand-text`), so put any copy that can name one through it.
- **Collection:** Everything found is listed down one side, each collection under a painted banner with its name, and one piece is held on the other. On an upright screen the piece stands above the list. One collection is open at a time and scrolls under its banner, with no pages. A banner's gray painting gets its color back from left to right as things are found. That is the only progress shown, with no counts or bars. A collection without a whole to find (Treatments, Pins, the Bestiary, Enemy Traits, the Ledger) is always in full color. What isn't found is the same whole picture in gray and says what earns it. Nothing is marked new. The magnifier looks through everything by name, effect or collection. A house at the upper right leads to the main menu, and Escape leaves a search first. New Curios must join a set in `src/collectionSets.ts`, and a new collection needs a banner.
- **A piece in hand:** It flies out of its place in the list and back again, and leans toward the pointer. A Curio stands in the room it was painted in and steps out of its card. Everything else stands in its collection's room. A swipe passes to the next, on into the following collection. At the end of a run, a press holds a find up on a panel of its own in the same way.
- **How to Play is played (`HowToPlay.tsx`):** It lays out the real hand, buttons and score. Choosing a hand raises the cards that make it, and Play counts them to the total. Keep sentences only for what the cards cannot show.

## Combat and scoring

- **The hand owns the near edge.** Only cards, Play, and Discard sit at the bottom. Sort, Deck, Guide, and Pause sit in the upper-right as uniform plain icons (Sort first, leaving with the hand so the others never shift). Cards scale up to fill available space.
- **Selection vs. scoring:** Every selected card lifts to the same height in full color (whether for Play or Discard). Highlight the scoring subset from the score engine's actual list without dimming or dropping extras. Choosing cards lights matching Weak/Resists lines and lifts Curios that will trigger.
- **The preview stops at starting numbers.** Show hand name, level, and base Power/Mult. Never sum cards, Curios, or affinities before commitment.
- **First-run nudges (`useNudge.ts`):** An untouched first hand gently lifts card by card; when card or Curio order matters, items sway evenly until the player reorders one (never hinting which is best). On a player's first run, label Power and Mult beside the counting numbers and linger briefly on the first two hands.
- **Counting and impact:** Spent plays/discards deduct immediately. Played cards score left to right, then held Talismans, then Curios left to right (How to Play shows this order). A card that multiplies holds the count longer, so it reads as acting before the Curios. Each active Curio lifts in place and shows its addition (growing Curios show their current count on inspection and flash new values on growth). Power and Mult climb. Then Mult strikes Power, and Power itself counts up to the total, turning from blue through rose to gold (`climb.ts`); an affinity strikes it a second time, and a resisted one knocks it back. The total holds for a beat and flies into the opponent. Flash, recoil, sound, and health loss happen together on contact. Heavier hits scale up impact; only the heaviest shake the table. A multiplication swells the Mult by how much it multiplies (`times` in `ScoreEquation.tsx`), so ×3 lands harder than +4. A hand mostly of one element leaves that element's mark across the portrait (`ElementScar.tsx`): ice cracks, flames, briars or tears in the air. A light hit leaves a faint one and a mixed hand none.
- **Lethal blows:** Never telegraph a kill before contact. On the finishing hit, the opponent hangs at full recoil, loses its light, then topples. Damage past its last health throws it farther and lands deeper, up to eight times over. It pays nothing: overkill is a show, and gold for it would reward builds that are already ahead.
- **Opponents, traits, and threats:**
  - The opponent stays solid (never dimmed/disabled) while a hand scores.
  - It bristles at each step of the count, more as the count climbs. This follows the numbers on the felt and never its health, so it can't give away a kill.
  - As plays run down, the opponent edges closer and the table darkens.
  - A trait's full rule appears once on arrival until the first action; afterward its name stays and opens the full rule on inspection.
  - Threats sit in a wax-sealed crest on the portrait's top edge (never covering the art) and mark affected cards or Curios in place. A marked card wears a small copy of that seal in its lower left corner. What an enemy may draw on a card is set out in [Enemies](Enemies.md#abilities). Stopped threats cross out on hit; delayed boss threats keep their mark with a red-filled seal.
  - Boss health bars are visual-only (numbers live in tooltips/inspection) and empty fully before the card flips into its next phase. Normal bars mark stages with notches.

## Shop, routes, and rewards

- **Goods on the felt:** Everything for sale is one size of card, named by shelf: Curios, the Charter and the crate above, reagents and Tomes below, appearing only once unlocked. `shop.css` makes them as large as the room allows for however many there are, and a place stays empty once its goods are gone. The shopkeeper stands beside them (across the top on an upright screen) with Reroll at hand, and a boss that is next waits above the way forward. Prices sit beneath each item, muted and shaking if unaffordable. On a touch screen a tap reads them. During a first run, Curio-only shops show rules beneath the prices wherever there is room.
- **Finishes are the picture's material:** A Curio's finish leads its name, drawn in that material (`{f:Lustrous}` in rules and titles), and changes the art alone, never a border, ring or glow around the card. Each has its own look and motion: Lustrous is mother-of-pearl rippling in Power's indigo, Radiant is rose light turning behind the subject in Mult's color, and Weightless hangs loose in its frame while a paler copy lifts off it. Each needs a layer that shows on pale art as well as dark. Review them at `/?specimens`.
- **The boss waits:** In the last shop before it, the boss's portrait stands across the table with its move, Weak and Resists, and flies to its seat when the fight begins. Where there is no room for the picture (phones, short windows, or a fourth Curio on the shelf), the way forward names it (“Face the Frostwarden”) and This Run holds the rest.
- **Zero-shift purchasing:** Bought goods fly to their destination (`flight.ts`: shelf, satchel, deck, or book) and leave a gap so double-taps never buy the wrong item. Empty shelf/satchel slots are faint outlines; tapping a new item when full shakes it and lights sell prices (half value) under owned items (full price if just bought).
- **Carried across the table (`useShopDrag.ts`):** Goods can be dragged to the player's side to buy them, and Curios or jars to the shop's side to sell them. A price turns gold only while letting go would make the deal, and anywhere else the thing goes back where it lay. The drag presses the object's own button, so a press, a key and a controller all make the same deal. Under a finger a tap reads anything on either side and only a drag deals, because one tap kept buying goods the player meant to read. The goods being read lean toward the player's side and the free place they would take lights (the whole shelf, for what takes none), which shows where to carry them. The exception is a full shelf: its lit prices sell by a tap. Keys, controllers and screen readers still press.
- **Taking a deal back:** Undo stands where Sort does in a fight, only while there is a deal to undo (`Z`). It steps back through purchases, sales, Tomes, Charters, cards and crate picks exactly. A reroll, opening a crate, using a reagent or leaving ends it. Whatever was bought in this shop also sells for its full price until a reroll or the next fight. Without that limit, buying before every reroll would hold goods for free.
- **Tomes, crates, and reagents:** Tomes show current and next hand values plus times played this run. Opening a crate replaces the shop shelf with three choices ("You keep one.") while leaving the way forward waiting. Using a carried reagent mid-shop borrows the center table (or a phone sheet) to lay out 7 deck cards.
- **Dedicated decision screens:**
  - **Trophies:** Three offers and seven deck cards share one screen; nothing commits until Change Cards.
  - **Meetings:** Portrait, full terms, and Walk On; touched cards transform in place.
- **This Run:** Always accessible from the top-left pill or the pause menu. It holds the opponents met and ahead, every card left to draw, the act boss, Curios, deck rule, Omens, Charters, bargains, leveled hands and the seed.
- **Run end:** A run ends on the table where it was fought, never on a separate painting. On a win the winning hand is dealt into the place the last boss left and the room warms. On a loss the opponent stays where it stood, with the health it had left, and the last hand lies before it. The Curios carry across from the fight. A row of portraits shows everyone met, up to where the run ended. Everything the run found is dealt out beneath, in gray as the Collection showed it until then, and its color comes in as it lands. A new system says what it brings. A press holds a find up close with its effect and the deed that earned it. When there are finds, the opponent, the portraits and on small screens the last hand give up room to them. The next action stays pinned at the foot and never waits on any of it.

## Motion, sound, and launch

- **Continuity over teleporting:** Nothing blinks in or out. State changes rise in, fade out, or slide via `Settle`. Shared elements (Curios, reagents, chosen opponent) cross screens via `data-keep`. Whole hands deal from the player's edge as a fanned packet; refills toss in one by one (`deal.ts`). One screen clears cleanly (under 250 ms, scaled by speed) before the next deals.
- **Hover and tooltips:** Use the motion tokens (`--lift`, `--tint`, `--press-time`, `--spring`, `--arrive`) and keep shadow stacks identically ordered across states. Hovering never adds, brightens or recolors a border, outline or ring: things answer the pointer by moving, or with a slight change of fill or text color. Rings and border colors are for state (selected, refused, braced) and keyboard focus. Under a mouse, cards/goods tilt subtly (`tilt.ts`), never on touch, drag, or reduced motion. Only one tooltip exists at a time: it grows from its target after a brief initial delay, swaps immediately between neighbors, ignores a stationary mouse until it moves, and vanishes on leave. Sheets exit in half their entry time.
- **Compositor-only motion:** Animate only `transform` (`translate`, `scale`, `rotate`) and `opacity`. Never animate layout or paint properties (`box-shadow`, `filter`, `height`, `top`, `mask-position`, `background-position`), never run two animations on the same element simultaneously, set per-stop timing functions on multi-stop keyframes, and drive all motion by wall clock rather than frame count. Enforced by `npm run audit:motion` and CI's `npm run motion`; measure frame drops only on a quiet machine with `npm run perf:gate`.
- **Immediate title:** Show the playable title menu and card fan right away with no opponent. Load art in idle batches. After 2.2 s of idle on an unfamiliar build, `Launch.tsx` may silently rehearse shaders behind the cloth (first fight first), yielding to pointer movement and cancelling instantly on any press.
- **Audio and haptics:** Tie sounds to animation starts, never separate timers. Keep button clicks (`press.css`) and sheet rustles (`useModalDialog.ts`) quieter than combat. Music (`music.ts`) tracks the act/boss, gives each boss its own song with the words sung along the foot of its portrait (`BossLyrics.tsx`), muffles in shops, opens on the final play, and ducks for hits. Haptics (`haptics.ts`) confirm presses and hit weight, never carrying unique information.

## Layout and accessibility

- **Supported screens:** Design for phones held upright (320×540 to 440×956) or sideways (740×340 and larger), tablets either way up (601×962 and larger) and computer windows from 1280×600 to 4K and 3440×1440. This aims at about 90% of players, from 2026 usage figures. Keep 320 wide: it is mostly modern phones set to larger text. Neither way of holding a phone is the lesser one: a change to the table is finished when it works in both. Folding phones and smaller windows are best effort, so don't test them or shape a design around them. The sizes checked are listed in `scripts/layout.mjs`.
- **A phone on its side:** It is held by its two ends, so Play and Discard stand under the right thumb, reagents under the left, and the hand between them (`sideways.css`). Height is what is scarce there, so give it to the opponent and never spend a row on controls. Both ends keep clear of the camera cutout.
- **Never scroll the game:** The table must fit every supported viewport without page scroll, scaling down via `viewport.ts` on tiny phones if needed. Only variable-length lists (the Collection's shelves, reading sheets, long unlock/Omen lists, sideways touch racks) may scroll inside their own container. Verify with `npm run layout -- --check` (and `--full` / `--large`).
- **Sight and input parity:** Larger Text and High Contrast (`sight.css`) flow automatically when styled with `tokens.css`. Never rely on hover alone for essential rules, pair color with shape or motion, honor reduced motion, and keep every action reachable by touch, keyboard, and controller (`src/input.ts`).

## Reviewing an addition

Before shipping any UI change:
1. Name the player decision it serves, and verify whether you can solve it by removing or adjusting an existing object first.
2. Check untouched, selected, committed, and settled states on both desktop and phone.
3. Verify the player can tell what they selected, what they spent, and why the outcome happened, without the UI solving the choice for them.
4. Separate confusion ("I didn't know I could discard") from doubt ("I wasn't sure I should"). Fix the first; protect the second.
5. Have a fresh [AI player](Playtest.md#the-ai-player) play it from the screen alone if it changes rules or first-time readability.
