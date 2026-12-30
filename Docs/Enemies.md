# Enemies

There are only normal enemies and bosses. Curiosa has **49 enemies** (7 bosses, and 6 family enemies for each of them). The authoritative roster, IDs, tiers, and affinities live in `src/game/enemies.ts` and are checked by `npm test` (every roster slot, distinct affinity pair, and local WebP).

See [Runs, decks, and progression](RunStructure.md) for act scaling, stages, threats, and traits, and [Interaction Design](InteractionDesign.md) for how opponents appear on the table.

## Weakness and resistance

- Each scoring card matching the enemy's **Weakness** adds `+0.25x` to the elemental multiplier.
- Each scoring card matching its **Resistance** subtracts `-0.25x` (floor `0.25x`). [Bitter Tide](RunStructure.md#difficulty-levels) and the Volatile trait double the penalty, and Volatile doubles the bonus too.
- Affinities should follow intuitive logic: Fire melts frost and burns wood/webs, Frost quenches flame and freezes liquid/metal, Nature covers living growth, venom, and acid, and Arcane breaks bindings and overcomes mundane foes.
- Combat and defeat screens use the same 4:3 portrait with health along the bottom; inspection shows the full illustration. The shop preloads the next opponent without revealing it.

## Boss families

Each act belongs to its boss. Its family in `BOSS_FAMILIES` (`src/game/enemies.ts`) fills both normal fights before it. Family members never appear in another boss's act, so meeting them foreshadows who waits at the end of the act. The second fight keeps its extra health, trait, and trophy whoever stands in it.

Each family has six enemies, and three of them share their boss’s resistance.

| Boss | Family | Shared resistance |
| --- | --- | --- |
| **Blight Treant** | Spore Cap, Blight Heron, Wicker Sentinel, Mire Toad, Blight Beetle, Fen Ferryman | Nature |
| **Blood Countess** | Blood Serpent, Stone Angel, Ghost Bride, Death Moth, Tomb Knight, Belfry Owl | Arcane |
| **Forge Golem** | Hook Hunter, Smoke Wraith, Molten Crawler, Haunted Cage, Iron Spider, Brander | Fire |
| **Iron Bear** | Log Reaver, Ridge Scout, Briar Hound, Hearth Stalker, Gorge Angler, Toll-Keeper | Nature |
| **Seraph** | Veiled Cantor, Gilded Templar, Flame Inquisitor, Hymnal Wraith, Reliquary Archivist, Cloister Statue | Fire |
| **Frostwarden** | Icicle Lurker, Cave Stalker, Frozen Duelist, Frost Jelly, Frost Moth, Blizzard | Frost |
| **Stone Titan** | Canyon Wyrm, Stone Idol, Crystal Scorpion, Jade Sentinel, Lapis Cobra, Marble Orchid | Fire |

Every normal enemy belongs to a family. The 32 shared enemies that came from Alchemy were removed on December 30, 2026.

## Affinity balance

| Element | Families (weak / resist) | Boss (weak / resist) | Total (weak / resist) |
| --- | ---: | ---: | ---: |
| **Fire** | 10 / 12 | 2 / 3 | 12 / 15 |
| **Frost** | 9 / 8 | 1 / 1 | 10 / 9 |
| **Nature** | 12 / 13 | 2 / 2 | 14 / 15 |
| **Arcane** | 11 / 9 | 2 / 1 | 13 / 10 |

**Balance rules:** Half of a family shares its boss's resistance, so no element can be even across the families. Keep each between 8 and 13 weaknesses and resistances. Bosses may lean slightly thematic (Fire currently has the toughest boss draw: resisted by Forge Golem, Seraph, and Stone Titan).

## Artwork provenance

- **Original Curiosa art:** All 7 bosses and all 42 family members (2K masters in Drive under `Curiosa/Enemies/<Boss> act/Masters 2K`; the Frostwarden and Stone Titan family masters are 1K originals in `Masters 1K`, because Flow's upscaler was failing), exported as 720px-wide WebPs in `src/assets/enemies/`.
- **Filenames:** The display name in kebab-case. Bosses keep their "The" (`the-seraph.webp`), except `iron-bear.webp`.
