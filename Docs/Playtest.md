# Playtesting

**There are no outside playtesters.** Don't plan around them, ask the owner to find them, or hold work for them. Curiosa is tested by the balance bot, by an AI player who hasn't seen the project, and by the owner.

## Who can answer what

| Question | Ask | How far to trust it |
| --- | --- | --- |
| Do builds, prices and difficulty hold up over many runs? | [The bot](RunStructure.md#balance) | Good for comparing two versions. It doesn't plan ahead or get bored. |
| Can someone tell what happened from the screen alone? | A fresh AI player | Strong when it gets something wrong. Weak when it gets it right, since it already knows poker and games like this. |
| Did a build change what a player tried to do? | A fresh AI player, checked against its own log | Fair. Its choices count for more than its opinions. |
| Is it fun, tense, funny or worth another run? | The owner | The only answer we have. An AI saying it had fun is not evidence. |
| Do touch, sound, music and vibration feel right? | The owner | The same. |

**What nobody here can tell us:** whether a person who has never seen Curiosa understands it, and whether strangers want a second run. Say so when it matters. It's an accepted risk, not a reason to wait. If a real player ever sends a comment, it outranks everything an AI said on the subject.

## The AI player

Use it after a change to rules, a new opponent move, or anything a first-time player must read. Small visual changes don't need it.

### Setting it up

- **Start fresh.** Use a new subagent or session with no history. The session that built the change can't do this, because it already knows the answer.
- **Keep it out of the project.** It gets the address of a production build and the prompt below. It must not read the code, the docs, the commit log or this page.
- **Give it a new profile.** Use a clean browser context, so nothing is unlocked. For a late-game question, give it a prepared save instead and say only that it's partway through a run.
- **Let it see only what a player sees.** It plays from screenshots with clicks, touches and keys. It must not read the page's text, labels or state through developer tools, since those can say more than the screen does.
- **Use both sizes.** Play a first run at 1440 × 900 and another at 390 × 844.
- **Match the deal** when comparing two versions, by giving both the same prepared save. The game has no way to enter a seed.
- **Take the game's own log afterward.** Options, Data, Recent Runs copies the last five runs move by move: every hand and what was kept back, every purchase and what else was affordable, and the Curios carried at the end, won or lost. It works for the owner's runs too. It stays in the browser until someone copies it. Only New Run starts a log, so give a prepared save a `curiosa.log` entry with the same seed, or nothing is recorded.

### What to tell it

> This is a card game against monsters. Play it from what you can see on screen. Don't read its code, page text or files. Before each play, write down which cards will score, what you expect to happen and how sure you are. After it, write what did happen and why you think so. Before each purchase, say what you think the item does and what you passed up. If you don't understand something, say so and don't guess silently. Keep a log as you go. Play until the run ends.

Don't tell it what is being tested, which build to try, or that anything changed.

### What to look at

**Trust predictions over explanations.** An AI can explain anything afterward. A wrong forecast made before the play shows what the screen failed to say.

| Moment | Look for | Trouble if |
| --- | --- | --- |
| First hand | Several cards chosen, for a reason | It plays single cards for a whole fight |
| Scoring | It named the scoring cards beforehand | It's wrong after the first fight |
| Weak and Resists | A selection changes because of the element | It never mentions them by the second fight |
| Discard | One is used before the last play | It loses with every discard left |
| Opponent's move | It says what is coming and what would stop it | It's surprised by something the table announced |
| Shop | It describes the Curio correctly before buying | What it does next fight isn't what it expected |
| Build | It keeps or breaks up cards for a Curio | It plays the same hands as without one |
| Trophy or reagent | It says what will change for good | A permanent change surprises it |
| Losing | It says why, and what it would change | It blames luck without a reason |

Keep doubt apart from confusion. “I didn't know I could discard” is ours to fix. “I wasn't sure I should” is the game working. An AI asking for a damage preview is not a finding.

**AI players ask for everything.** They want every number and rule in writing, which is not what makes a game enjoyable. Use them to find what misleads, never as a reason to add text because one couldn't answer a question or predict an exact amount.

### Afterward, five questions

1. What were you trying to do in each fight?
2. What was your build, and which hand did you pass up for it? Name the fight.
3. Describe one opponent by what it did.
4. Why did the run end?
5. Which of your predictions were wrong, and what on screen misled you?

Check the answers against the log. An answer the log doesn't support counts as no answer.

### Reading the results

- **One wrong prediction** is a note. Look at the screenshot, and fix it if the cause is plain.
- **The same mistake in two separate runs** is a problem to fix.
- **No mistakes** means no obvious fault. Don't write that newcomers understand it.
- Run a second fresh player on the fixed version. Never reuse the first, since it has learned the game.
- Runs are few, so take nothing about win rates from them. That is the bot's job.

## The owner

The owner's time is the scarcest thing here. Ask for it only when the answer needs a person, after the bot and the AI player have found what they can.

- **Ask one question about one thing**, answerable in about ten minutes: “Does the Forge Golem's heat feel like a threat or a gift?”
- **Set the moment up.** Give a link or a prepared save that starts right there, and say what to look at.
- **Don't wait.** Ship what is ready, say which part is a guess, and carry on. The owner can change it later.
- **Record the answer in their words**, with the date.

The owner knows the game too well to say whether it teaches itself. Don't ask them that.

## Writing it up

Add to [the playtest notes](PlaytestNotes.md): the date, build, seed, screen size and who played, then what happened and what changed. Label each finding **bot**, **AI player** or **owner**. Keep screenshots and full logs in `review/`, which git ignores.
