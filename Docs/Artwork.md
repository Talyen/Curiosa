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

For a new picture, download the 2K file from Flow, which is an upscale if it was painted at 1K, and keep that file in Drive. Generate the 480 × 640 game copy with `cwebp -q 88 -m 6 -resize 480 0 master.jpg -o name.webp`. An enemy’s is 720 × 540, so use `-resize 720 0`. Check that the card’s corner or the Curio label reads clearly at phone size before shipping.

## Visual style and Google Flow rules

Every picture should feel like the same painter visiting a different place. What holds the collection together is the hand: bold sculptural drawing, jewel-rich color, no ink outlines and one impossible idea. The place, camera, light, palette and materials should change from picture to picture.

### Why this section changed

On December 25 and 26 each repaint was judged against the same five pictures and given stricter rules: one object, an empty sky, a sun or moon disc, a gold ring. The old audit failed busy pictures and passed empty ones. The art became one faceted object on a flat background, over and over. The owner asked for the variety of the early work back. **Don't fix drift by adding another rule about how every picture should look.** Compare with the favorites below and change the scene.

### What to aim for

The owner's favorites in Flow: the mouse on the piano (`arcane-7`), the dreaming ram under the hill (`arcane-10`), the unicorn (`arcane-14`), the candle-crowned king (`fire-13`), the orca (`frost-14`), the snake and frog (`nature-8`), the mantis violinist (`nature-11`), the river king (`nature-13`) and the dragon in a walnut (`nature-14`). The heart filter in the Curiosa project has more. They range from a room to a river to a face that fills the frame.

### Plan the scene first

Decide these before writing a prompt, and make at least three differ from the last few pictures in the same set:

- **Idea:** one impossible transformation, clear at thumbnail size. A king is a melting candle. A goblin's coat is lined with stolen windows.
- **Place:** somewhere particular that could be walked into. A staircase, a rooftop in rain, a birch wood in snow. Never a bare desert, plain or lake by default.
- **Camera:** close, low, overhead, from inside, strongly foreshortened. Centered at eye level is one choice among many.
- **Moment:** something is happening, not just standing there.
- **Light and palette:** a time of day, weather, and two or three main colors.
- **Materials:** name them, so bone is chalky and velvet is soft.

Before starting a set, list the place, palette and time of day for each picture and change any that repeat.

### Used up

These have become habits. Leave them out unless the subject is about them, and never use one in more than one picture in ten:

- a gold ring, halo or orbit
- a large sun or moon disc behind the subject
- cut-glass or low-poly skies, ground and backdrops. A few clean cut planes on the figure itself are welcome, as on the candle king, the river king and the unicorn
- a single-color sky or backdrop
- one object standing on a bare horizon, with or without a tiny figure for scale

### Prompt

Keep the opening and closing, and spend the words on the scene between them.

**Opening:**
> Bold hand-painted 2D fantasy illustration. The figure alone is sculpted from interlocking planes of rich color, long clean facets beside large quiet curves, with light splitting into a second hue along a few edges. Everything around the figure is soft, smooth and painterly, with no facets at all. Sculptural anime drawing with no outer ink outline, edges made by one color meeting another, deep colored shadow masses. Dreamlike magical realism.

**Scene:** the name, then the idea, place, camera, moment, light and materials in four to seven sentences. End with two or three words of mood.

**Closing:**
> Design one unforgettable silhouette, with the beauty and visual rhythm of an Art Nouveau poster. Make the impossible idea obvious at thumbnail size. Portrait 3:4. Full bleed to every edge. No sun or moon, halo, ring, stars, frame or decorative sky motifs. No text, labels, borders or mockup.

The owner chose cut planes on the figure and nowhere else on December 28. The first test suited metal, shields and feathers. On a human shape it turned into comic-book armor, so ask for fewer planes there.

What earlier tests showed:

- "Cut gemstone color" for the whole picture turns skin, cloth and sky into cut glass. Dropping the planes altogether gives inked stock fantasy art, or a smooth, rubbery figure.
- For characters, make the whole figure from one material, such as soot, rust or wax. Add "No ordinary human in costume, no natural flesh tones" and "Let luminous pale tinted light breathe through the image against rich shadows" to the closing. Without them, the first Stoker and Blank came out as comic-book people.
- If a scene comes back fussy, simplify it and bring the subject closer.

### Enemies

Enemies have their own look, which the owner approved on December 28, 2026. It doesn't follow the card prompt above. The Forge Golem and his six normals are the first in the game. Their masters are in `Curiosa/Enemies/Forge Golem act/Masters 2K` in Drive.

- **Each act belongs to one of the seven bosses.** Its normal enemies come from that boss's world and lead up to it. Design the boss first.
- **Every enemy is clear at once.** A smoke wraith, a haunted cage or a hunter with a hook needs no explanation. Skip symbolism, an animal or person with one part swapped, cute animals, and gross detail such as tongues or slime.
- **Only the boss looks like the boss.** Give each normal its own body, size, outline and main color. The first Golem family shared his armor, helmet and extra arms, and the owner saw four more bosses.
- **A shared world ties an act together, not a shared background.** The Golem's act has chains, white-hot metal and coral light in common, but backgrounds can differ, and a simple glowing one can win. The owner preferred the Hook Hunter on plain bright orange to a repaint in a detailed foundry. Don't repaint an approved picture just to make it match.
- **Strong dark shapes, rich color.** One bold silhouette, small lit eyes, a mostly hidden face, and crisp flat planes. Dark outlines are fine here. Darkness alone came out grey and generic, and bright, evenly lit bodies in heroic poses looked like bodybuilders.
- **A boss is enormous.** Crop it close enough that it runs off the picture. Stillness works better than a big attack pose.

**Opening:**
> Bold graphic stylized fantasy game enemy illustration with rich saturated color and strong dark shapes.

**Closing:**
> Shapes cut into big clean angular planes of color, crisp edges, few small details, no grey anywhere. Landscape 4:3, full bleed. No open mouth, no realistic rendering, no text, border, ring, halo or frame.

Never ask for a tall pointed hood with a pale mask. It comes out looking like Klan robes.

### Working in Flow

- Use the best image setting that still has room today, in this order. Move down only when Flow says “You’ve reached your usage limit”:
  1. `Nano Banana 3` at 2K.
  2. `Nano Banana 3` at 1K. **Always finish a keeper with Flow’s upscale:** open the picture’s More menu, choose Download, then 2K. A 4:3 picture goes from 1152 × 864 to 2304 × 1728. It works while the 2K limit is spent and doesn’t change the drawing. Save that file to Drive as the master and make the game’s copy from it, not from the 1K file. “Move to trash” is in the same menu, and the menu opens in a different place on each row, so look before clicking.
  3. `Nano Banana 2.1`, then `Nano Banana 2 Lite`, as a last resort. Tell the owner which pictures came from these, and repaint the keepers on Nano Banana 3 once it is back.
- Images cost 0 credits but have daily caps, so spare credits don’t help. On the owner’s Pro plan, checked December 28, 2026, [Google lists](https://support.google.com/flow/answer/16729550?hl=en) 75 images at 2K, 150 at 1K, and 1,000 shared by 2.1 and 2 Lite. Four candidates count as four. Each cap resets 24 hours after the first image made with it. Start each session by going back to the top of the list, since Flow keeps the last setting.
- Set the thinking level to `Medium`. Ask for one image per prompt while testing broad ideas, and four only when refining a design the owner has picked. `3:4` for cards, Curios, Omens and events, `4:3` for enemies, `1:1` for reagents and `16:9` for endings.
- Write text prompts only. Never attach or reference an image.
- Keep to a few prompts per session, spaced out, to avoid Flow's rate checks.
- Curios are full bleed. Continue the scene to the bottom edge and leave no space for names, prices or a border. Only playing cards need a quiet upper-left corner.
- Reject a candidate with ink outlines (except on enemies), a cut-glass sky, or an idea that is lost at `96px`. If all four fail, change the scene and try again.

### Before keeping a picture

1. Run `npm run audit:art -- <file>`. It fails a picture that is more than 40% flat. That is all it can judge.
2. Run `npm run audit:art -- --board` and open `review/art-board.html`. Look at the new picture among its set and the favorites. If you could mistake it for its neighbor, change the place, camera or palette.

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
