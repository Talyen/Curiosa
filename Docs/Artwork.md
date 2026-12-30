# Artwork and audio

How to produce, export, and audit visual and audio assets for Curiosa.

Keep 2K masters in the private `Curiosa` Google Drive folder (never in git). The game ships local WebPs and MP3s and runs offline without Drive.

## Asset specifications

| Asset | Folder (`src/assets/`) | Filename | Aspect / WebP | Notes |
| --- | --- | --- | --- | --- |
| **Cards** | `cards/` | `<element>-<rank>.webp` (ranks 2-14) | 3:4, 480x640 | Leave upper-left corner pale and empty for rank/sigil. Save masters in Drive `Clean masters (use these)`. |
| **Curios** | `curios/` | `<name-kebab>.webp` | 3:4, 480x640 | Full bleed to bottom edge (UI renders names/prices). Map stable ID from `src/game/data.ts` in `src/components/CurioArt.tsx`. |
| **Reagents** | `reagents/` | `<id>.webp` (`reagents.ts`) | 1:1, 480x480 | The shop trims the sides to 3:4. Picked up automatically by Apothecary, Satchel, Cabinet, and specimens. |
| **Decks** | `decks/` | `<id>.webp` (`decks.ts`) | 3:4, 480x640 | Keep Lodestone's veins red on grayscale stone so CSS can hue-shift them to the run's element. |
| **Tomes** | `tomes/` | `<hand_key>.webp` (`pokerEngine.ts`) | 3:4, 480x640 | The name covers the foot. The count must read at thumbnail size, so show every knight, key or star whole. Keep the subject in the upper two thirds, since a two-line name covers more on phones. Masters are in Drive `Tomes/Upright`. |
| **Omens** | `omens/` | `<name-kebab>.webp` | 3:4, 480x640 | Shared by run setup and Cabinet. |
| **Events** | `events/` | `<id>.webp` (`events.ts`) | 3:4, 480x640 | Show person and trade object clearly at thumbnail size; leave any cards in the art blank. `npm test` requires every event to have art. |
| **Enemies** | `enemies/` | `<name-kebab>.webp` | 4:3, 720x540 | See [Enemies](Enemies.md) and `#enemies` below. `npm test` checks every roster slot. |
| **Tables** | `tables/` | `<id>.webp` | 16:9, at least 1920x1080 | Keep the field dark and clear. Fit ornaments within the outer 32% on either side. Avoid figures that must stay upright. |
| **Covers** | `covers/` | `curio`, `deck`, `omen`, `reagent`, `table` | As the kind it hides | What an unlock looks like until it is opened in the Cabinet. One picture for each kind, since a cover must give nothing away. Quiet on purpose, so three of them are over the plainness limit in `npm run audit:art`. Keep them quieter than the art beneath. |
| **Shopkeeper** | `shop/` | `shopkeeper.webp` | 4:3, 1200x900 | The magpie of the Curio Shop. Mirrored from its master, so it faces the goods. Its head must show both in a tall crop at the right and in a wide strip across the top. |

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

Enemies use a distinct graphic style from cards: bold silhouettes, strong dark shapes, crisp flat color planes, small lit eyes, mostly hidden faces, rich saturated color, and no grey. Dark outlines are welcome here.

- **Design the boss first.** Crop bosses tight enough to run off the frame; stillness reads more imposing than an attack pose.
- **Each act belongs to its boss.** Normals share the boss's world (materials, light, motifs) without sharing its silhouette or armor — only the boss should look like the boss.
- **Instant read:** Pick immediately legible concepts (smoke wraith, haunted cage, hook hunter). Skip heavy symbolism, cute animals, gross detail, and open mouths.
- **Don't over-specify backgrounds:** A simple glowing backdrop can beat a busy room. Keep approved art as-is rather than repainting for uniformity.
- **Each boss has its own appeal.** The hidden face and hunched pose are the Golem's. The Blood Countess must be beautiful and seductive, with her face in full view, and frightens through glamour.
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
- **Reject** any candidate with ink outlines (outside enemies), a cut-glass sky, or an idea lost at `96px`.
- **Audit before keeping:**
  1. `npm run audit:art -- <file>` — rejects images that are >40% flat.
  2. `npm run audit:art -- --board` — inspect `review/art-board.html` beside its set and the favorites. If it blends into a neighbor, change the place, camera, or palette.

### Tables

For tables, use Nano Banana 3 and the illustration prompt with landscape 16:9. If capped, check the other resolution (1K or 2K). Use the full illustration opening and describe the material first. The owner prefers visible painted fibers, like Red Velvet, because a smooth gradient loses the feel of a real game table. Describe short pile or a fine weave catching two related hues in soft broken strokes. Keep the cloth taut and dark, full bleed, without seams, folds or a baked-in vignette. The game adds soft center lighting and darker edges. Copperleaf alone keeps its carved frame. Plain materials use a continuous centered crop. For decorated cloths, generate one complete painting including both lower corners. Keep them equally small, with the middle half and upper half entirely clear. Woven details share the cloth grain. For loose objects use contrasting materials and short contact shadows. The owner prefers both decorations to disappear on crowded screens over clipping or showing just one. Size the slices in room.css to include both designs and their shadows. Review the same hand on a phone, a nearly square screen and an ultrawide desktop.

The illustration flatness limit would penalize the space kept clear for cards. For tables, the audit reports that score and checks dimensions and the central field instead. Keep the brightest sample in the middle third below or at 100 out of 255 before lighting. Check contrast again in play.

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
