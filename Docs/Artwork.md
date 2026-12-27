# Artwork

How to add card, Curio, enemy and other art.

The private Curiosa folder in My Drive holds the original artwork. The game ships local WebPs and works without Drive access. Keep the masters outside the checkout.

- **Cards** uses `element-rank.jpg`, with numeric ranks from 2 through 14. `Clean masters (use these)` holds the 2K art the game uses. Put new cards there. `Originals (painted corners)` keeps the first 52 as generated, for reference only. The game draws the rank and element in the upper-left corner, so the art must leave that corner empty: when generating art, ask for a pale, uncluttered upper-left corner with no text or symbols. Save the matching WebP in `src/assets/cards/`. The table and deck pick it up automatically. A card without art falls back to the drawn face, so a partial set is fine.
- **Curios** uses the item's name in lowercase with hyphens. Save the matching WebP in `src/assets/curios/` and map its stable game ID in `src/components/CurioArt.tsx`. Several IDs predate the current names, so look up the ID in `src/game/data.ts`. Names and prices are rendered by the game. A Curio without art keeps its drawn emblem.
- **Reagents** uses the stable ID from `src/game/reagents.ts` for each square illustration. Keep the 2K JPEG in Drive and save the 480 × 480 WebP in `src/assets/reagents/`. The Apothecary, Satchel, Cabinet and specimen sheet pick it up automatically. A missing portrait falls back to the drawn form.
- **Decks** uses the deck ID for each 2K JPEG in Drive and its 480 × 640 WebP in `src/assets/decks/`. The deck rack and Cabinet share the styles in `src/components/menu.css`. Keep Lodestone’s veins red against grayscale stone so the rack can shift their hue to match the run’s element.
- **Tomes** use the poker hand key from `src/game/pokerEngine.ts`, including underscores. Keep the 2K JPEG in Drive and save the 640 × 360 WebP in `src/assets/tomes/`. Fill the left half with the subject and keep the right half quiet for the title and price. Check both the two-book and three-book shops.
- **Omens** use the lowercased Omen name with spaces replaced by hyphens. Keep the 2K JPEG in Drive and save the 480 × 640 WebP in `src/assets/omens/`. Run setup and the Cabinet share these portraits.
- **Events** use the event ID from `src/game/events.ts`, which can differ from the name on screen (`crucible` is The Furnace). Keep the 2K JPEG in Drive and save the 480 × 640 WebP in `src/assets/events/`. The event screen and This Run share it. Show the person and the thing they trade in, large enough to read at thumbnail size, and leave any cards in the scene blank. `npm test` fails if an event has no portrait.
- **Charters and the crate** have no image files. They are drawn in `src/components/ShopArt.tsx`.
- **Endings** holds the 2K masters for `victory.jpg` and `defeat.jpg`. Save the wide 1200 × 675 WebPs in `src/assets/endings/`. The game adds the result, run details and unlocks below the illustration.
- **Enemies** holds the source illustrations described in [the enemy notes](Enemies.md).

For a new card or Curio, download the 2K upscale from Flow and keep that file in Drive. Generate the 480 × 640 game copy with `cwebp -q 88 -m 6 -resize 480 0 master.jpg -o name.webp`. Check that the card’s corner or the Curio label reads clearly at phone size before shipping.

## Visual style and Google Flow rules

Keep the original Google Flow art direction across the collection. Curios are full bleed on all four sides. Continue the scene to the bottom edge. Do not reserve space for names, prices, a caption strip or a border in the illustration. Check the whole portrait in the Cabinet and with the live shop name over it. Resolve legibility in the overlay. The playing card corner instruction applies to playing cards only.

- **Never use specific image references in Google Flow.** Always generate from text prompts alone; do not attach or reference existing images in Flow.
- **Pace Flow sessions gently:** Keep automated batches small (2–3 prompts per session, spaced out) or generate in Flow directly and hand off the 2K downloads for `cwebp` and `npm run audit:art`, so we avoid triggering Google Flow's unusual-activity / rate-limit checks.
- **Settings:** `Nano Banana 3`, `3:4` portrait for Curios/Omens (`1:1` for Reagents, `16:9` for Endings), `Thinking level: Medium`.
- **Golden Anchors (the locked visual standard):** `fire-6`, `nature-6`, `lone-wolf`, `elemental-chalice`, and `pyre-heart`. Every new or repainted asset must sit cleanly beside these five at `96px` thumbnail width and pass `npm run audit:art <file>`.
- **Never settle for the "best of 4":** If all four candidates from a Flow generation show ANY disqualifier below, discard all four, simplify the scene, and regenerate:
  1. **Faceted or low-poly sky/background** (facets belong ONLY on the central hero subject; the sky and upper half must be a smooth, flat, quiet color field).
  2. **Black ink outlines** or comic-book linework.
  3. **Diorama bloat** (villages, bridges, canals, dense forests, multi-building backgrounds, or >3 competing visual elements).
  4. **Full-spectrum muddy RPG rendering** or glowing magic smoke/sparkles.
- **Describe the scene like a screenprint tarot plate:**
  - Name **2 or 3 colors** and where each one goes (e.g., *deep plum sky, vermilion heart, warm antique gold halo*).
  - Give it **one bold central object or creature** and **one quiet surreal twist** (e.g., a campfire inside the wolf, a wave standing up in the cup); never ask for a "world unto itself", villages, or crowded scenery.
  - Keep the upper half spacious and quiet around a single flat sun/moon disc and fine gold line ring.
  - Never ask for gems, crystal, prisms, or iridescence in the scene unless the subject itself is made of them. Describe matte surfaces (stone, cloth, wood, brass, fur) plainly.
- **Still to repaint this way:** `silver-thimble`, `siphon-vial`, `tally-stick`, `twin-prism` and `wax-seal` (plus revisiting `unbroken-seal`, `gilded-tray`, `lead-plummet` and `null-prism` with atmospheric backdrops and no floating gold ring). Take each name off this list once it’s done.
- **Canonical Curio prompt template** (recovered verbatim from the original Dec 16–17 Curios: `pyre-heart`, `elemental-chalice`, `wayfarer-compass`, `hourglass`, `sundial`, and confirmed by `beggars-bowl`, `clockwork-key`, `courtly-bell`). Wrap every Curio’s ultra-simple 2–3 sentence scene in this exact prefix and suffix verbatim—never alter the prefix or suffix:

  **Prefix:**
  > Bold fantasy illustration built from interlocking planes of cut gemstone color. Sculptural anime drawing with no outer ink outline, deep colored shadow masses, long sharp facets beside large quiet curves. Refracted light splits into a second hue at the edge like a prism. Keep highlights contained within the facets. Graphic hand-painted 2D. Dreamlike magical realism.

  **Middle (unique scene, 2–3 sentences max):**
  > `[Curio Name].` One bold central object with one quiet surreal twist set against a spacious, atmospheric backdrop (distant mountain ridges, canyon cliffs, a soft sunset/dusk horizon glow, calm reflective water, or a quiet arch—never a sterile blank void, and never cluttered villages, dense forests, or busy low-poly skies). Name 2–3 colors and where each goes; describe plain matte materials (stone, brass, wood, cloth); at most one tiny figure/animal for scale.

  **Suffix:**
  > Portrait 3:4. An original illustrated tarot arcana. Full bleed, color right to every edge. A ceremonial composition with profound stillness and a sense of fate. Bold shapes legible in miniature. No words, letters, numerals, labels, blank margins, mockup or card title.

  *(Only include a fine antique gold astronomical ring or tiny four-point stars when the Curio's subject is itself celestial, like a sundial, astrolabe, or moonlit scene—never force a floating gold circle onto mundane objects.)*

## Sounds

The library masters are in My Drive under Shared Assets, Audio, Source Library. Cut one clean take to the length the moment needs, a second and a half at most. Keep it mono at 44.1 kHz and 96 kbps, peak it near 0 dB, and save it in `src/assets/sfx/`. Set how loud it plays in `src/audio.ts`, never in the file. The coins are from EffectsWorks Coinage, `goods` and `book-shut` from 3maze Books and Magazines, `glass` from Eiravaein Works, `thud` from Gamemaster Audio Punch Sound Pack, `boom` from Federico Soler Fernandez Effective Trailer and `topple` from Red Libraries Bodyfall.

The [sound audit](Sound.md) maps the additional foley to its sources, actions and timing.

## Music

Tracks come from Suno. Save each as an MP3 (stereo, 128 to 160 kbps) in `src/assets/music/`, and the next build plays it:

| File | Where it plays |
| --- | --- |
| `title.mp3` | The title and the end of a run |
| `act-1.mp3`, `act-2.mp3`, `act-3.mp3` | Fights in that act, and its shops, muffled as if from the next room |
| `boss.mp3` | Every boss |

Any of them can be missing: the game plays the nearest it has, and the table's ambience alone if there are none. A track is laid over its own beginning for three seconds as it ends, so it needs no loop point, but its last seconds should be as steady as its first. Two to four minutes is plenty. The last play of a fight opens the sound up by itself. The Music slider appears in Options once there is a track. Set how loud the music sits in `src/music.ts`, never in the file.
