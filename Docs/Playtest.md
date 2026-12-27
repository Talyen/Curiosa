# First-run playtest

For watching three to five people play Curiosa for the first time. Allow 30 to 40 minutes each, one at a time, and mix phone and desktop. Find at least one person who doesn’t know poker.

## Before they sit down

- Use a private browser window, so they start with nothing unlocked. The Daily Deal stays hidden until they finish a run.
- Turn the sound on.
- Say only this: “It’s a card game against monsters. Play it as if I weren’t here, and say what you’re thinking.”

## While they play

**Don’t explain anything.** If they ask, say “What would you try?” Help only if they are stuck for two minutes, and note where. Write down what they do and say, not what you think they meant.

| Moment | Watch for | Trouble if |
| --- | --- | --- |
| First hand | Do they pick several cards, or one? | They play single cards for a whole fight |
| Weak and Resists | Do they change a selection because of the opponent’s element? | They never mention it by the elite |
| Scoring | Can they say why a hand hit hard? Ask once, after the fight. | They say it’s random |
| Discard | Do they use one before their last play? | They lose with every discard left |
| Poker hands | Do they find the book at the top right? | They don’t know what beats a Pair and never look |
| First shop | Do they read a Curio before buying it? Does the next fight change how they play? | They buy the art and forget the effect |
| Apothecary, after the first elite | Do they use the reagent they bought? | It sits in the corner all run |
| Harlequin Mask, Gambler’s Sleeve or Lingering Censer, if one turns up | Do they change which cards they play or discard because of it? | They buy it and play as before, or can’t say why it didn’t light |
| Losing | Do they know why? Do they press New Run without being asked? | They blame the game, or stop |

Keep doubt apart from confusion. “I didn’t know I could discard” is ours to fix. “I wasn’t sure I should” is the game working.

## Afterward, six questions

1. What were you trying to do in each fight?
2. What makes a hand strong?
3. Tell me about something you bought. What did it do?
4. Why did your run end?
5. Was there a moment you felt clever? One where you felt cheated?
6. What was your build, and what did it make you do differently? Don’t explain the word. If they can’t name one, write that down.

## Reading the results

[Earlier notes](PlaytestNotes.md) list what has been found and changed so far.

- Fix anything that confused two or more people. Note what confused one.
- Compare where runs end with `npm run balance`. The bot loses about a fifth of first runs in act I. If people lose there far more often, the game is teaching too late. If they breeze through, leave act I alone.
- Reagents and traits are the open questions. Did using one mid-fight feel good? Did an opponent’s trait surprise anyone after they could have read it?

## Follow-up after the first unprompted run

Use the same five people for three short tasks. Ask for explanations after the choice, then record exact words. Keep the answer key away from participants. A second observer can mark these without interrupting play.

1. Show the [desktop selection](DesignReviewImages/pair1366start.jpg) or [phone selection](DesignReviewImages/pair390start.jpg) on a device at its intended size. Ask which cards will leave, which will score, what the Fire mark will do, and how many plays remain. Do not ask them to predict damage. All five leave. The two Nines score. Only one Fire card contributes to weakness. There are four plays. Show the [near miss](DesignReviewImages/pair390lost.jpg). Ask what happened and what they would try differently.
2. Give them a full shelf, enough gold to trade and a Bound offer. Ask them to compare two trades, back out of one and commit to their preference. Record whether they can identify the outgoing effect, net price, permanent restriction and opponent. At a stage break ask what the enemy was going to do and what changed. Check recognition without reading the explanation to them.
3. On return ask them to find a challenge, put Omens back to zero, find their last discovery and explain the choice at victory. End without suggesting replay. Note whether they choose another run.

| Person and device | Five spent, two score | Fire explained | Four plays | Loss explained | Trade and Bound | Interrupted move | Found goal | Continued or replayed unaided |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | | | | | | | | | |
| 2 | | | | | | | | | |
| 3 | | | | | | | | | |
| 4 | | | | | | | | | |
| 5 | | | | | | | | | |

Aim for four of five to understand the hand, loss and trade. Record first-use and repeat observations separately. A pass here says nothing about other inputs. Repeat a purchase, inspection, reorder and cancellation on a physical phone, keyboard, controller and screen reader. Check audio on speakers and headphones at matched levels. Compare ambience alone with an optional music pass in a quiet fight, a busy chain and a boss break.
