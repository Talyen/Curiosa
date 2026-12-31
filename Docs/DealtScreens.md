# Dealt screens

**The deck deals the screen.** The pause menu, This Run, How to Play and Options are not sheets laid over the game. Each is one of the deck's own cards, thrown down large, and the whole screen takes on that card's painting. The owner chose this over paper inserts, reference cards, felt menus and painted scenes, which read as ordinary menus with a texture on them.

The owner then approved the look for meetings, trophies, enemy details and the Daily Deal on 2026-12-30, after comparing each with the screen it replaced.

Read this before changing those screens or bringing the look to another part of the game. The code is in `DealtMenu.tsx` and `DealtMoments.tsx`, with the art in `src/assets/menu/`.

The title (`MainMenu.tsx`) is a hand of the same cards, one to each choice: the orca for Continue, the walnut dragon for New Run, the paper crane for the Collection, the Queen for How to Play, the mantis for Options and, where there is one, the Fire King for Quit. The chosen card stands up out of the hand and the room becomes its painting. How to Play and Options are dealt from the very card the title is holding, and it goes back when they close. Leaving a run brings the walnut dragon with you. Everything a card is made of, its shade included, sits inside the part that flies in, so no outline or shadow waits on the table before its card comes.

New Run (`RunSetup.tsx`) borrows the look: the chosen deck’s back is held up large in a room of its own cloth, then goes to the table to deal. Its art is in `src/assets/setup/`, and [the run guide](RunStructure.md#decks) says what the screen may ask.

## What makes it work

- **One card leads.** Each choice belongs to one card with a reason to be there. The orca breaches for Resume, the dragon watches for This Run, the Arcane Queen teaches, the mantis plays for Options, the walnut dragon sleeps at the Main Menu and the Fire King's candles measure Restart. Choosing another item throws its card onto the pile.
- **The card makes the room.** The background is the card's own painting, enlarged and out of focus, and the text takes its color from it. There are no panels, frames, boxes or felt. Words sit straight on the room.
- **Type is large and few things are said.** Names are set at display size, slightly turned, with a dry brush stroke behind the chosen one. The size is what lets one layout work on a phone and a wide desktop.
- **The painting moves, not the furniture.** One part of each picture does one thing that suits it: a breach, a glance, a bow, a breath, a flame. It happens once on arrival, then rests with small idle life. A picture that is still at rest is better than one that loops.
- **Pressing goes into the picture.** The screen that opens comes out of the card. The view goes through the dragon's pupil to This Run. The Queen stands aside and deals a practice hand. The mantis draws its bow and the settings hang on the strings. The walnut dragon becomes the card in the title's hand. The way back runs the same path in reverse and is quicker.
- **The action is the feedback.** Holding Restart puts the king's candles out one by one, and letting go lights them again. Nothing else explains or confirms it.

## How it behaves

- **The table makes way.** The hand slides off as the menu arrives, and slides back and settles as it leaves. Restart and Main Menu lead straight into the next deal.
- **Never wait for the show.** Every item can be pressed as soon as it is on screen, a second press overtakes the first, and Escape or Back works in the middle of a move. Opening takes under a second and closing about half that.
- **Quick questions get quick answers.** Opened from the table instead of the menu, a screen skips the pile. This Run only fades up, because it is asked for mid-hand. Turning a page in Options plucks new strings without the long first draw.
- **Show the picture whole.** Never crop a figure halfway or fade part of it out. The card stays clear of the screen's edges.
- **Play teaches better than text.** How to Play lays out the real hand with the real buttons and score. Choosing a hand name raises the cards that make it, and Play counts them.
- **Reduced motion** keeps every room and picture and drops the travel.

## The other rooms

- **Rooms.** `scripts/rooms.py` makes a dim, soft room from every meeting, enemy, reagent and shopkeeper painting. Using a reagent between fights stands in its room (`ReagentBench.tsx`), and an open crate in the shopkeeper's (`CrateRoom.tsx`). Run it after adding or repainting one. Rooms are small and lossless, because compression shows as blocks once they fill a screen. The limits at the top of the script keep words readable on any part of one.
- **Meetings (`EventPanel.tsx`).** The person stands in their own room and each choice is a large name with its full terms beneath. The words start level with the picture, so nothing above an answer moves when it comes. The Furnace takes its cards into the fire and flares. At the Dice Table the painted dice are real ones (`Dice.tsx`), cut from the picture and hung back where they were. They roll there, yours over the empty chair, and never fly out or appear twice. The words, the purse and the way on wait until both have stopped.
- **The first Curio (`OpeningRoom.tsx`).** The shopkeeper's whole painting is the place. Its three open drawers are where the Curios come from and where the two not kept go back. The one kept flies on to its place at the table. One press is the whole choice, with nothing to confirm.
- **Trophies (`TrophyPanel.tsx`).** The beaten enemy stands where a shopkeeper would and its room fills the window. Offers are only their pictures, as in the shop. Resting on one says what it is, and the one in hand keeps its name and rule beneath it. The cards are a hand along the foot. What is taken is poured over the cards it was given to, they turn over, and they go into the deck on the way out.
- **Enemy details (`EnemyInspectDialog.tsx`).** A look in the middle of a fight, so it only fades up and a press anywhere puts it away. What the enemy does next comes before its lasting rules. On a phone the words take what they need and the whole picture fits in the rest.
- **This Run.** The act's boss leads. The cards and hand levels have screens of their own, so neither is here. The boss is set down first, then the road is dealt an opponent at a time, with the present one last.

## Ways out

`WayOut.tsx` is the only way out drawn on a screen, always top right. The house leads to the main menu and nothing else. The arrow returns to where the player was. Don't bring back the word Back or an X.

## Making a card move

1. Start from the finished card and keep its composition. The player should recognize the card they draw.
2. Split it into a figure (`-fig`), the painting behind it with the figure's place painted in (`-bg`), and an enlarged soft copy for the room (`-room`). Cut a moving part separately and paint in what it uncovers.
3. Move parts as rigid pieces, a few degrees or pixels. Stretching a painted surface looks wrong. The rejected attempts were a sliding third eyelid, a scaled lid whose scales moved apart from the skin around them, and a heat shimmer.
4. Animate only `transform`, `translate`, `scale`, `rotate` and `opacity`, one animation to an element. Nest elements when two moves combine.
5. Decode the art before the card is thrown (`menuArt` in `preload.ts`).
6. Run `npm run audit:art -- <file>` on each new picture, then `npm run motion -- --only=pause`. That scene throws every card and opens every screen.

## Bringing it elsewhere

Ask which card, Curio or opponent already belongs to the moment. If one does, let its painting fill the room and let the press go into it. If none does, the screen probably wants the plain table.

Use it for places the player goes, not things they glance at. The fight, what the player carries in the shop, the deck viewer and tooltips stay on the felt, where the cards in play must be the brightest things on screen. Give each screen one picture. Several moving at once compete, and a wall of art was rejected in the Collection.
