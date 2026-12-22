# Bringing Alchemy’s enemies to Curiosa

Curiosa uses **39 static illustrations**. Each run draws three normals, three elites and three bosses from [the roster](../src/game/enemies.ts), one of each per act, with no repeats. The lineup stays fixed for the whole run. [Runs, decks and progression](RunStructure.md) covers acts, traits and scaling.

## Artwork provenance and refresh

Audited Alchemy main at `b1b865251b2413f3015a29e9232f41a5ed777d6b` in `../Alchemy/.worktrees/integration`. Paths below are relative to that checkout.

- Use the 39 files named in the tables from `src/assets/optimized/`. All decode at **720 × 538** and together weigh **2,784,092 bytes** (2.66 MiB). Copy unchanged into Curiosa’s `src/assets/enemies/`. Keep filenames for easy comparisons. No runtime dependency on Alchemy.
- The enemy group in `scripts/assets/core-assets.mjs` selects the masters under `assets/sources/2d Assets/Game Sources/Characters/{Enemies,Bosses}`. There are 44 landscapes for 39 enemies. Earth Elemental, Mimic, Necromancer, Stone Golem and Yeti each have a second orientation. Use Alchemy’s selected left-facing versions. The extra portrait of Will-o-Wisp is a companion asset. Leave animations and music behind.
- Use `src/lib/game-data/compendium/enemies.ts` for IDs and tiers and `src/lib/game-data/compendium-builders.ts` for display names. IDs are the WebP stems with any leading `the-` removed. **The Iron Bear** keeps its article despite the filename. Preserve **Will-o-Wisp** exactly.
- The affinities below are specific to Curiosa. The theme notes explain the choices for designers. They add no abilities or on-table text. Nature covers living things, venom and plant acids. Arcane can break bindings as well as cast spells.

## Run rules

Health, gold, discards and traits by act are in [Runs, decks and progression](RunStructure.md).

Each scoring card matching the weakness adds 0.25 to the elemental multiplier. A resisted card subtracts 0.25, with a floor of ×0.5. The old Wyrm’s extra Fire penalty is retired. The Frostwarden and The Blight Treant take full Fire card power plus the weakness bonus.

Combat and defeat use the same 4∶3 illustration with health along the bottom. Inspection shows the full image. The shop preloads the next opponent without revealing it. See [Interaction design](InteractionDesign.md).

Run `node --test scripts/enemies.test.mjs` with Node 24 to check every roster slot and local artwork file.

## Affinity mix

| Element | Normal weak / resist | Elite weak / resist | Boss weak / resist | Total weak / resist |
|---|---:|---:|---:|---:|
| Fire | 4 / 2 | 5 / 5 | 2 / 3 | 11 / 10 |
| Frost | 2 / 3 | 5 / 5 | 1 / 1 | 8 / 9 |
| Nature | 3 / 5 | 5 / 5 | 2 / 2 | 10 / 12 |
| Arcane | 3 / 2 | 5 / 5 | 2 / 1 | 10 / 8 |

Elites remain balanced at five weaknesses and five resistances per element; Normal and Boss pools lean slightly toward thematic affinities. Fire has the toughest boss draw (resisted by The Forge Golem, The Seraph, and The Stone Titan).

## Normal · 12

| Enemy | Alchemy WebP | Weak to | Resists | Theme |
|---|---|---|---|---|
| Bandit | `bandit.webp` | Arcane | Nature | Mundane highwaymen have no answer to spells, though the forest is home. |
| Banshee | `banshee.webp` | Arcane | Frost | A binding spell silences her wail. She already carries the chill of the grave. |
| Dire Wolf | `dire-wolf.webp` | Fire | Frost | Flame drives the wolf back. Its winter coat keeps out the cold. |
| Earth Elemental | `earth-elemental.webp` | Nature | Fire | Roots split the boulders that shrug off flame. |
| Fire Imp | `fire-imp.webp` | Frost | Fire | A hard freeze snuffs out the embers it plays with. |
| Giant Spider | `giant-spider.webp` | Fire | Nature | Fire races along its silk. Venom is its own trade. |
| Goblin | `goblin.webp` | Fire | Nature | Torchlight and flame scatter cave goblins, though feral scavengers shrug off wild toxins. |
| Inquisitor | `inquisitor.webp` | Nature | Arcane | Thorny vines can bind the spell hunter despite his wards. |
| Skeleton | `skeleton.webp` | Arcane | Nature | Dispel the magic holding its bones together. Poison needs living tissue. |
| Slime | `slime.webp` | Frost | Nature | Cold sets its flowing body solid. It thrives on forest decay. |
| Winter Wolf | `winter-wolf.webp` | Fire | Frost | Heat melts the rime on its coat. A blizzard is home. |
| Zealot | `zealot.webp` | Nature | Arcane | Tangling roots stop a headlong charge. Faith shields the mind from spells. |

## Elite · 20

| Enemy | Alchemy WebP | Weak to | Resists | Theme |
|---|---|---|---|---|
| Blood Cultist | `blood-cultist.webp` | Nature | Arcane | Healing herbs close the wounds that feed the ritual. The circle wards off spells. |
| Brawler | `brawler.webp` | Arcane | Nature | Illusions draw punches wide. A hardy tavern fighter shrugs off natural wear and venom. |
| Cleric | `cleric.webp` | Nature | Arcane | Venom and thorns bypass wards blessed against spells. |
| Fire Elemental | `fire-elemental.webp` | Frost | Fire | Frost quenches the living flame. Fire feeds it. |
| Frost Elemental | `frost-elemental.webp` | Fire | Frost | Heat melts its crystalline body. Cold builds it back up. |
| Giant Snake | `giant-snake.webp` | Frost | Nature | Cold slows the coils of this venomous jungle hunter. |
| Hellhound | `hellhound.webp` | Frost | Fire | Ice cools its furnace throat. Its paws run through lava. |
| Ice Wraith | `ice-wraith.webp` | Arcane | Frost | Break the spell tethering this spirit to the ice that sustains it. |
| Living Armor | `living-armor.webp` | Arcane | Frost | Unbind the magic animating the suit; empty steel feels no chill. |
| Mimic | `mimic.webp` | Fire | Arcane | Its wooden shell burns easily, while its ambush enchantment turns spells. |
| Mud Elemental | `mud-elemental.webp` | Frost | Fire | Frozen mud cannot reform. Heat bakes a hard outer crust. |
| Necromancer | `necromancer.webp` | Nature | Arcane | New life overgrows the grave. The caster knows how to counter spells. |
| Ogre | `ogre.webp` | Arcane | Nature | Glamour misdirects a brute whose thick hide turns thorns. |
| Paladin | `paladin.webp` | Nature | Arcane | Acid from plants pits sacred plate even when its blessing turns spells. |
| Plague Doctor | `plague-doctor.webp` | Fire | Nature | Fire purges contagion. A sealed mask filters toxic spores. |
| Pyromancer | `pyromancer.webp` | Frost | Fire | Frost extinguishes the flames the caster commands. |
| Stone Golem | `stone-golem.webp` | Nature | Fire | Roots pry apart the boulders that shrug off flame. |
| Vampire | `vampire.webp` | Fire | Frost | Fire and sunlight turn the undead to ash; the chill of the grave cannot harm it. |
| Will-o-Wisp | `will-o-wisp.webp` | Arcane | Nature | A binding spell traps the wandering light. Vines pass straight through it. |
| Yeti | `yeti.webp` | Fire | Frost | Fire singes the dense fur that shields it from mountain storms. |

## Boss · 7

| Enemy | Alchemy WebP | Weak to | Resists | Theme |
|---|---|---|---|---|
| The Blight Treant | `the-blight-treant.webp` | Fire | Nature | Fire consumes rotten bark. The treant regrows from its roots. |
| The Blood Countess | `the-blood-countess.webp` | Nature | Arcane | Wild roses draw blood through the wards of a master blood mage. |
| The Forge Golem | `the-forge-golem.webp` | Frost | Fire | Quench the forge in its chest. More heat only stokes it. |
| The Frostwarden | `the-frostwarden.webp` | Fire | Frost | Flame thaws the glacial shell that winter renews. |
| The Iron Bear | `iron-bear.webp` | Arcane | Nature | Disrupt the magic driving its metal limbs. Fangs and thorns glance off iron. |
| The Seraph | `the-seraph.webp` | Arcane | Fire | Profane sorcery mars the celestial, while divine radiance shrugs off flame. |
| The Stone Titan | `the-stone-titan.webp` | Nature | Fire | Roots pry apart the joints of a body too massive for fire to scorch deeply. |
