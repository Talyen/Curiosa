# Curiosa

A card game prototype set at an enchanted card table. Play poker hands from an elemental deck of Fire, Frost, Nature and Arcane cards to wear down each opponent. Collect Curios that change how hands score, and study Tomes to level up hands.

Built with React, TypeScript and Vite.

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:5173. `npm run build` makes a production build in `dist/`.

## Where things are

- `src/game/`: rules, data and the poker engine
- `src/components/`: the table, shop and dialogs
- `src/index.css`: styles, with the design tokens and type roles at the top
- `Docs/InteractionDesign.md`: how the table should behave and what the player should and shouldn't be told
