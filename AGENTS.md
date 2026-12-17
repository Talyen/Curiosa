# Curiosa

Read [the interaction design guide](Docs/InteractionDesign.md) before changing the game loop, player-facing UI or feedback. Keep the table sparse. Favor direct manipulation and feedback through game objects. Reveal intended detail progressively and preserve uncertainty where the player should make a judgment. Read [the run structure design](Docs/RunStructure.md) before changing runs, decks, difficulty or unlocks, and keep unlocks free of raw power.

Style with the tokens at the top of `src/index.css`, not literal values. Give new text a type role (moment, number, name, action, label or text) as described there instead of choosing a weight per element, and keep names in mixed case.

Run `npm run build` after code changes. Run `npm run audit:color` after changing a color token and `npm test` after changing the enemy roster or its artwork, or the run, deck, Omen or unlock rules. Run `npm run balance` after changing health, gold, traits, decks, Omens or Curios, and keep unlocked decks from clearly outperforming the Vellum Deck. The README explains how to add card, Curio and enemy art.
