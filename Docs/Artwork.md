# Artwork and audio

How to produce, export, and audit visual and audio assets for Curiosa.

Keep 2K masters in the private `Curiosa` Google Drive folder (never in git). The game ships local WebPs and MP3s and runs offline without Drive.

## Asset specifications

| Asset | Folder (`src/assets/`) | Filename | Aspect / WebP | Notes |
| --- | --- | --- | --- | --- |
| **Cards** | `cards/` | `<element>-<rank>.webp` (ranks 2-14) | 3:4, 480x640 | Leave upper-left corner pale and empty for rank/sigil. Save masters in Drive `Clean masters (use these)`. |
| **Curios** | `curios/` | `<name-kebab>.webp` | 3:4, 480x640 | Full bleed to bottom edge (UI renders names/prices). Map stable ID from `src/game/data.ts` in `src/components/CurioArt.tsx`. |
| **Reagents** | `reagents/` | `<id>.webp` (`reagents.ts`) | 1:1, 480x480 | The shop trims the sides to 3:4. Picked up automatically by Apothecary, Satchel, the Collection, and specimens. |
| **Decks** | `decks/` | `<id>.webp` (`decks.ts`) | 3:4, 480x640 | Keep Lodestone's veins red on grayscale stone so CSS can hue-shift them to the run's element. |
| **Tomes** | `tomes/` | `<hand_key>.webp` (`pokerEngine.ts`) | 3:4, 480x640 | The name covers the foot. The count must read at thumbnail size, so show every knight, key or star whole. Keep the subject in the upper two thirds, since a two-line name covers more on phones. Masters are in Drive `Tomes/Upright`. |
| **Omens** | `omens/` | `<name-kebab>.webp` | 3:4, 480x640 | Shared by run setup and the Collection. |
| **Events** | `events/` | `<id>.webp` (`events.ts`) | 3:4, 480x640 | Show person and trade object clearly at thumbnail size; leave any cards in the art blank. `npm test` requires every event to have art. |
| **Enemies** | `enemies/` | `<name-kebab>.webp` | 4:3, 720x540 | See [Enemies](Enemies.md) and `#enemies` below. `npm test` checks every roster slot. |
| **Tables** | `tables/` | `<id>.webp` | 16:9, at least 1920x1080 | Keep the field dark and clear. Fit ornaments within the outer 32% on either side. Avoid figures that must stay upright. Each needs a 640x360 copy in `tables/small/`, which the Collection lists. |
| **Curio layers** | `cabinet/` | `<name>-fig`, `-bg`, `-room.webp`, `curios.json` | 3:4 | One Curio's painting taken apart for the close look: the thing, the place without it, and that place dimmed. Made from the painting, so a repainted Curio needs new ones. Then run `npm run audit:curios -- --write`, which measures whether the figure can leave its place cleanly and records how it moves. Movements picked by hand are listed in `scripts/curio-layers.py`. `npm run audit:art` calls most of them plain, which is expected. |
| **Collection** | `collection/` | `<key>-banner.webp`, `<place>-room.webp` | 5:1, 900x180 and 3:4, 720x960 | A banner for each collection, named in `src/collectionSets.ts`. Its subject sits about two thirds of the way across, since the name covers the left. A room is a dim, soft copy of a painting that stands behind pieces that aren't Curios. `npm run audit:art` calls the rooms plain, which is expected. |
| **Shopkeeper** | `shop/` | `shopkeeper.webp` | 4:3, 1200x900 | The magpie of the Curio Shop. Mirrored from its master, so it faces the goods. Its head must show both in a tall crop at the right and in a wide strip across the top. |
| **Menu** | `menu/` | `<card>-fig`, `-bg`, `-room` and moving parts | As the card it is cut from | See [Dealt screens](DealtScreens.md#making-a-card-move). |

Charters and sealed crates have no image files; they are drawn in `src/components/ShopArt.tsx`. Missing card, Curio, or reagent art falls back to drawn emblems.

**Export command:** convert the 2K master with `cwebp -q 88 -m 6 -resize <width> 0 master.jpg -o name.webp` (`480`, `720`, or `1200`). Always verify card corners and Curio labels at phone size before shipping.

## Visual style and Google Flow rules

Every illustration should feel like the same painter visiting a different place: sculptural planes of jewel-rich color on the subject, smooth painterly surroundings, no outer ink outlines, and one impossible idea legible at thumbnail size. Vary the place, camera, light, palette, and materials from piece to piece.

**Reference favorites in Flow:** mouse on the piano (`arcane-7`), dreaming ram (`arcane-10`), unicorn (`arcane-14`), candle-crowned king (`fire-13`), orca (`frost-14`), snake and frog (`nature-8`), mantis violinist (`nature-11`), river king (`nature-13`), and dragon in a walnut (`nature-14`).

### Plan the scene first

Before prompting, set all six elements and vary at least three from recent pieces in the same set:

- **Idea:** One impossible transformation readable at `96px` (a king made of melting wax; a goblin coat lined with stolen windows).
- **Place:** A specific location you could walk into (rainy rooftop, birch wood in snow, stone staircase), never a bare horizon by default.
- **Camera:** Close, low, overhead, interior, or strongly foreshortened — don't default to centered eye-level.
- **Moment:** Something happening, not a static pose.
- **Light and palette:** Time of day, weather, and 2-3 primary colors.
- **Materials:** Name textures explicitly (chalky bone, tarnished brass, damp velvet).

### Avoid overused habits

Leave these out unless the subject explicitly demands them (and never in more than 1 in 10 pieces):

- Gold rings, halos, or orbits.
- Large sun or moon discs behind the subject.
- Faceted, cut-glass, or low-poly skies, grounds, or backdrops (clean sculptural planes belong on the figure only).
- Flat single-color backdrops or a lone object on an empty horizon.

### Card, Curio, and item prompt template

Keep the opening and closing; spend 4-7 sentences on the scene between them (name, idea, place, camera, moment, light, materials, ending with 2-3 mood words):

**Opening:**
> Bold hand-painted 2D fantasy illustration. The figure alone is sculpted from interlocking planes of rich color, long clean facets beside large quiet curves, with light splitting into a second hue along a few edges. Everything around the figure is soft, smooth and painterly, with no facets at all. Sculptural anime drawing with no outer ink outline, edges made by one color meeting another, deep colored shadow masses. Dreamlike magical realism.

**Closing:**
> Design one unforgettable silhouette, with the beauty and visual rhythm of an Art Nouveau poster. Make the impossible idea obvious at thumbnail size. Portrait 3:4. Full bleed to every edge. No sun or moon, halo, ring, stars, frame or decorative sky motifs. No text, labels, borders or mockup.

*Character note:* For humanoid figures, ask for fewer planes and make the figure from a single non-flesh material (soot, rust, wax) with `"No ordinary human in costume, no natural flesh tones"` and `"Let luminous pale tinted light breathe through the image against rich shadows"` so it doesn't turn into comic-book armor. If a scene comes back busy, simplify and push the camera closer.

## Enemies

Enemies use a distinct graphic style from cards: bold silhouettes, huge pitch-black shadow masses, crisp flat color planes, one strong colored light source, rich saturated color, and no grey. Dark outlines are welcome here.

- **Keep prompts short and graphic (3–4 sentences between opening and closing).** State one bold silhouette/hook, a clear camera or moment, one strong light source, and a simple glowing or saturated backdrop. Long 100+ word anatomy/armor essays and extra style buzzwords (such as `"Editorial fantasy poster graphic style"`) push Flow into generic daytime comic-book or RPG concept art.
- **Design the boss first.** Crop bosses tight enough to run off the frame; stillness reads more imposing than an attack pose.
- **Give normal enemies a moment, not a character sheet.** Reserve centered stillness for bosses. Normal enemies should use dynamic angles, foreground thrust, or motion (`Hook Hunter`, `Iron Spider`, `Smoke Wraith`) instead of standing motionless dead-center on a detailed landscape.
- **Each act belongs to its boss, without uniform clones.** Normals share the boss's world (materials, motifs, atmosphere) without sharing its silhouette or armor — only the boss should look like the boss. Vary the place, time of day, and palette across the 6 normals so they don't blend into the same hallway, while staying unmistakably inside the boss's world.
- **Vary faces and eyes.** Don't default to glowing yellow/gold eyes on every enemy. Mix natural fierce eyes, unlit/blank carved statue eyes, solid unlit blindfolds, faceless shadowed hollows, and different glow colors.
- **Keep beasts quadrupedal.** For four-legged beasts (bears, wolves, rams, stags), ask explicitly for true four-legged anatomy on all four paws and avoid humanoid terms (`broad-shouldered torso`, `pauldrons`, `hunched shoulders`), which turn beasts into bipedal cartoon brutes.
- **Instant read, no clichés:** Pick immediately legible concepts (`Hook Hunter`, `Smoke Wraith`, `Haunted Cage`, `Blood Serpent`, `Stone Angel`). Skip heavy symbolism, cute animals, gross detail, open mouths, glowing neon bark cracks, swirling cartoon smoke, and awkward heavenly animals or inanimate objects with eyes stuck on them.
- **Don't over-specify backgrounds:** A simple glowing backdrop beats a busy, evenly lit room. Keep approved art as-is rather than repainting for uniformity.
- **Each boss has its own appeal:**
  - *Forge Golem:* hidden face, hunched silhouette, industrial furnace scale.
  - *Blood Countess:* beautiful and seductive with her face in full view, frightening through glamour.
  - *Blight Treant:* colossal ancient marsh god dwarfing surrounding trees, dark-poster restraint (no neon cracks).
  - *Seraph:* feminine, beautiful, heavenly intimidating, and subtly menacing against radiant clouds or bright marble.
  - *Iron Bear:* colossal true four-legged black-iron grizzly in a highland storm.
- **Leave the songs out.** Never take props from a boss's lyrics, such as the Countess's crowns and wine.
- **Guardrail:** Never prompt for a tall pointed hood with a pale mask.

**Opening:**
> Bold graphic stylized fantasy game enemy illustration with rich saturated color and strong dark shapes.

**Closing:**
> Shapes cut into big clean angular planes of color, crisp edges, few small details, no grey anywhere. Landscape 4:3, full bleed. No open mouth, no realistic rendering, no text, border, ring, halo or frame.

## Working in Flow and auditing

- **Model priority:** Start each session at the top of the list (Flow remembers the last setting) and drop down only on a daily cap:
  1. `Nano Banana 3` at 2K.
  2. `Nano Banana 3` at 1K — **always upscale keepers via Flow's More -> Download -> 2K** before saving to Drive and exporting WebPs (watch the menu position; Move to trash is nearby).
  3. `Nano Banana 2.1` or `2 Lite` only as a last resort; note which pieces used them so they can be repainted on `Nano Banana 3`.
- **Prompt settings:** Thinking level `Medium`, text-only prompts (never attach reference images), 1 candidate while exploring, 4 only when refining a chosen direction. Space prompts out to avoid rate limits.
- **Calibrate before batching:** When starting a new boss or family, generate **2 test shots first** and check them in Flow before running a full batch of 6 so style drift is caught early.
- **Generate-only while exploring:** Never download unpicked 1K candidates while the owner is reviewing live in Flow. Only download (at 2K) the exact tiles the owner favorites.
- **Reject** any candidate with ink outlines (outside enemies), a cut-glass sky, comic-book/cartoon drift, or an idea lost at `96px`.
- **Audit before keeping:**
  1. `npm run audit:art -- <file>` — rejects images that are >40% flat.
  2. `npm run audit:art -- --board` — inspect `review/art-board.html` beside its set and the favorites. If it blends into a neighbor, change the place, camera, or palette.

### Tables

- **Model & prompt:** Use `Nano Banana 3` with the card/illustration opening in landscape `16:9` (if capped at one resolution, try the other). Describe the material first—visible painted fibers (short pile or fine weave catching two related hues in soft broken strokes, like Red Velvet) read better than smooth gradients.
- **Cloth & lighting:** Keep the cloth taut, dark, and full bleed without seams, folds, or a baked-in vignette (the game adds soft center lighting and darker edges; Copperleaf alone keeps its carved frame). Keep the brightest sample in the middle third at or below `100 / 255` before lighting, and check contrast again in play.
- **Decorated cloths:** Plain materials use a continuous centered crop. For decorated cloths, paint one complete scene with small decorations confined to the two lower corners (leaving the middle half and upper half clear). Woven details share the cloth grain; loose objects use contrasting materials and short contact shadows. Size the slices in `room.css` to include both decorations and their shadows so crowded screens drop both cleanly rather than clipping one. Review on a phone, a nearly square screen, and an ultrawide desktop.
- **Audit:** `npm run audit:art` checks dimensions and the central field for tables rather than the illustration flatness limit.

## Sounds

Source library masters live in Drive (`Shared Assets/Audio/Source Library`); additional foley reels are documented in [Sound](Sound.md).

- **Format:** Mono MP3, 44.1 kHz, 96 kbps, peaked near 0 dB, trimmed to at most 1.5 s, saved in `src/assets/sfx/`.
- **Mixing:** Always set playback volume, pitch, and offsets in `src/audio.ts`, never baked into the audio file.

## Music

Tracks come from Suno, saved as stereo MP3s (128-160 kbps, 2-4 minutes) in `src/assets/music/`:

| File | Where it plays |
| --- | --- |
| `title.mp3` | Title screen and run endings |
| `act-1.mp3`, `act-2.mp3`, `act-3.mp3` | Act fights, and shops (muffled) |
| `boss.mp3` | All boss fights |

Tracks crossfade their own ends over 3 seconds, so keep the opening and closing seconds steady (no exact loop point needed). Missing tracks fall back cleanly to the nearest available track or room ambience. Set music levels in `src/music.ts`, never in the file.
