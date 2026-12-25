# Curiosa

A card game prototype set at an enchanted card table. Play poker hands from an elemental deck of Fire, Frost, Nature and Arcane cards to wear down each opponent. Collect Curios that change how hands score, study Tomes to level up hands, and use reagents to reshape the cards in your deck.

Built with React, TypeScript and Vite.

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:5173. `npm run build` type-checks and makes a production build in `dist/`.

To play in its own window on macOS or Windows, run `npm run dev:desktop` for live reload or `npm run desktop` for the production build. Electron downloads itself on first use. The browser and each desktop command keep separate saves.

## Controls

Everything works by mouse or touch. Options lists the keyboard shortcuts, and the controller layout once a controller is connected. Arrow keys and controllers move focus between whatever is on the table, so new buttons need no extra wiring (`src/input.ts`). Tapping the table, or pressing Enter, hurries a hand that is scoring.

## Check it

```bash
npm test
```

The tests need Node 24, which runs the TypeScript game rules directly. They check the enemy roster and its artwork, the nine-fight run, traits, decks, Omens, unlocks, card treatments and reagents.

```bash
npm run balance
```

The balance report plays a few hundred runs per deck and Omen with a simple bot. [The run design](Docs/RunStructure.md#balance) explains how to read it.

To try the late game, open http://localhost:5173/?unlock-all during development. It unlocks every deck, Curio and Omen for that visit without reading or overwriting your saved profile or run.

To review card treatments and reagent effects, open http://localhost:5173/?specimens during development. It shows each one at rest and on a loop, with a quarter-speed switch.

```bash
npm run audit:color
```

The color audit checks the token pairs from `src/styles/tokens.css` for contrast and color-blind separation. Update its pairs in `scripts/color-audit.mjs` when you add a color token or use one on a new surface. `npm run audit:style` checks `src/` for banned punctuation and stock phrases, and runs as part of the tests and the build.

```bash
npm run layout
```

After a build, the layout check opens every screen in a hidden Chrome at 33 window sizes, from a small phone to an ultrawide monitor. It fails if the page scrolls, a control or a line of text is cut off, or one thing covers another. Add `-- --size=390x844,1440x900` or `-- --only=shop` to check less, and `-- --shots=review/layout` to keep a picture of every step. CI runs it on every push.

`npm run perf` measures smoothness. After a build, it plays set scenes in a desktop window kept behind your other windows, and reports the slowest 1% of frames, late frames and dropped frames. Leave the machine otherwise idle while it runs. Add `-- --cold` to measure a first visit, with no compiled graphics to reuse, `-- --built` to list the graphics programs the loading screen missed, or `-- --uncapped` to run past the display's refresh rate.

## Where things are

- `src/game/`: the rules and data. `run.ts` holds a run and every move in it, shared by the app and the balance bot.
- `src/App.tsx`: presents a run and animates each move
- `src/components/`: the table, shop and dialogs, with the styles that belong to one component beside it
- `src/styles/`: shared styles, loaded in order by `src/index.css`. The design tokens and type roles are in `tokens.css`.
- `src/input.ts`: arrow-key and controller input
- `src/storage.ts` and `src/preferences.ts`: what is kept between visits
- `src/assets/`: illustrations and sounds
- `desktop/`: the Electron window and its icon
- `tests/`: the rules, roster and style tests
- `scripts/`: the balance report, the layout and smoothness checks, and the color and style audits
- `review/`: local playtest screenshots, ignored by git

## Design notes

- [Interaction design](Docs/InteractionDesign.md): how the table should behave, and what the player should and shouldn’t be told
- [Runs, decks and progression](Docs/RunStructure.md): acts, enemy traits, decks, Omens, unlocks and balance
- [Deck shaping](Docs/DeckShaping.md): card treatments, pins, reagents and specimens
- [Enemies](Docs/Enemies.md): the roster, affinities and where the art came from
- [First-run playtest](Docs/Playtest.md): what to watch for when someone new plays, with [notes from past sessions](Docs/PlaytestNotes.md)
- [Artwork](Docs/Artwork.md): how to add card, Curio, enemy and other art
