# Curiosa

A card game prototype set at an enchanted card table. Play poker hands from an elemental deck of Fire, Frost, Nature and Arcane cards to wear down each opponent. Collect Curios that change how hands score, study Tomes to level up hands, and use reagents to reshape the cards in your deck.

Built with React, TypeScript and Vite.

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:5173. `npm run build` type-checks and makes a production build in `dist/`.

To play in its own window on macOS or Windows, run `npm run dev:desktop` for live reload or `npm run desktop` for the production build. Electron downloads itself on first use. The browser and each desktop command keep separate saves.

`npm run package:desktop` builds an installer for the computer it runs on, into `release/`. It has no developer certificate, so macOS and Windows warn before opening it on another machine.

### Release it

Mac releases are built on a Mac you own, never on GitHub, which often has no Mac free. Raise the version in `package.json`, push it to `main`, wait for CI to pass, then run:

- `npm run release` to build the Mac installer, sign it, have Apple approve it (notarize), and open the packaged app out of sight to prove it starts. Nothing is published. Add `-- --unnotarized` to test signing without asking Apple.
- `npm run release -- --publish` to do the same, put the installer on a draft GitHub release and push the version's tag. The tag has GitHub build the Windows installer and publish both (`.github/workflows/release.yml`). The Windows one isn't signed. If that build fails, rerun it from the Actions page.

The Mac installer is for Apple silicon. A Mac needs setting up once before it can release:

1. Accept any waiting agreement at [developer.apple.com/account](https://developer.apple.com/account). Apple refuses to approve apps until you do.
2. Have a Developer ID Application certificate and its private key in the login keychain. `security find-identity -v -p codesigning` lists it. To make or renew one, choose Request a Certificate from a Certificate Authority in Keychain Access, save the request to disk, upload it at [Certificates](https://developer.apple.com/account/resources/certificates/add) as Developer ID Application, then open the downloaded file. The current one lasts until January 29, 2028. Releases use whichever lasts longest and warn when it has under 60 days left. Apps signed before a certificate expires keep working.
3. Make an app-specific password at [account.apple.com](https://account.apple.com), then run `xcrun notarytool store-credentials curiosa` with your Apple ID, that password and your team ID. It is kept in the keychain.

### Release it for iPhone and iPad

`ios/` wraps the production build in a small native app with [Capacitor](https://capacitorjs.com). Nothing builds it day to day, on GitHub or here. When a release is being made, run these on a Mac with Xcode and an iOS simulator:

- `npm run release:ios -- --unsigned` to build it and open it in a new, hidden iPhone simulator to prove the game appears. It needs no Apple account.
- `npm run release:ios` to do the same, then sign it for the App Store and leave the `.ipa` in `release/`.
- `npm run release:ios -- --publish` to do all of that and send it to App Store Connect, where it shows in TestFlight. It only takes the newest commit on `main`, once CI has passed. Submitting it for review stays a press of a button there.

The version comes from `package.json`, as on the Mac. The build number is the count of commits, since Apple takes each number once, so a second upload needs a new commit.

Before the first signed build:

1. Sign in to Xcode with the Apple account, under Settings, Accounts. Xcode then makes the App Store certificate and profile itself. The team is read from a certificate already in the keychain. Set `APPLE_TEAM_ID` to use another. The app also asks for iCloud, which Xcode adds to the app's ID by itself.
2. Make the app at [App Store Connect](https://appstoreconnect.apple.com) with the ID `io.github.talyen.curiosa`, which can't change after the first upload.
3. Give it the [privacy policy](https://talyen.github.io/Curiosa/privacy.html) and [support](https://talyen.github.io/Curiosa/support.html) addresses. Both pages are in `public/` and are linked from Options, as Apple asks. Change the policy, and its date, in the same push as anything that changes what the game stores or sends. Licenses, beside them, is made by the build from the libraries and fonts it bundled (`scripts/licenses.mjs`).
4. Answer its questions. The game collects nothing, tracks nobody and uses no encryption of its own (`ios/App/App/PrivacyInfo.xcprivacy` and `Info.plist` say so in the app). It has poker hands but no betting.

A simulator can't show everything. Before submitting, play one run from TestFlight on a real iPhone and check:

- Cards, buttons and long presses feel right under a thumb, both ways up, and hits can be felt.
- The ring switch silences the game, and music playing from another app carries on.
- The run is still there after the app is closed from the app switcher.
- A run started on the phone continues on an iPad with the same Apple Account, as [the saves guide](Docs/Saves.md) describes.
- It stays smooth and cool through a whole boss fight.

To work on it by hand, run `npm run build`, then `npx cap sync ios`, then `npx cap open ios`. `src/device.ts` holds everything the game does differently inside the app. After raising a Capacitor version, run `npx cap sync ios` and commit what changes.

## Controls

Everything works by mouse or touch. Options lists the keys, and the controller buttons once a controller is connected, and both can be changed there (`src/bindings.ts`). Ask `isKey` whether a key does something instead of comparing letters. Arrow keys and controllers move focus between whatever is on the table, so new buttons need no extra wiring (`src/input.ts`). Tapping the table, or pressing Enter, hurries a hand that is scoring.

## Check it

```bash
npm test
```

The tests need Node 24, which runs the TypeScript game rules directly. They check the enemy roster and its artwork, the nine-fight run, traits, decks, Omens, unlocks, card treatments and reagents.

```bash
npm run lint
```

Oxlint looks for likely mistakes. Rules that are off, and why, are in `.oxlintrc.json`. The build holds `src/` to `noUncheckedIndexedAccess` and `erasableSyntaxOnly` (`tsconfig.json`): anything read from a list may be missing, so handle that or use `at` and `oneOf` from `src/game/list.ts`. `verbatimModuleSyntax` makes every type import say `type`, since Node runs `src/` for the tests, the bot and the layout check without the compiler, and an import of a bare type fails there.

```bash
gh workflow run balance.yml --ref <branch> -f args='--paired'
```

The balance report runs on GitHub, with any option in `scripts/balance.mjs`. `gh run download <run id> -n balance -D <folder>` fetches it. Locally, `npm run balance` plays at most 30 runs a row, for checking that a refactor changed nothing. The report plays 150 runs per deck and Omen, or as many as `--runs` says, with a simple bot. [The run design](Docs/RunStructure.md#balance) explains how to read it.

To try the late game, open http://localhost:5173/?unlock-all during development. It unlocks every deck, Curio and Omen for that visit without reading or overwriting your saved profile or run.

To review card treatments and reagent effects, open http://localhost:5173/?specimens during development. It shows each one at rest and on a loop, with a quarter-speed switch.

```bash
npm run audit:color
```

The color audit checks the token pairs from `src/styles/tokens.css` for contrast and color-blind separation. Update its pairs in `scripts/color-audit.mjs` when you add a color token or use one on a new surface. `npm run audit:style` checks `src/` for banned punctuation, stock phrases and CSS variables that don’t exist, and runs as part of the tests and the build.

`npm run audit:art` looks for pictures that are too plain, and `npm run audit:curios` checks that each Curio's painting comes apart cleanly up close. Both need Python with Pillow, and the second also needs numpy and scipy. [The artwork guide](Docs/Artwork.md) says when to run them.

```bash
npm run layout -- --only=shop
```

Build first. The layout check plays the production game in headless Chrome. It checks that actions reach the expected state, then looks for scrolling, clipping, overlaps, broken images and browser errors. Add new scenes to `scripts/layout.mjs`. The checks that run inside Chrome live in `scripts/layout-page.mjs`.

| When | Command | Coverage |
| --- | --- | --- |
| Iterating | `npm run layout -- --only=shop,crate` | The scenes named, at 320×540 and 667×375 |
| Looking closer | `npm run layout -- --only=shop --size=390x844,844x390` | The scenes and sizes named |
| Before a layout change reaches `main`, and on every push to it, in CI | `gh workflow run ci.yml --ref <branch>` | Every scene at all 21 sizes, larger text at four, and 11 of Apple's screens |

The full check runs only in CI, which holds the deploy if it fails. Locally the scenes must be named. Without `--only` it plays nothing and lists the scenes that show your changes, from branch commits, working edits and untracked files, or says any scene may for shared or unmapped files.

- Passing scenes carry over between passes for matching builds, source fixtures, runner, browser, day and text mode. Add `--fresh` to force a replay. CI and screenshot runs always replay.
- Add `--timings` for all measured scenes. Local timings in `review/layout-timings/` include startup, interaction and inspection. A warning means the same scene averaged over 50% and 250 ms longer across the measured sizes than in previous runs. Check machine load before drawing conclusions.
- Use `npm run layout -- --size=390x844,1440x900 --only=shop,crate` for a focused pass.
- Add `--large` for Larger Text and High Contrast. Add `--failures=review/layout` for screenshots of faults or `--shots=review/layout` for every step.
- Add `--cutout` to check the game as an app on iPhones and iPads, where it fills the screen and has to stay clear of the camera, the clock and the home bar. It uses three of their sizes, and CI plays all 11.
- To reproduce a CI failure, run `npm run build -- --base=/Curiosa/` then `npm run layout -- --base=/Curiosa/` with the scenes and sizes that failed.

CI skips pushes that only change guides. Otherwise it builds once. If that very build has already passed on a branch in the last week, `main` publishes it without playing it again. If not, twelve jobs share out every scene at every standard size, with larger text on phones, a tablet and a desktop, and on the iPhone and iPad app’s screens. How long each scene takes is in `scripts/layout-plan.mjs`, and only affects how evenly they are shared. They swap each painting for a flat picture of the same size, because drawing the art takes most of the time and can’t move anything. Screenshots of faults show those stand-ins, so add `--art` or `--shots` locally to see the real thing. Failed jobs attach screenshots when available. The two balance jobs run 300 paired seeds per row and reuse reports while the rules, bot, settings and runtime are unchanged. The first-run row belongs to Omen 0. Trait summaries are per job.

Two motion jobs play every scene with `npm run motion`, turning its clock one frame at a time, with the browser’s own animation clock stopped, so a slow or busy machine can’t change the answer. They fail if the page throws an error, a card jumps, a card flashes its other face, two animations move one element at once, or an animation needs layout or paint. They use the same stand-ins. Locally, name the scenes you changed, as in `npm run motion -- --only=shop,pause`. A separate job runs `npm run audit:fouc`, which opens the main screens with nothing cached and slow pictures, and fails if one shows before its art and fonts are ready, or throws an error. After a push to `main` passes, a separate workflow (`.github/workflows/work.yml`) plays that build and the one before it side by side, with the real art, and warns if the new one needs more layout, styling, script or code. It never holds a deploy. None of these can measure frame rate.

On main, CI publishes the tested build through the Pages workflow after all checks pass. To play every browser check again and redeploy, run **CI** manually on main.

`npm run perf` measures smoothness. After a build, it plays set scenes in a desktop window kept behind your other windows, and reports the slowest 1% of frames, late frames and dropped frames. Leave the machine otherwise idle while it runs, because its results mean nothing on a busy one. Add `-- --phone=budget` or `-- --phone=middling` to stand in for a phone (see [the design review](Docs/DesignReview.md)). `npm run perf:gate` fails on any drop, jump or flip flash. It draws a plain moving square around each scene, and answers “inconclusive” (exit code 2) when the machine was too busy to judge. Use it before a milestone or when chasing a stutter, not after every change. Add `-- --cold` to measure a first visit, with no compiled graphics to reuse, `-- --cold --only=first --settle=5000` for a new player who reads the title for five seconds, `-- --built` to list the graphics programs the loading screen missed, or `-- --uncapped` to run past the display's refresh rate.

## Where things are

- `src/game/`: the rules and data. `run.ts` is the way in to a run and every move in it, shared by the app and the balance bot. The rules behind it are in `runState.ts`, `runCombat.ts` and `runShop.ts`.
- `src/App.tsx`: presents a run and animates each move
- `src/components/`: the table, shop and dialogs, with the styles that belong to one component beside it
- `src/styles/`: shared styles, loaded in order by `src/index.css`. The design tokens and type roles are in `tokens.css`.
- `src/input.ts`: arrow-key and controller input
- `src/storage.ts` and `src/preferences.ts`: what is kept between visits
- `src/cloud.ts`: how saves reach iCloud and Steam Cloud, and what wins when two devices differ
- `src/assets/`: illustrations and sounds
- `public/`: the app icons, the web manifest, the privacy and support pages, and the service worker that lets the game run offline
- `desktop/`: the Electron window, its save file and its icon
- `ios/`: the iPhone and iPad app, and `src/device.ts` for what the game does differently in it
- `tests/`: the rules, roster and style tests
- `scripts/`: the balance report, the layout and smoothness checks, and the color, style, motion, art and first paint audits
- `review/`: local playtest screenshots, ignored by git

## Design notes

- [Design principles](Docs/GameDesign.md): what makes a run worth playing again
- [Competitive plan](Docs/CompetitivePlan.md): what is being worked on, what is on hold and the open gates
- [Interaction design](Docs/InteractionDesign.md): how the table should behave, and what the player should and shouldn’t be told
- [Dealt screens](Docs/DealtScreens.md): the look and motion of the pause menu and the screens it opens
- [Runs, decks and progression](Docs/RunStructure.md): acts, enemy traits, decks, Omens, unlocks and balance, with [what past changes measured](Docs/BalanceNotes.md)
- [Deck shaping](Docs/DeckShaping.md): card treatments, pins, reagents and specimens
- [Enemies](Docs/Enemies.md): the roster, affinities and where the art came from
- [Playtesting](Docs/Playtest.md): what the bot, an AI player and the owner can each tell us, with [notes from past sessions](Docs/PlaytestNotes.md)
- [Artwork](Docs/Artwork.md): how to add card, Curio, enemy and other art
- [Sound](Docs/Sound.md): what each sound means and where the recordings came from
- [Saves](Docs/Saves.md): what is kept, how it reaches iCloud and Steam Cloud, and which copy wins
- [Design review](Docs/DesignReview.md): phone performance targets and checks that still need a real device
