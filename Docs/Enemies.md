# Enemies

There are only normal enemies and bosses. Curiosa has **81 enemies** (32 shared normals, 7 bosses, and 42 boss family enemies). The authoritative roster, IDs, tiers, and affinities live in `src/game/enemies.ts` and are checked by `npm test` (every roster slot, distinct affinity pair, and local WebP).

See [Runs, decks, and progression](RunStructure.md) for act scaling, stages, threats, and traits, and [Interaction Design](InteractionDesign.md) for how opponents appear on the table.

## Weakness and resistance

- Each scoring card matching the enemy's **Weakness** adds `+0.25x` to the elemental multiplier.
- Each scoring card matching its **Resistance** subtracts `-0.25x` (floor `0.25x`). [Bitter Tide](RunStructure.md#difficulty-levels) and the Volatile trait double the penalty, and Volatile doubles the bonus too.
- Affinities should follow intuitive logic: Fire melts frost and burns wood/webs, Frost quenches flame and freezes liquid/metal, Nature covers living growth, venom, and acid, and Arcane breaks bindings and overcomes mundane foes.
- Combat and defeat screens use the same 4:3 portrait with health along the bottom; inspection shows the full illustration. The shop preloads the next opponent without revealing it.

## Boss families

Each act belongs to its boss. A boss family in `BOSS_FAMILIES` (`src/game/enemies.ts`) replaces both normal fights in that boss's act. Family members never appear in another boss's act, so meeting them foreshadows who waits at the end of the act. The second fight keeps its extra health, trait, and trophy whoever stands in it.

- **Blight Treant (complete):** 6 custom enemies (`Spore Cap`, `Blight Heron`, `Wicker Sentinel`, `Mire Toad`, `Blight Beetle`, `Fen Ferryman`). Half resist Nature, foreshadowing the Treant's own Nature resistance.
- **Blood Countess (complete):** 6 custom enemies (`Blood Serpent`, `Stone Angel`, `Ghost Bride`, `Death Moth`, `Tomb Knight`, `Belfry Owl`). Half resist Arcane, foreshadowing the Countess's own Arcane resistance.
- **Forge Golem (complete):** 6 custom enemies (`Hook Hunter`, `Smoke Wraith`, `Molten Crawler`, `Haunted Cage`, `Iron Spider`, `Brander`). Half resist Fire, foreshadowing the Golem's own Fire resistance.
- **Iron Bear (complete):** 6 custom enemies (`Log Reaver`, `Ridge Scout`, `Briar Hound`, `Hearth Stalker`, `Gorge Angler`, `Toll-Keeper`). Half resist Nature, foreshadowing the Bear's own Nature resistance.
- **Seraph (complete):** 6 custom enemies (`Veiled Cantor`, `Gilded Templar`, `Flame Inquisitor`, `Hymnal Wraith`, `Reliquary Archivist`, `Cloister Statue`). Half resist Fire, foreshadowing the Seraph's own Fire resistance.
- **Frostwarden (complete):** 6 custom enemies (`Icicle Lurker`, `Cave Stalker`, `Frozen Duelist`, `Frost Jelly`, `Frost Moth`, `Blizzard`). Half resist Frost, foreshadowing the Frostwarden's own Frost resistance.
- **Stone Titan (complete):** 6 custom enemies (`Canyon Wyrm`, `Stone Idol`, `Crystal Scorpion`, `Jade Sentinel`, `Lapis Cobra`, `Marble Orchid`). Half resist Fire, foreshadowing the Titan's own Fire resistance.

Every boss now has a family, so the 32 shared normals no longer appear in new runs. Their pool still decides which family members come, and their entries keep saved runs and the Bestiary intact.

## Affinity balance

Shared pools and bosses (excluding boss families):

| Element | Normal (weak / resist) | Boss (weak / resist) | Total (weak / resist) |
| --- | ---: | ---: | ---: |
| **Fire** | 9 / 7 | 2 / 3 | 11 / 10 |
| **Frost** | 7 / 8 | 1 / 1 | 8 / 9 |
| **Nature** | 8 / 10 | 2 / 2 | 10 / 12 |
| **Arcane** | 8 / 7 | 2 / 1 | 10 / 8 |

**Balance rules:** Keep the shared normals within 7 to 10 weaknesses and resistances per element. Bosses may lean slightly thematic (Fire currently has the toughest boss draw: resisted by Forge Golem, Seraph, and Stone Titan).

## Artwork provenance

- **Original Curiosa art:** All 7 bosses, and the 6 family members each of the Blight Treant, the Blood Countess, the Forge Golem, the Frostwarden, the Iron Bear, the Seraph, and the Stone Titan (2K masters in Drive under `Curiosa/Enemies/<Boss> act/Masters 2K`; the Frostwarden and Stone Titan family masters are 1K originals in `Masters 1K`, because Flow's upscaler was failing), exported as 720px-wide WebPs in `src/assets/enemies/`.
- **Legacy shared roster:** The 32 shared normals use static 720x538 left-facing WebPs imported from the earlier Alchemy project (no runtime dependency).
- **Filenames:** The display name in kebab-case. Bosses keep their "The" (`the-seraph.webp`), except `iron-bear.webp`.
