# Enemies

Curiosa has **45 enemies** (12 shared normals, 20 shared elites, 7 bosses, and 6 Forge Golem family enemies). The authoritative roster, IDs, tiers, and affinities live in `src/game/enemies.ts` and are checked by `npm test` (every roster slot, distinct affinity pair, and local WebP).

See [Runs, decks, and progression](RunStructure.md) for act scaling, stages, threats, and traits, and [Interaction Design](InteractionDesign.md) for how opponents appear on the table.

## Weakness and resistance

- Each scoring card matching the enemy's **Weakness** adds `+0.25x` to the elemental multiplier.
- Each scoring card matching its **Resistance** subtracts `-0.25x` (floor `0.5x`; [Bitter Tide](RunStructure.md#difficulty-levels) doubles the penalty from Act II with a `0.25x` floor).
- Affinities should follow intuitive logic: Fire melts frost and burns wood/webs, Frost quenches flame and freezes liquid/metal, Nature covers living growth, venom, and acid, and Arcane breaks bindings and overcomes mundane foes.
- Combat and defeat screens use the same 4:3 portrait with health along the bottom; inspection shows the full illustration. The shop preloads the next opponent without revealing it.

## Boss families

Each act should ultimately belong to its boss. A boss family in `BOSS_FAMILIES` (`src/game/enemies.ts`) replaces both the normal and elite fights (and opponent-choice alternatives) in that boss's act. Family members never appear in another boss's act, so meeting them foreshadows who waits at the end of the act. The second fight still uses elite health, traits, and trophies.

- **Forge Golem (complete):** 6 custom enemies (`Hook Hunter`, `Smoke Wraith`, `Molten Crawler`, `Haunted Cage`, `Iron Spider`, `Brander`). Half resist Fire, foreshadowing the Golem's own Fire resistance. See [the enemy look](Artwork.md#enemies) for the visual standard.
- **Other bosses:** Draw from the shared normal and elite pools until their own families are painted.

## Affinity balance

Shared pools and bosses (excluding boss families):

| Element | Normal (weak / resist) | Elite (weak / resist) | Boss (weak / resist) | Total (weak / resist) |
| --- | ---: | ---: | ---: | ---: |
| **Fire** | 4 / 2 | 5 / 5 | 2 / 3 | 11 / 10 |
| **Frost** | 2 / 3 | 5 / 5 | 1 / 1 | 8 / 9 |
| **Nature** | 3 / 5 | 5 / 5 | 2 / 2 | 10 / 12 |
| **Arcane** | 3 / 2 | 5 / 5 | 2 / 1 | 10 / 8 |

**Balance rules:** Keep shared elites strictly balanced at 5 weaknesses and 5 resistances per element. Normals and bosses may lean slightly thematic (Fire currently has the toughest boss draw: resisted by Forge Golem, Seraph, and Stone Titan).

## Artwork provenance

- **Original Curiosa art:** The Forge Golem and his 6 family members (720x540 WebPs in `src/assets/enemies/`, 2K masters in Drive under `Curiosa/Enemies/Forge Golem act/Masters 2K`).
- **Legacy shared roster:** The remaining 38 enemies use static 720x538 left-facing WebPs imported from the earlier Alchemy project (no runtime dependency). Filenames are lowercased kebab-case except `iron-bear.webp` (display name keeps "The Iron Bear", and "Will-o-Wisp" keeps its exact casing).
