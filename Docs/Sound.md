# The sound of the table

The table is close enough to hear a fingertip. The further a sound carries, the more it should matter. Keep music and room tone on their existing controls. The effects slider previews the same glass strike used in play.

## Listening audit

The old pickup had about 100 ms of lead-in. Its loudest contact came at 159 ms, after the drag cue had already stopped. Selection now starts inside the recording. A different pair of recordings handles the committed hand, so a stack folding down sounds different from five cards being picked up.

A card, a Curio and an unlock used to repeat the same multi-note chime. A single glass tap now carries the count. Each step releases the previous ring, and the pitch climbs over the same nine notes however long the count is (`noteOf` in `climb.ts`). A long count shares them out, and only the last multiplier rings the top one. This matters most with Echo, Turbo and a hurried count. The step comes from the scoring engine so a suppressed treatment stays silent.

| Moment | What to listen for |
| --- | --- |
| Pause menu and its screens | Each card thrown on the pile lands as card stock. The strings that carry the settings are plucked one after another. |
| Title, setup and Collection | A latch for buttons, wood for tabs, card stock for deck and Omen choices. Paper sheets rustle. Felt views lift and settle. Closing into another sheet leaves room for its opening. |
| Hand and shelf | Selecting lifts in pitch, a little higher for each card chosen, and clearing drops. A better hand rings softly, fuller for a rarer one. Reordering cards brushes their edges. Moving a Curio picks it up, ticks past its neighbors and sets it down. An ineligible pick knocks low. A Curio that grows rings once, higher the more it is worth, with a fifth and a thud at a round number. |
| Deal, sort, play and discard | A fan opens, a shorter fan sorts, a snap commits and the stacks ripple back. Each played card taps as it is laid down. Discards leave one by one, and each replacement flicks in. Copper pays on discard. A Censer sounds when it catches an element. |
| Scoring | Echo clicks on the repeated step. Fossil adds wood, Etched steel, Runed fire, Gilded coins, Chimera shimmer and a held Talisman a lower resonance. Crystal cracks briefly, then breaks longer. Curio Power adds a peg knock, Mult a second glass tone and multiplication a deeper impact and shimmer. |
| Affinity and strike | Fire flares, Frost splinters, Nature rustles and Arcane shimmers. Resistance lowers the sound. The total closes with a knock, and one of 100,000 or more bursts once before it leaves. The flight is the same for every outcome. Armor, stage break and lethal weight wait for contact. A moment after a hand that beats the player's best ever, one deep knock sounds with three low rings over it. |
| Opponent | A heavy book lands on arrival. A boss adds low room resonance. Snatch pulls a card, Steal takes coins, Sap drags paper and Hush draws air away. A boss’s trait sounds just after: a boulder topples, snow crackles, and the Countess’s Queen gleams low. The fall lands separately when animated. |
| Reagents | Vials clink. Burn catches fire, Whet scrapes, Pin clicks, Copy doubles, Distil pours and drops. Infuse pops the cork and sounds the element. Treatments finish in their own material. Shop samples and the satchel share these cues. In a fight they wait until the jar reaches the card, and a soft landing follows. |
| A new act | One long, low sweep of cloth as the deck crosses, then a soft settle on felt. Nine quick card taps were too aggressive here. |
| Meeting and shop | A meeting turns a page. The choice acts on its materials. Dice tumble, the furnace burns and the flask pours. Gold sounds only when the purse changes, and coins paid across the counter each tap as they go over. A bought Curio lands with a soft thump. The bounty pours, coins from plays and interest each land a little higher than the last, goods ripple into place, or tap down one by one after a reroll, a finished Curio lands last with a thud and its material (Lustrous rings up, Radiant swells low, Weightless only breathes), a crate unlatches and purchased items sound at their destinations. |
| Endings | A beaten opponent gives way with a soft low boom, then a long dry breath carries its dust off, slower for a boss. A loss closes the book over a low decay. A win strikes once for each letter and opens into resonant glass. The cards of the last hand and each thing the run found follow their own landings. |

Hover, idle tilt, passive lighting, size changes, automatic focus and empty felt stay quiet. Continuous effects and purely visual echoes share the sound of the action that started them. No preview announces damage, a kill, the next draw or the contents of a crate.

## Listening decisions

Keep the fan, ripple and dry pickup. The short click leaves space for quick selections. A quieter recording of a card landing on felt gives the return, refill, commit and individual scoring taps some weight. Keep the rising glass count. The old total switched to a synthetic chirp, so the peg now strikes two closely spaced glass pitches. The second rises or falls with the figures. Keep the impact, block, stage crack and low fall separate. The short leather sweep leads into contact and leaves the hollow rush for Hush.

Heat used to splinter like Frost, Root shuffled like Sap and Maul sounded like a slower Snatch. Heated metal, leaves catching against wood and paper tearing now distinguish them. The same steel scrape connects applying Etched with scoring it. Keep the liquid drops and cork, the latch and wooden tabs, and the contrasting glass and book endings.

Keep the single spinning payment and short sale jingle. The bounty used to sound like two separate sales. Listen for a continuous spill into leather. The dice should bounce and settle instead of knocking twice.

These five cuts come from Drive under `Shared Assets/Audio/Source Library`. The last column identifies the exact master by filename suffix.

| Cut | Library and take | Source ID |
| --- | --- | --- |
| felt | Timothy McHugh, Playing Cards & Betting Chips, dealt onto felt 43 | 7c8f32b690ad942b |
| sweep | Soundbits, Just Whoosh 3, cloth leather fight 174 | b0470976fc6f275a |
| coins-pour | Effectsworks, Coinage, leather pouch drop, second take | bbe032a583692ea4 |
| tear | Sounds Hunter, Paper Sound Effects, tearing 05 | 6e793e02e2840d39 |
| dice | George Karagioules, SFX for Board Games, dice 9 | e04104edb99fe5f5 |

## Overlap and playback

A single pointer move can cross a whole hand. Let the first contact through immediately. Group repeated lifts and lowers separately within 25 ms, slips within 32 ms and refusal knocks within 90 ms. These intervals use the audio clock. Rejected repeats never extend the wait. Keep the different layers of a strike, score and payout independent. The glass count already fades its previous ring.

Check an eight-card sweep with five free seats and again with none. At full master and effects volume, eight simultaneous refusal knocks peaked about 0.7 dB above full scale before grouping and about 13 dB below it afterward in a 48 kHz Chrome offline render with 4x peak interpolation. A compressor alone can let short peaks through. Check long counts at normal speed, Turbo and hurried Turbo, including the hit and fall. Repeat in a boss fight with its song playing, since music joins the master after the effects compressor.

Keep important contacts audible in either ear. The effects are centered, with a nearly mono stereo recording for the ripple. Check the summed mono signal and listen with the bass rolled off. The crack should carry an impact on a small speaker even if the low boom goes away. Keep lossless masters for future edits. Existing effects include both 44.1 and 48 kHz sources. Avoid a second lossy encode just to match sample rates.

## Music between scenes

Tracks have their own keys and tempos, so two are never mixed. The old one fades, the table is heard for a breath, and the new one starts on its own first note at full level (`src/music.ts`).

| Change | What is heard |
| --- | --- |
| Title to a run, and back | A short fade, then the new track about 1.3 s after the change |
| Fight to shop and back | The same track carries on, as if from the next room, then opens up. The final play opens it fully |
| Into a boss | The music is cut short and the boss's song starts about a second later |
| A boss falls | Its song dies away slowly, with room for the fall, before the shop or the ending has music |
| One battle track to the next | The next begins over the last ring of the one before, wherever that lands, and never because a fight ended |

Turning straight back while a track is still fading brings it back instead of starting it over. Battle tracks are about a minute long, so they take turns and a launch can begin with either. The title's music starts with the app. A website can't make a sound until the first press.

## Sources and checks

The export format is in [Artwork](Artwork.md#sounds). Eight original OpenAI Sound foley reels supplied fourteen new mono cuts. The local masters are under `~/.local/share/Curiosa/Foley/`. The cuts were trimmed, filtered, faded and peak matched before MP3 encoding. Set playback levels, offsets and pitch in `src/audio.ts`.

| Reel | Cuts |
| --- | --- |
| wood | latch, peg, knock |
| cards | flick, snap |
| liquid | cork, drop, pour |
| magic | gleam, rush |
| bell, crate, leaves, stone | bell, crate, leaves, whet respectively |

For a listening pass, turn Music and Ambience down independently. Compare a single card with a full hand. Discard, drag, hurry a retrigger chain, let an enemy act and break a stage. Compare a paid purchase with a free pick. Check a win and a loss. Repeat at Turbo and confirm that impacts still land with the health change. Check mute and restore the listening levels.
