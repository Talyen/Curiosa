---
name: game-design
description: Judge and shape Curiosa's rules and content. Use when proposing, adding, changing, balancing or cutting Curios, builds, reagents, treatments, opponents, traits, threats, decks, Omens, challenges, rewards or shops, when reading balance or playtest results, or when asked whether something is fun, deep, fair or worth keeping. Skip changes that only affect looks, wording or performance.
---

# Game design

Read [the design principles](../../../Docs/GameDesign.md) first. They hold the reasons. This is the method.

Then check [the competitive plan](../../../Docs/CompetitivePlan.md) for what is being worked on and what is on hold. If the request is on its stop list, say so before designing it. The owner can overrule the list. You can't.

## Before changing a rule

Answer these in a sentence each. If the first has no answer, stop there.

1. **What will the player do differently?** Name a hand: the cards held, what they would play without this, and what they would play with it.
2. **What does it cost?** Name what the player gives up, and a build that wouldn't want it.
3. **What does it meet?** Name two things already in the game that become more interesting beside it.
4. **What will they see?** Say what moves on the table when it acts, and how they learn it exists.
5. **What could go?** Look for something this replaces. Try changing or removing before adding.

Write the rule text early. Aim for ten words. Count each term a new player wouldn't know as an extra rule.

Example: "+4 Mult on every hand" fails the first question. "Pure Discard: that element gives +4 Mult next Play" passes. Holding two weak Frost cards and a weak Fire one, the player would normally throw all three away. Now they may keep the Fire card and drop only the Frost, so that Frost hits harder next play.

## Choosing the fix

| What you see | Try first | Avoid |
| --- | --- | --- |
| Nobody takes it | A different effect, or an earlier way to use it | A larger number |
| Everybody takes it | A condition the player must build toward | A smaller number that is still automatic |
| It wins big after a long setup | Leave it alone | Trimming it because the hit looks silly |
| It wins big on its own | Tie it to a choice | More enemy health |
| Fights feel the same | An opponent that asks something new | More health |
| An AI player predicts it wrongly | Change what the table shows, then the rule | A longer description |
| Players would do sums or count cards | Decide whether that is suspense or bookkeeping | Showing the total |

Change one thing at a time, by enough to notice. Discard it if it isn't clearly better.

## Checking it

Compare before and after with the same seeds (`--paired`), the same number of runs and the same bot. These reports play on GitHub: `gh workflow run balance.yml --ref <branch> -f args='<options>'`, with `--ref main` for before.

- `--runs=400 --paired --careful --offers --only=unlocked --decks=vellum --omens=0`: how often each Curio is taken when the bot could buy it, and how many wins carry it.
- `--runs=400 --paired --careful --decisions --only=unlocked --decks=vellum --omens=0`: whether builds change which cards are played.
- `--runs=400 --paired --tension --only=unlocked --decks=vellum --omens=0`: how close each fight came.

Use at least 400 runs before believing the rate for a single Curio, and look at how many times it was offered. Then run the ordinary report that AGENTS.md asks for.

**Know what the bot can't see.** It judges a Curio by its next few hands. It undervalues anything that grows, pays gold or needs a planned discard, and it never gets bored. A low rate there is a question to investigate. It is never enough to cut something.

Then play it. Reach the moment from question 1 in the running game and check that the choice is real. If the change is one a player has to read or plan around, run a fresh AI player as [the playtest guide](../../../Docs/Playtest.md) describes. You can't take that role yourself after building the change.

## Reporting

Say what the player now does differently, what you measured, and what is still a guess. Keep three kinds of evidence apart: what the bot did, what an AI player did, and what the owner said. An AI player can show that something misleads. Only the owner can say it is fun. Never claim that newcomers understand it, and don't hold the work for outside testers.

Record results that would change a later decision in [the balance notes](../../../Docs/BalanceNotes.md), or in the plan if they bear on one of its gates.
