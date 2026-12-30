# Design review and technical targets

Summary of the December 26, 2026 review (`1f5f1e7`), the implementation pass that followed, and the open device, performance, and UX checks that remain.

## Settled decisions

- **Keep the Google Flow illustration style.** Earlier proposals for a separate illustration style, neutral object grounds, and painted nameplates were withdrawn. Visual standards live in [Artwork](Artwork.md#visual-style-and-google-flow-rules).
- **Core UX pass shipped.** The review's P0/P1 fixes — immediate playable title before shader rehearsal, scoring-card highlights without dimming extras, explicit threat timing and crossed-out cancellations, trade comparisons showing outgoing effects, explicit zero-Omen setup, versioned Daily Deal pools, consistent seed-preserving Restart, and near-miss loss summaries — are implemented and verified in local Chrome.

## Performance and phone targets

Used by `npm run perf` and `npm run perf:gate` (run only on a quiet machine, never as a routine check).

### Phone emulation targets

Because physical phones aren't in the loop, `npm run perf` tests at `390x844` (3x DPR) with main-thread CPU throttling calibrated via `--calibrate` (on a base M5 Mac):

| Profile | Slowdown | Reference device | Target |
| --- | ---: | --- | --- |
| `--phone=middling` | 4.7x | Pixel 5 | 0 dropped frames, >=25% frame headroom |
| `--phone=budget` | 6.0x | Galaxy A16 | 0 dropped frames |
| `--phone=slowest` | 17.5x | Moto G Power 2022 | Informational only |

*Limit:* Only the main thread is throttled; GPU, thermal throttling, and Safari are not modeled.

### Open performance issues

- **Cold-launch shader compilation:** Warm runs drop virtually zero frames (1 in 3,637 on a quiet M5 Mac), but a cold first launch (`npm run perf -- --cold --only=first`) still hitches if the player clicks New Run immediately (up to ~930 ms, or ~1800 ms continuing a late boss). Waiting 5 to 9 seconds on the title lets idle rehearsal cut worst-frame spikes to 100 to 216 ms. Performance fixes must never simplify or drop visual effects; improvements must come from consolidating shaders or preparing them earlier.
- **Budget phone hitches:** On `budget`, frame drops remain concentrated in single transition moments (table lay, Play, opening/closing modal sheets). Slicing screen construction cut fight-entry hitches from ~83 ms to 34 to 50 ms; modal dialog restyles remain a browser cost.

## Open checks (need real devices or the owner)

These items from the review cannot be verified by headless Chrome or the balance bot alone:

- **Real cold devices:** Measure time to title, first deal, and first hit on an actual phone and mobile network.
- **Physical inputs and accessibility:** Full run with a physical gamepad, touch device, and screen reader (focus return, announced plays, non-spoiler labels, enlarged text + high contrast on a short phone).
- **Audio mix:** Balance quiet table, busy Curio chains, and boss breaks on phone speakers and headphones; test restrained music against room ambience.
- **Comprehension:** A fresh [AI player](Playtest.md#the-ai-player) can check part of this. Verify players distinguish spending vs. scoring cards, spot pins and cracks at phone size without magnifying, understand full-shelf trades and permanent bargains, and notice Endless continuation without risking a recorded win.

## Long-term mechanical risks to watch

1. **Do fights change your hand?** Track whether threats, stages, and resistances actually alter card selection and Curio order, rather than turning big hits into mandatory clicks.
2. **Does deck shaping compete with Curios?** Measure how often altered cards are drawn, held, and scored; keep trophies and reagents meaningful alongside Curio multipliers.
3. **Does saving snowball too hard?** Interest plus unused-play payouts can double-reward strong openings; monitor bank size and skipped purchases before tuning payouts.
4. **Do all 7 decks keep distinct identities?** Keep Vellum as the control, investigate Lodestone's slight edge and Reliquary/Iron's lag on paired seeds across Omens 0 to VI, and ensure no unlocked deck strictly outperforms Vellum.
