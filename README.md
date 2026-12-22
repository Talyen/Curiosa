# Curiosa

A card game prototype set at an enchanted card table. Play poker hands from an elemental deck of Fire, Frost, Nature and Arcane cards to wear down each opponent. Collect Curios that change how hands score, study Tomes to level up hands, and use reagents to reshape the cards in your deck.

Built with React, TypeScript and Vite.

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:5173. `npm run build` type-checks and makes a production build in `dist/`.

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

To try the late game, open http://localhost:5173/?unlock-all during development. It unlocks every deck, Curio and Omen for that visit without saving.

To review card treatments and reagent effects, open http://localhost:5173/?specimens during development. It shows each one at rest and on a loop, with a quarter-speed switch.

```bash
npm run audit:color
```

The color audit checks the token pairs in `src/index.css` for contrast and color-blind separation. Update its pairs in `scripts/color-audit.mjs` when you add or change a color token.

## Where things are

- `src/game/`: rules, data, the enemy roster and the poker engine
- `src/components/`: the table, shop and dialogs
- `src/assets/`: card, Curio and enemy illustrations
- `src/input.ts`: arrow-key and controller input
- `src/index.css`: styles, with the design tokens and type roles at the top
- `src/game/run.ts`: a run and every move in it, shared by the app and the balance bot
- `scripts/`: the tests, the balance report and the color audit
- `Docs/InteractionDesign.md`: how the table should behave and what the player should and shouldn't be told
- `Docs/RunStructure.md`: acts, enemy traits, decks, Omens and unlocks
- `Docs/DeckShaping.md`: card treatments, pins, reagents and specimens
- `Docs/AlchemyEnemyImport.md`: where the enemies came from, their affinities and the fight tuning
- `review/`: local playtest screenshots, ignored by git

## Artwork

The private Curiosa folder in My Drive holds the original artwork. The game ships local WebPs and works without Drive access. Keep the masters outside the checkout.

- **Cards** uses `element-rank.jpg`, with numeric ranks from 2 through 14. `Clean masters (use these)` holds the 2K art the game uses. Put new cards there. `Originals (painted corners)` keeps the first 52 as generated, for reference only. The game draws the rank and element in the upper-left corner, so the art must leave that corner empty: when generating art, ask for a pale, uncluttered upper-left corner with no text or symbols. Save the matching WebP in `src/assets/cards/`. The table and deck pick it up automatically. A card without art falls back to the drawn face, so a partial set is fine.
- **Curios** uses the item's name in lowercase with hyphens. Save the matching WebP in `src/assets/curios/` and map its stable game ID in `src/components/CurioArt.tsx`. Several IDs predate the current names, so look up the ID in `src/game/data.ts`. Names and prices are rendered by the game. A Curio without art keeps its drawn emblem.
- **Reagents** uses the stable ID from `src/game/reagents.ts` for each square illustration. Keep the 2K JPEG in Drive and save the 480 × 480 WebP in `src/assets/reagents/`. The Apothecary, Satchel, Cabinet and specimen sheet pick it up automatically. A missing portrait falls back to the drawn form.
- **Decks** uses the deck ID for each 2K JPEG in Drive and its 480 × 640 WebP in `src/assets/decks/`. The deck rack and Cabinet share the styles in `src/components/menu.css`. Keep Lodestone’s veins red against grayscale stone so the rack can shift their hue to match the run’s element.
- **Tomes** use the poker hand key from `src/game/pokerEngine.ts`, including underscores. Keep the 2K JPEG in Drive and save the 640 × 360 WebP in `src/assets/tomes/`. Fill the left half with the subject and keep the right half quiet for the title and price. Check both the two-book and three-book shops.
- **Omens** use the lowercased Omen name with spaces replaced by hyphens. Keep the 2K JPEG in Drive and save the 480 × 640 WebP in `src/assets/omens/`. Run setup and the Cabinet share these portraits.
- **Endings** holds the 2K masters for `victory.jpg` and `defeat.jpg`. Save the wide 1200 × 675 WebPs in `src/assets/endings/`. The game adds the result, run details and unlocks below the illustration.
- **Enemies** holds the source illustrations described in [the enemy import notes](Docs/AlchemyEnemyImport.md).

For a new card or Curio, download the 2K upscale from Flow and keep that file in Drive. Generate the 480 × 640 game copy with `cwebp -q 88 -m 6 -resize 480 0 master.jpg -o name.webp`. Check that the card’s corner or the Curio label reads clearly at phone size before shipping.
