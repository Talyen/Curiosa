# Curiosa interaction design

**Make the action clear. Leave the outcome to the player.**

A player holds two pairs and has one play left. They can see how much health the enemy has left, what each of their hands starts from, the cards in their hand and the discard they could spend. Is this enough, or should they chase a full house? That moment of doubt is part of the game. A glowing Play button that guarantees a kill answers the question for them, even if the screen contains no extra words.

Curiosa should feel like sitting at an enchanted card table. The player’s attention belongs on the cards, the opponent and the choice in front of them. Empty felt gives those things room. It also gives a played hand somewhere to land.

## Decide what the player should know

Before designing a surface, decide whether the information belongs to the player at all. Progressive disclosure applies to the things we *want* them to know. Some things are theirs to infer, discover or risk.

| When | What belongs there | Example |
| --- | --- | --- |
| At rest | What the player can act on and the resources they can spend now | Cards in hand, the enemy’s name, affinities and remaining health, plays and discards on their buttons |
| While acting | Feedback that confirms their input | Cards lift into a selection. The hand’s name appears with the two numbers it starts from. Changing the selection changes both. |
| On inspection | Details worth an intentional look, attached to the relevant object | Inspect the enemy for what its traits do. Focus a Curio for its effect. Consult the deck for remaining cards. |
| After commitment | What happened and enough of the cause to learn from it | Scoring cards pulse in turn, a Curio flares, the hit lands and health falls. Then the table settles. |
| Left to discovery | Outcomes, opportunities and deductions that create suspense | What this hand will deal in total, whether it will finish the fight, calculated redraw odds, opponents beyond the next fight and the act’s boss, unseen offers and draw order |

The last row is a design choice. Moving a spoiler into a tooltip still gives the answer away. Apply the same test to sound, vibration, button color, animation, sorting, accessibility labels and disabled states.

## Let the table do the work

- **Prefer the object itself.** Lift a chosen card. Leave a gap when a Curio is bought. Let a hit move the health bar. A separate selection panel, receipt or combat log needs its own reason to exist.
- **Use timing as part of the layout.** A brief effect can borrow the center of the table, teach one relationship and disappear. Give the player time to follow the sequence. Keep the settled state quiet.
- **Give each fact one home.** Keep a price next to its purchase and a remaining use on its action. Hide an empty inventory control when there is nothing to inspect or manage.
- **Make ordinary actions easy to undo.** Let players change a selection freely before committing. Preserve it through sorting and inspection. Keep nearby targets still when something disappears.
- **Use words where precision matters.** Costs, irreversible choices and unusual rules deserve plain language. A symbol that requires guessing can be more distracting than a short verb. Diegetic presentation serves comprehension.
- **Protect access to intended information.** Support touch, keyboard and assistive technology. A hover-only explanation cannot carry an essential rule. Use shape or motion alongside color and preserve meaning with reduced motion. A shortcut can be optional. A required action must be discoverable.

## What Curiosa looks like

**Things you play lie on the felt. Things you read are paper.**

- **On the felt:** cards, Curios, the satchel, the deck, the opponent and the score. They have no panels around them. The deck viewer, the pause menu and the cabinet belong to the table too, so they sit straight on the darkened felt (`.is-felt`).
- **On paper:** the guide, options, a run’s summary and an opponent’s plate. `paper.css` re-inks the shared tokens inside a sheet, so components keep using the same names. Set a sheet like a page in a catalogue: names, rules and hairlines, without chips or boxes inside boxes.
- **Curios act where they lie.** They lie in one row that reads from left to right as they trigger, on both sides of the opponent where the window is tall enough and beside it otherwise, and can be dragged into another order. The one that is acting lifts and shows what it adds. In the shop, pick one out to sell it. One that keeps count says where it stands (“Now +12 Mult.”), so nobody has to keep the count for it.
- **The preview stops where judgment starts.** A chosen hand shows its name, its level and the two numbers it starts from, in the colors the count uses. It never shows a total, or what the cards, Curios and element will add: those are lit, not summed. The opponent’s remaining health is a plain number on its bar, so a player who wants to work it out can. Keep the total out of labels and tooltips too.
- **A hit has one number.** The hand’s total leaves the felt and lands on the opponent. The flash, the recoil, the sound and the lost health all happen as it lands. Heavier hits are larger and throw the opponent further, and they sound deeper. Only the heaviest move the table.
- **The last hit is its own moment.** The opponent hangs at the far end of the blow, the light goes out of its picture, then it topples and lands. Nothing hints at it before the total lands.
- **An effect points at its cause.** Choosing a card that meets the opponent’s weakness or resistance lights that line under its name. Curios that would act on the chosen cards rise and light too. A Curio that remembers a discard names what it caught as the cards leave, then waits. When the element is counted, its sigil sits beside the multiplier, the cards that struck rise and the resisted ones sink.
- **A trait is said in full once.** Its rule stands where the hand’s name goes as the opponent arrives, until the first play or discard. After that only its name stays, and opens the rule again. The smallest phones have room for the name alone.
- **A new player gets three lines of help**, on the first run and until they have won a fight. How to begin, what a discard is for, and that the last play must win. The first two belong to the opening fight; the last holds for the whole first run. They sit where the hand’s name goes and give way to it. One more waits until Curio order matters, and leaves for good once the player has moved one.
- **The first count names its numbers.** Until a new player’s first run is over, Power and Mult are written beside the two numbers as a hand scores (beneath them on an upright phone), clear of the rising cards, since every Curio and Tome speaks in those words. The first two hands also linger on the count as it opens and before it lands. After that the colors carry it.
- **The guide shows before it tells.** Each poker hand is five small cards, with the ones that don’t score faded. The rules are a Pair worked through to its hit, the four elements, and the nine fights on their line. A sentence stays only for what a picture can’t say. `GuideFigures.tsx` draws them.
- **A spent thing leaves at once.** The play or discard comes off its button as it is committed, and gold from a card reaches the purse as that card scores.
- **Sorting sits beside Play**, close to the hand it rearranges. Where there is no room, one button in the corner takes its place.
- **The hand is the biggest thing you can touch.** Cards grow with the window until they reach the sort control or the opponent’s name. Check a five-card play too, since the unplayed stacks move out to make room.
- **The opponent stays solid while a hand scores.** It can’t be pressed then, but it should never look disabled as the hit lands.
- **Systems appear when they’re met.** The Daily Deal waits for a finished run, New Run deals at once until there is a deck or an Omen to choose, and each cabinet shelf waits for its first item. Never show an empty or locked version of something the player hasn’t come across.
- **A question takes a place that is already there.** Confirming something swaps in for the control it questions, so nothing else moves. The safe answer has the focus and, on New Run, lies under the pointer, so pressing twice can’t lose a run.
- **Each act has its own table.** Emerald, midnight blue, oxblood, then slate for Endless. `room.css` recuts the felt tokens, so panels and outlines follow. A boss lights the room with the colors of its portrait, and arrives from above the table.
- **The danger closes in.** The fight is lost by running out of plays, so each one spent brings the opponent closer and the dark further in from the edges. It repeats what the Play button already counts, and never says whether the next hand is enough.
- **Goods lie on the act’s own table, with the price beneath.** No panel or cloth of their own. A price the purse can’t reach is muted. Names and effects appear when one is picked up. Tomes keep their titles, as books do. Curios lead, large. The rest lie in one row beneath, grouped under a word that says what they are, and a group appears only once its goods can be sold.
- **Choosing an opponent is choosing a hand.** Two stand side by side with what they’re weak to, what they resist and what they pay, and the chosen one says what its traits do. They are there from the moment the shop opens, since what to buy depends on who is next. Where there is no room beside the goods, Next Fight opens them first.
- **Goods hold still.** The right of the shop is one fixed place for whatever matters now. At rest it shows what lies ahead: the boss at the end of the act, the terms for raising the stakes, and the way forward. When something is picked up, it takes that place, large, with what it does and what can be done with it. On a phone the same place is a sheet that rises from the bottom, so its buttons are always in reach. The goods never move for it.
- **The cabinet is a room, not a sheet.** Its shelves are named on the left with how full they are, what stands on one fills the middle, and whatever is picked out is shown large at the right, in the same place as in the shop. What is still to find keeps its own place among the finds, so the gaps show. How to find it is said there, not under every silhouette.
- **A bet states its terms before it’s made.** Raising the stakes says what it costs and pays beside the switch. Never leave that to a hover, which a phone doesn’t have.
- **Room to carry more is drawn, not counted.** Empty places on the shelf and in the satchel are faint outlines. When either is full, a new one can be bought by trading one in: the shop lays out what is carried with what each would bring, and the button names the difference. Carried reagents sell for half their price as Curios do.
- **A Tome shows both levels.** Its card says what the hand is worth now and after, and how often it has been played this run.
- **What changes hands travels.** A bought Curio or reagent slides from the shelf to its seat. A specimen goes to the deck, a Tome to the book of hands and a sold Curio to the purse. It makes its own sound as it lands, after the coin. `flight.ts` holds these moves.
- **One screen clears before the next is laid.** A won fight has three beats: the opponent falls, the bounty pours into the purse, then the goods are dealt. Every opponent is dealt onto the table with some weight, an elite with more. Don’t make the player wait: each change stays under a fifth of a second and follows the game speed.
- **Every touch gets an answer.** Whatever can be pressed gives a little under the finger and makes a small sound, and so does putting it back. What can’t be done knocks dully. A press on the empty felt with nothing chosen stays silent. Small controls share their press in `press.css`, and sheets share their sound in `useModalDialog.ts`. Keep these quieter than anything a hand does.
- **The end of a run fills the room.** Its painting is the backdrop, with the hand that won laid across it and the Curios beneath. What the run added stands at the right, where the shop and the cabinet show things. The way forward lies under that and never scrolls away.
- **What was earned is set down, not listed.** At the end of a run each unlock lands on the page in turn, and the notes climb as they do. A goal the player chose comes first and rings fullest. The way forward is there from the start, so nobody has to sit through it. In the cabinet, what is new turns its face up when its shelf opens.
- **A sound belongs to a movement.** Where both start from the same moment, let the sound follow the animation’s own start and not a separate clock.
- **Vibration follows the hand.** On phones that have it, every button ticks, a commitment presses and a hit lands by its weight. It never carries news on its own, and Options turns it off. `haptics.ts` holds the patterns.
- **A win is a trophy.** The hand that ended the run is laid out with the Curios that carried it.
- **Everything fits.** The game never scrolls, at any size people play at. A screen that runs out of room closes up, moves things or shows less at once. A phone too small even for that shows the whole table a little smaller (`viewport.ts`). Only a list with no fixed length may move inside its own frame: the cabinet’s shelves, a sheet that is read, a long set of unlocks or Omens, and the racks that slide sideways under a thumb. `npm run layout` opens every screen at every size it lists and fails if anything scrolls, is cut off or is covered. Give it each new screen, and don’t let another place scroll without a reason beside it.
- **Move with `transform` and `opacity`.** A production build should hold 60 frames a second, with only stray drops when the processor is slowed four times. Measure with `npm run perf`, which plays the production build, because React’s development build adds hitches that players never see. Time every move by the clock and never by counting frames, so it runs the same at 60, 144 or 240 hertz.
- **Nothing is drawn for the first time in a fight.** A graphics card stalls the first time it meets a new kind of drawing. So the first launch of each version waits behind a loading screen (`Launch.tsx`) while the artwork arrives and `Rehearsal.tsx` plays each effect once, out of sight beneath the cloth. `Swatches.tsx` covers the ways the browser can draw the same thing differently from one moment to the next. Later launches go straight to the title. Add any new effect, room or panel to the beats, then check with `npm run perf -- --built --settle=0`, which lists anything still built during play, and `npm run perf -- --cold --settle=0`, which measures a first visit.

## How to judge an addition

Start by naming the decision we want the player to make. Watch someone play without narrating the interface. Distinguish “I didn’t know I could discard” from “I wasn’t sure I should discard.” Fix the first. Protect the second.

Try removing something, changing its timing or making an existing object respond before adding another element. If a new element survives, explain what the player would misunderstand without it, where it belongs, and when it goes away.

Review the untouched table, a tentative selection, the moment of commitment and the settled result. Compare the same deal on desktop and phone. Check that a player can tell what they selected, what they spent and what happened. Check just as carefully that the interface hasn’t made the interesting decision for them.
