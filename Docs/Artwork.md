# Artwork and audio

How to produce, export, and audit visual and audio assets for Curiosa.

Keep 2K masters in the private `Curiosa` Google Drive folder (never in git). The game ships local WebPs and MP3s and runs offline without Drive.

## Asset specifications

| Asset | Folder (`src/assets/`) | Filename | Aspect / WebP | Notes |
| --- | --- | --- | --- | --- |
| **Cards** | `cards/` | `<element>-<rank>.webp` (ranks 2-14) | 3:4, 480x640 | Leave upper-left corner pale and empty for rank/sigil. Save masters in Drive `Clean masters (use these)`. |
| **Curios** | `curios/` | `<name-kebab>.webp` | 3:4, 480x640 | Full bleed to bottom edge (UI renders names/prices). Map stable ID from `src/game/data.ts` in `src/components/CurioArt.tsx`. |
| **Reagents** | `reagents/` | `<id>.webp` (`reagents.ts`) | 1:1, 480x480 | Run `python3 scripts/rooms.py` to make its room. The shop trims the sides to 3:4. Picked up automatically by Apothecary, Satchel, the Collection, and specimens. |
| **Decks** | `decks/` | `<id>.webp` (`decks.ts`) | 3:4, 480x640 | Keep Lodestone's veins red on grayscale stone so CSS can hue-shift them to the run's element. |
| **Tomes** | `tomes/` | `<hand_key>.webp` (`pokerEngine.ts`) | 3:4, 480x640 | The name covers the foot. The count must read at thumbnail size, so show every knight, key or star whole. Keep the subject in the upper two thirds, since a two-line name covers more on phones. Masters are in Drive `Tomes/Upright`. |
| **Omens** | `omens/` | `<name-kebab>.webp` | 3:4, 480x640 | Shared by run setup and the Collection. |
| **New Run** | `setup/` | `<deck>-<part>.webp`, or an Omen's prop | 960x1280 for a deck's parts, 1920x1200 for its room | A deck's back in the parts it moves by, the cloth behind it, and what each Omen brings to the table. |
| **Events** | `events/` | `<id>.webp` (`events.ts`) | 3:4, 960x1280 | Show person and trade object clearly at thumbnail size; run `python3 scripts/rooms.py` to make its room; leave any cards in the art blank. `npm test` requires every event to have art. The Dice Table also has `dice-table-bare.webp`, the same picture without its dice, and `dice-faces.webp`, their painted sides. A repaint needs both again and new positions in `Dice.tsx`. |
| **Enemies** | `enemies/` | `<name-kebab>.webp` | 4:3, 720x540. Bosses 16:9, 1280x720 | See [Enemies](Enemies.md) and [the enemy look](#enemies). Run `python3 scripts/rooms.py` to make its room. `npm test` checks every roster slot. |
| **Tables** | `tables/` | `<id>.webp` | 16:9, at least 1920x1080 | Keep the field dark and clear. Fit ornaments within the outer 32% on either side. Avoid figures that must stay upright. Each needs a 640x360 copy in `tables/small/`, which the Collection lists. |
| **Curio layers** | `cabinet/` | `<name>-fig`, `-bg`, `-room.webp`, `curios.json` | 3:4 | One Curio's painting taken apart for the close look: the thing, the place without it, and that place dimmed. Made from the painting, so a repainted Curio needs new ones. Apple's Vision framework (`VNGenerateForegroundInstanceMaskRequest`) cuts the figure out well enough to need only small repairs. Then run `npm run audit:curios -- --write`, which measures whether the figure can leave its place cleanly and records how it moves. Movements picked by hand are listed in `scripts/curio-layers.py`. `npm run audit:art` calls most of them plain, which is expected. |
| **Collection** | `collection/` | `<key>-banner.webp`, `<place>-room.webp` | 5:1, 900x180 and 3:4, 720x960 | A banner for each collection, named in `src/collectionSets.ts`. Its subject sits about two thirds of the way across, since the name covers the left. A room is a dim, soft copy of a painting that stands behind pieces that aren't Curios. `npm run audit:art` calls the rooms plain, which is expected. |
| **Boss layers** | `bosses/` | `<boss id>-<part>.webp`, `layers.json` | As the painting it is cut from | See [Bosses that move](Enemies.md#bosses-that-move). |
| **Shopkeeper** | `shop/` | `shopkeeper.webp` | 4:3, 1200x900 | The magpie of the Curio Shop. Mirrored from its master, so it faces the goods. Its head must show both in a tall crop at the right and in a wide strip across the top. The game shows only its layers, and `scripts/rooms.py` makes its room from this one. |
| **Shopkeeper layers** | `keepers/` | `magpie-<part>.webp`, `layers.json` | As the painting, in 1600x1200 | The same painting cut apart by `scripts/keeper-layers.py`, with the lamp's and window's light on him, the colors in his feathers in bands, and his eyelids. Run it again if he is repainted. See [the living shopkeeper](InteractionDesign.md). |
| **Menu** | `menu/` | `<card>-fig`, `-bg`, `-room` and moving parts | As the card it is cut from | See [Dealt screens](DealtScreens.md#making-a-card-move). |

Sealed crates are painted in `src/assets/shop/crate-<kind>.webp`. Missing card, Curio, or reagent art falls back to drawn emblems.

**Export command:** convert the 2K master with `cwebp -q 88 -m 6 -resize <width> 0 master.jpg -o name.webp` (`480`, `720`, or `1200`). Always verify card corners and Curio labels at phone size before shipping.

**After repainting a meeting or an enemy**, delete its old picture in `events/rooms/` or `enemies/rooms/` before running `python3 scripts/rooms.py`. The script skips any painting that already has a room, so the old one would stay.

## Visual style and Google Flow rules

Every illustration should feel like the same painter visiting a different place: rich color, a sculptural drawing with no outer ink outline, luminous pale tinted light breathing against jewel-rich shadows, and one impossible idea legible at thumbnail size.

**Reference favorites in Flow:** mouse on the piano (`arcane-7`), dreaming ram (`arcane-10`), unicorn (`arcane-14`), candle-crowned king (`fire-13`), orca (`frost-14`), snake and frog (`nature-8`), mantis violinist (`nature-11`), river king (`nature-13`), and dragon in a walnut (`nature-14`).

### Creative prompt process

Keep the **Style Wrapper** constant (it defines Curiosa's hand). It says nothing about how a surface is built, because that belongs to the subject. Force every new piece to earn its own identity through **concept-first design** and a **Contrast Matrix**:

1. **Pitch the concept in text before touching Flow.** Start from a **Weird Truth + Micro-Story** (a king whose melting wax beard pools into a kneeling figure; a toll-collector whose coat is shingled in confiscated rusted keys), never an `[Adjective] + [Noun]` RPG label (`Iron Miner`, `Chain Warden`). Vet 4–6 one-sentence pitches in plain text before burning Flow quota.
2. **Fill a Contrast Matrix across the set.** Before prompting, vary at least three of these from recent pieces in the same set:
   - **Body plan / silhouette:** tall/gaunt, wide/heavy, hunched/low, floating/drifting, multi-part, or beast—never repeat the same silhouette twice in a row.
   - **Place & weather:** a specific location and distinct weather/time of day (frost-morning birch woods, sunlit cedar clearing, twilight turf mound, slate mine mouth)—never default to fog or rain on every piece.
   - **Camera & moment:** close-up portrait, overhead foreshortened, framed through an arch/boughs, or quiet intimate moment—never repeat `"dramatic low three-quarter angle"` across a batch.
   - **Palette & materials:** 2–3 primary hues + explicit textures (chalky bone, tarnished brass, damp wool, hammered iron).
   - **Surface:** whether the figure, the background, both or neither has facets, and where light splits along an edge. Decide from what the subject is made of and where it stands, and describe it in the scene. Ice or cut stone may want facets; fog, fur or cloth may not. Never add them by habit.
3. **Steer positively—avoid `"No X, Y, Z"` laundry lists.** Negative prompt stacks choke off good natural uses and flatten style. Describe what *is* in the scene positively, keeping only minimal format hygiene (`No text, labels, borders or frame.`). Leave out overused motifs (gold rings/halos, sun/moon discs behind the subject, flat single-color backdrops) simply by designing better scenes.

### Standard prompt template (Cards, Curios, Enemies, and items)

Keep the Style Wrapper opening and closing; spend 4–6 sentences on the scene between them (name, impossible transformation, place, camera, moment, 2–3 color palette, materials and surface, and 3 mood words):

**Opening:**
> Bold fantasy illustration in rich color. Sculptural anime drawing with no outer ink outline and deep colored shadow masses. Graphic hand-painted 2D. Dreamlike magical realism.

**Closing:**
> Design one unforgettable silhouette, with the beauty and visual rhythm of an Art Nouveau poster. Make the impossible transformation obvious at thumbnail size. `<Aspect>` (`Portrait 3:4` for cards/Curios/Omens/events, `Landscape 4:3` for enemies, `Square 1:1` for reagents). Full bleed. Let luminous pale tinted light breathe through the image against jewel-rich shadows. No text, labels, borders or frame.

*Character note:* Avoid ordinary humans in stock RPG costumes—give figures a non-flesh material or one unmistakable magical-realist transformation (the wax king of `fire-13`, a key-shingled coat, a living pine-needle thicket inside a woodsman's coat).

## Enemies

Enemies sit centered at the top of the battle table looking toward the player's hand below, so framing and presence matter as much as style:

- **Fill >50% of the frame.** Keep enemies close and commanding (roughly 60–75% of the frame) so they never feel tiny or distant in the battle portrait.
- **Angled body, viewer-directed attention.** Vary poses and cameras freely so enemies aren't stiff mugshots, while turning the head, gaze, or focal action toward the camera (or subtly down toward the player's table) rather than pure sideways profiles walking off a side edge.
- **Design the boss first.** Crop bosses tight enough to run off the frame; stillness reads more imposing than an attack pose.
- **Each act belongs to its boss, without uniform clones.** Normals share the boss's world (materials, motifs, atmosphere) without sharing its silhouette or armor—only the boss should look like the boss. Use the Contrast Matrix above so all 6 normals feel distinct in palette, weather, and silhouette while staying unmistakably inside the boss's world.
- **Vary faces, eyes, and tropes.** Don't repeat glowing yellow eyes or molten rib cages across designs—mix natural eyes, unlit/blank carved eyes, solid blindfolds, faceless hollows, and varied colors.
- **Keep beasts quadrupedal.** For four-legged beasts (bears, wolves, boars, stags), specify true four-legged anatomy on all four paws and avoid humanoid terms (`broad-shouldered torso`, `pauldrons`, `hunched shoulders`), which turn beasts into bipedal cartoon brutes.
- **Each boss has its own appeal:**
  - *Forge Golem:* hidden face, hunched silhouette, industrial furnace scale.
  - *Blood Countess:* beautiful and seductive with her face in full view, frightening through glamour.
  - *Blight Treant:* colossal ancient marsh god dwarfing surrounding trees.
  - *Seraph:* feminine, beautiful, heavenly intimidating, and subtly menacing against radiant clouds or bright marble.
  - *Iron Bear:* colossal true four-legged black-iron grizzly in a highland storm.
- **Keep a boss's middle whole.** Bosses are painted 16:9, but every screen except the fight crops them to the middle 4:3, so the figure must read inside it. To widen an old 4:3 painting, give Flow the picture on a 16:9 canvas and ask it to extend the sides. That keeps the figure as it was.
- **Leave the songs out.** Never take props from a boss's lyrics, such as the Countess's crowns and wine.
- **Guardrail:** Never prompt for a tall pointed hood with a pale mask.

*(Note: Earlier enemies—Forge Golem, Blood Countess, Blight Treant, and Seraph acts—were painted with a separate bold-outlined graphic enemy prompt. Going forward, prefer the unified Curiosa Style Wrapper above so enemies feel hand-painted by the same artist as the cards and Curios.)*

## Working in Flow and auditing

- **Model priority:** Start each session at the top of the list (Flow remembers the last setting) and drop down only on a daily cap:
  1. `Nano Banana 3` at 2K.
  2. `Nano Banana 3` at 1K — **always upscale keepers via Flow's More -> Download -> 2K** before saving to Drive and exporting WebPs (watch the menu position; Move to trash is nearby).
  3. `Nano Banana 2.1` or `2 Lite` only as a last resort; note which pieces used them so they can be repainted on `Nano Banana 3`.
- **Prompt settings:** Thinking level `Medium`, text-only prompts (never attach reference images), 1 candidate while exploring, 4 only when refining a chosen direction. Space prompts out to avoid rate limits.
- **Calibrate before batching:** When starting a new boss or family, generate **2 test shots first** and check them in Flow before running a full batch of 6 so style drift is caught early.
- **Generate-only while exploring:** Never download unpicked 1K candidates while the owner is reviewing live in Flow. Only download (at 2K) the exact tiles the owner favorites.
- **Reject** any candidate with ink outlines, facets the scene didn't call for, comic-book/cartoon drift, or an idea lost at `96px`.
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

- **Format:** Mono MP3 (`card-ripple.mp3` alone is stereo), 44.1 kHz, 96 kbps, peaked near 0 dB, trimmed to at most 1.5 s, saved in `src/assets/sfx/`.
- **Mixing:** Always set playback volume, pitch, and offsets in `src/audio.ts`, never baked into the audio file.

## Music

Tracks come from Suno, saved as stereo MP3s (up to 192 kbps) in `src/assets/music/`. Their first downloads are kept under `~/.local/share/Curiosa/Music/`.

| File | Where it plays |
| --- | --- |
| `title.mp3` (Jewel-Ted Dreams) | Title screen, run setup and run endings |
| `battle/*.mp3` (Bim-Ba Bop, Keh! Koo-oo!) | Every normal fight, taking turns, and the shops between them (muffled) |
| `bosses/<boss id>.mp3` | That boss's fights |

Any MP3 added to `battle/` joins the rotation on the next build. Every track plays from its real beginning to its real end, so leave its opening and its last ring as recorded. How tracks change is described in [Sound](Sound.md#music-between-scenes). Set music levels in `src/music.ts`, never in the file. New tracks should measure between about -16 and -13 LUFS, like the ones already here.

The seven boss songs and their timed words (`lyrics/<boss id>.json`) are exact copies from Alchemy. Each lyric file is timed to one recording and names it by SHA-256, which `npm test` checks, so never re-encode or trim a song. To replace one, time the new recording with Alchemy's `scripts/lyrics-trial/` and copy both files over. The words are sung text and keep their own punctuation. Songs play unmuffled, loop end to beginning, and start at the times in `SONG_STARTS`.
