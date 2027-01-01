# Curiosa

Before changing or reviewing anything visible, use the `design-judgment` skill. This project's guides win where they differ.

Before proposing, changing, balancing or cutting any rule or content, use the `game-design` skill in `.claude/skills/game-design/SKILL.md`. It works from [the design principles](Docs/GameDesign.md).

There are no outside playtesters. Never ask for them or make work wait on them. Follow [the playtest guide](Docs/Playtest.md): the bot for numbers, a fresh AI player for what the screen communicates, and the owner, sparingly, for what is fun. The owner has approved using a subagent as the AI player.

Read [the interaction design guide](Docs/InteractionDesign.md) before changing the game loop, player-facing UI or feedback. Keep the table sparse. Never write instructions on it (“Pick up to 5 cards”, “Tap to buy”): teach through how objects look, move and respond. Favor direct manipulation and feedback through game objects. Reveal intended detail progressively and preserve uncertainty where the player should make a judgment. Read [the dealt screens guide](Docs/DealtScreens.md) before changing the pause menu, This Run, How to Play, Options or New Run, or bringing their look to another screen. Read [the run structure design](Docs/RunStructure.md) before changing runs, decks, difficulty or unlocks, and keep unlocks free of raw power.

Style with the tokens in `src/styles/tokens.css`, not literal values. Give new text a type role (moment, number, name, action, label or text) as described there instead of choosing a weight per element, and keep names in mixed case. Never use middle dots, inline bullets, em dashes, pipe-separated text strings, raw Unicode symbol/emoji hacks, `<Sparkles>` chrome icons, or generic AI marketing copy anywhere in `src/` (enforced by `npm run audit:style`, `npm test`, and `npm run build`); separate metadata with real layout spacing, subtle CSS dividers, or natural phrasing instead.

For visible changes, play the affected interaction at normal size. Check what the player can tell before acting and what visibly changes afterward. Compare supplied sketches or screenshots directly, preserving unmarked details on targeted revisions. For motion, watch the transition through to the next playable state.

## Checks

`npm test`, `npm run lint`, `npm run audit:color` and `npm run build` print failures and little else, so read their whole output instead of piping it through `tail` or `grep`. `node scripts/color-audit.mjs --all` lists every color pair.

Run `npm run build` after code changes (runs `audit:style`, `audit:motion`, `tsc`, and `vite build`). Run `npm run audit:color` after changing a color token and `npm test` after changing the enemy roster or its artwork, or the run, deck, reagent, Omen or unlock rules. Run rules belong behind `src/game/run.ts` (in `runState.ts`, `runCombat.ts` or `runShop.ts`), which the app and the balance bot share; `App.tsx` only presents them.

Every animation must stay on compositor properties (`transform`/`translate`/`scale`/`rotate`/`opacity`), and no two may move the same element at once. The build checks the source for this, and CI plays the game frame by frame with `npm run motion` on every push and holds the deploy if it fails. It gives the same answer on a busy machine and takes about 20 seconds, so after changing motion run just the scenes it touches, as in `npm run motion -- --only=shop,pause`. After a deploy, the separate “Work compared with the last build” workflow warns when that push makes the browser do more work than the build before. Read that warning and explain or fix it.

Don't run `npm run perf` or `npm run perf:gate` as a routine check: this Mac is usually busy, which makes their timing meaningless. Run them only when the owner asks or when chasing a reported stutter, on a quiet machine, and never change code because of a timing result from a busy one or an “inconclusive” gate. Performance work must be a pure win: the game looks and moves exactly as it did. Never simplify, shorten or drop an effect for speed, and never add a graphics setting or a low quality mode. If only a simpler effect would fix a slow frame, leave it and tell the owner. The goal is still full refresh rate with 0 dropped frames, 0 visual teleports and 0 3D flip flashes.

Run the balance report when a change alters how a run plays out: a number, effect, price, chance or pool for health, gold, traits, decks, Omens, Curios, card treatments, reagents, opponents or events. Keep unlocked decks from clearly outperforming the Vellum Deck. Don't run it for wording, art, interface or the play log. It plays on GitHub, not on this Mac: commit, push the branch, run `gh workflow run balance.yml --ref <branch> -f args='--paired'` with any of the bot's options, and fetch the report with `gh run download <run id> -n balance -D <folder>`. Use `--ref main` for the numbers before the change. After a refactor of the rules, run `npm run balance -- --paired --runs=30 --omens=0` before and after instead: it takes seconds, and the two reports should match exactly. That is the most the bot plays here.

Review card treatments and reagent effects at `/?specimens` in development. Read [the deck shaping design](Docs/DeckShaping.md) before changing them.

Read [the artwork guide](Docs/Artwork.md) before adding card, Curio or enemy art, and run `npm run audit:art` on any new or repainted WebP before keeping it. After changing a Curio's layers, run `npm run audit:curios`. Give each picture its own place, camera and palette, and leave out gold rings, sun or moon discs and empty one-color backdrops, which the art had drifted into. Whether the figure or the background has facets depends on the subject, so decide it for each piece.

Read [the saves guide](Docs/Saves.md) before changing what is saved, or how a save reaches iCloud or Steam Cloud.

Read [the enemies guide](Docs/Enemies.md) before changing the roster, and [the sound guide](Docs/Sound.md) before adding or changing a sound.

`npm run layout`, `motion`, `balance` and `perf` enter the gate this Mac's projects share by themselves (`scripts/heavy-gate.mjs`), which runs two heavy jobs at a time. Don't wrap them in `heavy_lane.py`. They may wait up to 15 minutes for a place and are stopped after 15 minutes of running, so run them in the background. Exit code 75 means no place came free and nothing ran, so run it again. Never delete the gate's files to get in: a crashed job frees its own place.

## Layout checks

The game must never scroll. When a change adds, moves or resizes anything on screen, or changes the layout runner, use the following workflow.

1. While working, look at the changed screens on the smallest phones, where most faults start: `npm run build`, then `npm run layout -- --only=<scenes> --size=320x568,667x375 --shots=<folder>`. Name only the few scenes you are working on. Run without `--only`, it plays nothing and says which scenes your changes show in. Add new screens to `scripts/layout.mjs` and keep the affected scenes in `scripts/layout-plan.mjs` current.
2. Don't play the rest here before pushing. CI plays every scene at all 21 sizes, plus four with larger text and 11 of Apple's, in about four minutes, and does so on your branch before it reaches `main`, as [Shipping](#shipping) describes. To look into a CI failure, run its scenes and sizes with `--only` and `--size`, adding `--cutout` if its job had it.
3. A play that fails is played again in a new browser, and only counts if it fails twice. “Passed on a second try” means something depends on timing, usually the check pressing or measuring too soon. If the same scene keeps saying it, fix the cause. Passing scenes are reused automatically. Use `--fresh` for intermittent failures and `--timings` for per-scene measurements. Timing warnings are diagnostic.

## Shipping

Commit, merge and push finished work yourself. The owner has approved this for every task here, so don't ask, and don't end by offering it.

1. Several sessions often work here at once, so make changes in a worktree of your own, not in the shared checkout: `git worktree add -b <task> <folder> origin/main`, with `node_modules` linked from the shared checkout. Once step 4 allows, push it to `main` with `git push origin HEAD:main`, then remove the worktree and its branch. Afterwards, run `git merge --ff-only origin/main` in the shared checkout if it is on `main` with no uncommitted changes, because other sessions start there and worktrees link its `node_modules`. If that changes `package-lock.json`, run `npm ci` there once no other session is running checks. If the checkout can't be updated, leave it alone and say so. Never touch another session's worktree or uncommitted files. Only one session at a time changes `sideways.css`, `short-windows.css` and `responsive.css`: before editing them, check the other worktrees for changes to them (`git worktree list`, then `git status` and `git log origin/main..` in each) and ask that session to land first, or agree who goes.
2. Before committing, run `npm run lint`, `npm test`, `npm run audit:color` and `npm run build`, plus the play checks above that apply. Layout, motion and balance play on GitHub. Don't push if any fail.
3. Commit only the changes that belong to the task, one commit per idea, with a message that says what changed and why. Leave changes you didn't make alone and mention them.
4. Fetch and rebase your unpushed commits if `origin/main` has moved. If the change can affect layout or motion, let CI play your branch before it goes to `main`:
   - Push it with `git push origin HEAD:refs/heads/<task>` and start CI with `gh workflow run ci.yml --ref <task>`. Only `main` can publish. Branches don't wait their turn as `main` does, but GitHub runs 20 jobs at once, so a run can queue for a few minutes when several sessions ship together.
   - Watch that run in the background with `gh run watch`. If it fails, fix it on the branch and run it again. If it passes, push the same commit to `main`, which publishes that build without playing it all again. Then remove the branch with `git push origin --delete <task>`.
   - If `main` moves meanwhile, rebase and repeat the quick checks in step 2. Run the branch again only if what landed touches the same screens or shared styles.

   Other changes go straight to `main`. **A push that changes more than guides publishes the game** to GitHub Pages through `.github/workflows/deploy.yml`.
   **A red `main` comes first.** Every deploy waits on it and it hides new faults, so before pushing look at the newest finished CI run on `main`. If it failed, the next push must fix it. Ask the other sessions who has it (`ListAgents`, `SendMessage`), and take it yourself if nobody does.
5. Check that the CI and deploy runs for your commit pass. Runs on `main` take turns, and a waiting one is cancelled when a newer push arrives, so then check the newest, which holds your commit too. A push that only changes guides (`Docs/`, `.claude/`, `README.md`, `AGENTS.md`, `CLAUDE.md`) starts neither. If one fails because of your change, fix it or revert the commit, then push again.
6. Report what shipped in a line or two.

Never add a Mac runner to a workflow. GitHub often has none free, so Mac and iOS builds are made and checked on this Mac with `npm run release` and `npm run release:ios`, only when preparing a release. Add `-- --publish` only when the owner asks for a release.

Hold the push and ask only when the owner says to wait, the work is unfinished, or it would break existing saves or profiles. Always ask before force-pushing, rewriting pushed history, or deleting work you didn't create.
