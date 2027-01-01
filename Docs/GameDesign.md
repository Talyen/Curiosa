# What makes a run worth playing again

**A good build changes what the player hopes to draw.**

These are principles from Balatro and the games around it, checked against Curiosa. Use them to judge rules and content: Curios, opponents, reagents, decks, rewards and difficulty. [The interaction guide](InteractionDesign.md) covers what the player sees, and [the competitive plan](CompetitivePlan.md) decides what comes next. The `game-design` skill turns this page into a working method.

Links go to the source of each claim. “For Curiosa” is our own conclusion, not something those designers said.

## Principles

### 1. The build decides the hand

Balatro’s designer worries about power that is easy to repeat, because players then [stop exploring the rest of the game](https://www.gameinformer.com/interview/2024/03/21/balatro-was-almost-called-joker-poker-and-other-details-from-its-creator). Magic’s head designer puts it as a rule: [make the fun part the correct way to win](https://meta.discourse.org/t/mark-rosewaters-20-lessons-from-20-years-of-mtg/41257?tl=en).

**For Curiosa:** a Curio earns its place when owning it makes the player keep, play or discard different cards. More damage on the hand they would have played anyway is not a build.

### 2. Simple parts, deep combinations

LocalThunk tried to hold every Joker to [four lines and 20 words](https://www.gameinformer.com/interview/2024/03/21/balatro-was-almost-called-joker-poker-and-other-details-from-its-creator). He says the limit also shaped what Jokers do: simple effects, with the strategy in how they meet.

**For Curiosa:** length is already fine. Every Curio’s rule is ten words or fewer. The cost has moved into terms: Face, Pure, Solo, Held. Each is one more thing to learn before the sentence means anything. Prefer a term the player has already met. Those four are kept in `src/game/glossary.ts`. Six is the limit, and after that a new one takes another’s place. Never use “run” for ranks in a row, since it means the whole game. Prefer an effect that meets several others over one that needs its own system. Say the same thing the same way everywhere: a card that is counted once more “scores again”, whether a Curio or a pin does it.

### 3. Strong is welcome, automatic isn’t

Slay the Spire’s designers treat [strong combinations as a hallmark](https://www.gamedeveloper.com/disciplines/road-to-the-igf-mega-crit-games-i-slay-the-spire-i-) and a reward for mastery. A single-player game has no opponent to feel cheated.

**For Curiosa:** don’t weaken something because it wins big. Change it when it wins without being built toward, or when it suits every build. A huge hit that took six shops to assemble is the point of the game.

### 4. Build the machine, then watch it run

LocalThunk left out a score preview because he finds it more fun to [set the machine going before knowing the result](https://gmtk.substack.com/p/balatros-cursed-design-problem). The same article names the catch. The score can still be worked out, so some players do the sums outside the game. He did add a deck view, after learning that players were counting cards by hand and not enjoying it.

**For Curiosa:** never show the total. When people do dull bookkeeping, ask what it is for. If it answers “will this win?”, protect the doubt. If it is only memory, such as which cards are left, show it.

### 5. Every opponent asks a different question

Slay the Spire uses [a wide range of enemies](https://www.gamedeveloper.com/disciplines/road-to-the-igf-mega-crit-games-i-slay-the-spire-i-) that challenge different strategies, so none of them dominates.

**For Curiosa:** this is where we can be better than Balatro, whose blinds don’t fight back. A trait or move should make some builds nervous and others pleased. Extra health asks everyone the same question.

### 6. Luck comes before the choice

Keith Burgun separates [luck that sets up a decision from luck that overrules it](https://gamedeveloper.com/design/randomness-and-game-design). A dealt hand is the first kind. A roll to see whether the hand works is the second.

**For Curiosa:** deals, shelves and opponents can surprise. Once a hand is committed, it does what the table said it would. Chance after a choice needs to be the stated bargain, as with a sealed crate.

### 7. Start from what people know

Poker was [a way in, not the substance](https://rogueliker.com/balatro-interview/) of Balatro. Its designer finds heavy fantasy theming [a barrier to entry](https://www.gameinformer.com/interview/2024/03/21/balatro-was-almost-called-joker-poker-and-other-details-from-its-creator).

**For Curiosa:** poker hands carry the first five minutes, so let them. We chose monsters and elements, so each invented noun must be guessable from its picture or its plain meaning.

### 8. If it can’t be shown, cut it

Into the Breach’s designers [gave up interesting weapons](https://gamedeveloper.com/design/-i-into-the-breach-i-dev-on-ui-design-sacrifice-cool-ideas-for-the-sake-of-clarity-every-time-) that playtesters couldn’t read on the board.

**For Curiosa:** know what the player will see on the table before writing the rule. An effect that needs a paragraph, or passes unnoticed when it fires, is the wrong effect.

### 9. Numbers find the question, people answer it

Slay the Spire’s team watched two numbers above all: [how often a card is taken when offered, and how often it is in a winning deck](https://gamedeveloper.com/design/how-i-slay-the-spire-i-s-devs-use-data-to-balance-their-roguelike-deck-builder). A card nobody takes isn’t really in the game. They also found that players are [good at saying a card is unsatisfying](https://www.gamedeveloper.com/design/designing-for-deck-building-in-video-games) and less good at saying whether it is strong.

Balatro had [about seven months of beta and demo](https://www.gameinformer.com/interview/2024/03/21/balatro-was-almost-called-joker-poker-and-other-details-from-its-creator), and its designer still wished he had involved testers sooner. He had barely any tooltips because he already knew every card.

**For Curiosa:** The balance report with `--careful --offers` gives both numbers, for a bot. Slay the Spire’s came from people. We know every Curio too, and have no outside testers, so we have the same blind spot. [An AI player](Playtest.md) who hasn’t seen the project covers part of it. The owner decides what is fun.

### 10. Throw work away

Balatro’s [timeline](https://localthunk.com/blog/balatro-timeline-3aarh) includes several systems built and quickly scrapped. When a Joker’s effect wasn’t good, its designer usually [dropped it and reused the art](https://www.gameinformer.com/interview/2024/03/21/balatro-was-almost-called-joker-poker-and-other-details-from-its-creator).

**For Curiosa:** a weak Curio first gets a different effect, not a larger number. Then it goes. Its name and painting can carry the next idea.

## What not to copy

- **Balatro’s blind spots.** Frank Lantz [argues](https://franklantz.substack.com/p/playing-balatro) that it ignores points beyond the target, never tracks win rate, and rewards players in ways that hide whether they chose well. Our count and loss screen should show what caused the result.
- **Growth for its own sake.** Big numbers are exciting because the player built them. Raising both health and damage adds digits and no decisions.
- **Success as proof.** LocalThunk himself [warns about survivorship bias](https://localthunk.com/blog/localthoughts) and says he describes what happened, not how to do it. He also designed by feel and for himself. A principle here is a reason to try something, and never a reason to skip playing it.
