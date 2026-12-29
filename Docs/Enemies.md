# Enemies

Curiosa has **45 enemies**, each with one static illustration. Each run draws three normals, three elites and three bosses from [the roster](../src/game/enemies.ts), one of each per act, with no repeats. A boss with a [family](#boss-families) brings its own enemies to the two fights before it. The lineup stays fixed for the whole run. [Runs, decks and progression](RunStructure.md) covers acts, traits and scaling.

## Weakness and resistance

Each scoring card matching the weakness adds 0.25 to the elemental multiplier. A resisted card subtracts 0.25, with a floor of ×0.5. [Bitter Tide](RunStructure.md#difficulty-levels) doubles the penalty from act II.

Combat and defeat use the same 4∶3 illustration with health along the bottom. Inspection shows the full image. The shop preloads the next opponent without revealing it. See [Interaction design](InteractionDesign.md).

`npm test` checks every roster slot and local artwork file.

## Boss families

The aim is for each act to belong to its boss. A family replaces both of the act's lesser opponents, and the choice of opponent offers another member. The second fight is still an elite: it has an elite's health, trait and trophy. Families never appear in another boss's act, so meeting one says who is coming. `BOSS_FAMILIES` in the roster holds them, and a boss without one still draws from the shared pools.

The Forge Golem's is the first. Their art was made for Curiosa. See [the enemy look](Artwork.md#enemies).

| Enemy | Weak to | Resists | Theme |
|---|---|---|---|
| Hook Hunter | Nature | Frost | Vines snag the chain. Bare iron feels no cold. |
| Smoke Wraith | Arcane | Fire | A binding spell holds smoke still. Fire only makes more of it. |
| Molten Crawler | Frost | Fire | Cold sets liquid metal hard. |
| Haunted Cage | Fire | Arcane | Light drives back the dark inside. The cage was built to hold magic. |
| Iron Spider | Frost | Nature | Cold makes its thin iron legs brittle. Venom has nothing to bite. |
| Brander | Nature | Fire | Thorns get through leather that sparks can't. |

Half of them resist Fire, as the Golem does, so the act asks for something else before he does.

## Affinity mix

The shared pools and bosses, without families:

| Element | Normal weak / resist | Elite weak / resist | Boss weak / resist | Total weak / resist |
|---|---:|---:|---:|---:|
| Fire | 4 / 2 | 5 / 5 | 2 / 3 | 11 / 10 |
| Frost | 2 / 3 | 5 / 5 | 1 / 1 | 8 / 9 |
| Nature | 3 / 5 | 5 / 5 | 2 / 2 | 10 / 12 |
| Arcane | 3 / 2 | 5 / 5 | 2 / 1 | 10 / 8 |

Elites remain balanced at five weaknesses and five resistances per element; Normal and Boss pools lean slightly toward thematic affinities. Fire has the toughest boss draw (resisted by The Forge Golem, The Seraph, and The Stone Titan).

## Normal · 12

| Enemy | Weak to | Resists | Theme |
|---|---|---|---|
| Bandit | Arcane | Nature | Mundane highwaymen have no answer to spells, though the forest is home. |
| Banshee | Arcane | Frost | A binding spell silences her wail. She already carries the chill of the grave. |
| Dire Wolf | Fire | Frost | Flame drives the wolf back. Its winter coat keeps out the cold. |
| Earth Elemental | Nature | Fire | Roots split the boulders that shrug off flame. |
| Fire Imp | Frost | Fire | A hard freeze snuffs out the embers it plays with. |
| Giant Spider | Fire | Nature | Fire races along its silk. Venom is its own trade. |
| Goblin | Fire | Nature | Torchlight and flame scatter cave goblins, though feral scavengers shrug off wild toxins. |
| Inquisitor | Nature | Arcane | Thorny vines can bind the spell hunter despite his wards. |
| Skeleton | Arcane | Nature | Dispel the magic holding its bones together. Poison needs living tissue. |
| Slime | Frost | Nature | Cold sets its flowing body solid. It thrives on forest decay. |
| Winter Wolf | Fire | Frost | Heat melts the rime on its coat. A blizzard is home. |
| Zealot | Nature | Arcane | Tangling roots stop a headlong charge. Faith shields the mind from spells. |

## Elite · 20

| Enemy | Weak to | Resists | Theme |
|---|---|---|---|
| Blood Cultist | Nature | Arcane | Healing herbs close the wounds that feed the ritual. The circle wards off spells. |
| Brawler | Arcane | Nature | Illusions draw punches wide. A hardy tavern fighter shrugs off natural wear and venom. |
| Cleric | Nature | Arcane | Venom and thorns bypass wards blessed against spells. |
| Fire Elemental | Frost | Fire | Frost quenches the living flame. Fire feeds it. |
| Frost Elemental | Fire | Frost | Heat melts its crystalline body. Cold builds it back up. |
| Giant Snake | Frost | Nature | Cold slows the coils of this venomous jungle hunter. |
| Hellhound | Frost | Fire | Ice cools its furnace throat. Its paws run through lava. |
| Ice Wraith | Arcane | Frost | Break the spell tethering this spirit to the ice that sustains it. |
| Living Armor | Arcane | Frost | Unbind the magic animating the suit; empty steel feels no chill. |
| Mimic | Fire | Arcane | Its wooden shell burns easily, while its ambush enchantment turns spells. |
| Mud Elemental | Frost | Fire | Frozen mud cannot reform. Heat bakes a hard outer crust. |
| Necromancer | Nature | Arcane | New life overgrows the grave. The caster knows how to counter spells. |
| Ogre | Arcane | Nature | Glamour misdirects a brute whose thick hide turns thorns. |
| Paladin | Nature | Arcane | Acid from plants pits sacred plate even when its blessing turns spells. |
| Plague Doctor | Fire | Nature | Fire purges contagion. A sealed mask filters toxic spores. |
| Pyromancer | Frost | Fire | Frost extinguishes the flames the caster commands. |
| Stone Golem | Nature | Fire | Roots pry apart the boulders that shrug off flame. |
| Vampire | Fire | Frost | Fire and sunlight turn the undead to ash; the chill of the grave cannot harm it. |
| Will-o-Wisp | Arcane | Nature | A binding spell traps the wandering light. Vines pass straight through it. |
| Yeti | Fire | Frost | Fire singes the dense fur that shields it from mountain storms. |

## Boss · 7

| Enemy | Weak to | Resists | Theme |
|---|---|---|---|
| The Blight Treant | Fire | Nature | Fire consumes rotten bark. The treant regrows from its roots. |
| The Blood Countess | Nature | Arcane | Wild roses draw blood through the wards of a master blood mage. |
| The Forge Golem | Frost | Fire | Quench the forge in its chest. More heat only stokes it. |
| The Frostwarden | Fire | Frost | Flame thaws the glacial shell that winter renews. |
| The Iron Bear | Arcane | Nature | Disrupt the magic driving its metal limbs. Fangs and thorns glance off iron. |
| The Seraph | Arcane | Fire | Profane sorcery mars the celestial, while divine radiance shrugs off flame. |
| The Stone Titan | Nature | Fire | Roots pry apart the joints of a body too massive for fire to scorch deeply. |

## Artwork provenance and refresh

Audited Alchemy main at `b1b865251b2413f3015a29e9232f41a5ed777d6b` in `../Alchemy/.worktrees/integration`. Paths below are relative to that checkout.

These notes cover the 38 pictures still borrowed from Alchemy. The Forge Golem and his family are Curiosa's own.

- Use the 39 files from `src/assets/optimized/`. All decode at **720 × 538** and together weigh **2,784,092 bytes** (2.66 MiB). Copy unchanged into Curiosa’s `src/assets/enemies/`, except `the-forge-golem.webp`, which has been replaced. Keep filenames for easy comparisons: the enemy’s name in lowercase with hyphens, except `iron-bear.webp`. No runtime dependency on Alchemy.
- The enemy group in `scripts/assets/core-assets.mjs` selects the masters under `assets/sources/2d Assets/Game Sources/Characters/{Enemies,Bosses}`. There are 44 landscapes for 39 enemies. Earth Elemental, Mimic, Necromancer, Stone Golem and Yeti each have a second orientation. Use Alchemy’s selected left-facing versions. The extra portrait of Will-o-Wisp is a companion asset. Leave animations and music behind.
- Use `src/lib/game-data/compendium/enemies.ts` for IDs and tiers and `src/lib/game-data/compendium-builders.ts` for display names. IDs are the WebP stems with any leading `the-` removed. **The Iron Bear** keeps its article despite the filename. Preserve **Will-o-Wisp** exactly.
- The affinities above are specific to Curiosa. The theme notes explain the choices for designers. They add no abilities or on-table text. Nature covers living things, venom and plant acids. Arcane can break bindings as well as cast spells.
