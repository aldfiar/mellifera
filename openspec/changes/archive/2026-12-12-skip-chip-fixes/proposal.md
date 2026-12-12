# Proposal

## Why

The skip intro/credits chip is unreliable on both clients, and every report traces to a client-side law, not the served data: the TV app never classifies marker-kind sections — the output of server-side skip detection, the feature's whole point — so the chip "sometimes doesn't apply"; on both clients the chip fades away 4 seconds into the range and goes fully inert (a 90-second intro outruns the affordance, and the fading window is dead-clickable); a skip activation that lands back inside the range reads as a silently failed skip; rewinding to before an intro shows no chip until the range starts; and on TV, OK with hidden controls reveals the controls instead of skipping.

## What Changes

- TV classification parity: `skipSectionOf` accepts `kind == "chapter" || kind == "marker"` — the same law the SPA has run since the marker flip — with honest absence preserved (usable numbers, end > start, exact lexicon title).
- Persistence law on both clients: the chip stays fully visible and activatable for the whole in-range stay — no in-range timeout, no in-range fade, no invisible-but-active state — and unmounts behind a short exit fade when the playhead leaves the range. This subsumes the re-arm-on-seek defect: with no in-range fade there is nothing to re-arm.
- Landing re-assert on both clients: after a skip activation, a one-shot guard re-seeks past the end when the playhead lands back inside the same range within a short window — cancelled by any user-initiated seek, never looping.
- Pre-roll presentation on both clients: the chip presents from ten seconds before a range's start through its end (display window only — classification and the activation target are untouched; activation from the pre-roll window is legal and seeks past the end as today).
- TV OK routing: `routePlayerKey` gains an `inRange` input — OK inside a served range's presentation window skips regardless of controls visibility (hidden no longer means reveal-first); outside it today's law stands, and pausing stays on the PlayPause media key.
- Regenerate the embedded web bundle so the SPA-side laws ship in the dist.

The server (internal/stream, skip-detection) is unchanged: every fix is client-side over the already-served wire shape. TV light theme is explicitly out of scope.

## Capabilities

### New Capabilities

(none — every requirement changed here already lives in an existing capability)

### Modified Capabilities

- `web-ui`: the Skip intro/credits chip requirement's presentation law changes — windowed pre-roll presentation replaces the bare in-range lookup, the 4-second in-range fade is retired in favor of hold-whole-stay + exit fade, and activation gains the one-shot landing re-assert.
- `android-tv-client`: the watch-flow chip clause gains the same windowed presentation, persistence, marker-kind parity and landing re-assert; the chip idiom law's fade sentence flips to exit-fade-only; the player key routing law gains the in-range OK exception.

## Impact

- `web/src/lib/skipSections.ts` + `skipSections.test.ts` — windowed presenting lookup (`PRE_ROLL_SECONDS`, `skipSectionPresentingAt`) and the `SKIP_SEEK_PAST_SECONDS` beat hoisted here from its `SkipChip.tsx`-private home (`SkipChip.tsx` and `Player.tsx` import it); classification untouched.
- `web/src/components/playback/SkipChip.tsx` + `SkipChip.test.tsx` — persistence law, exit fade, presenting-lookup consumption.
- `web/src/components/playback/Player.tsx` + `Player.test.tsx` — landing re-assert guard around `handleSkip`.
- `android/src/main/java/tv/mellifera/playback/SkipSections.kt` + `SkipSectionsTest.kt` — marker parity, windowed mirror, the pure landing-guard law.
- `android/src/main/java/tv/mellifera/playback/PlayerScreen.kt` — chip persistence/exit fade, windowed `activeSkip`, routing call site.
- `android/src/main/java/tv/mellifera/dpad/KeyRouting.kt` + `KeyRoutingTest.kt` — the `inRange` routing input.
- `android/src/main/java/tv/mellifera/playback/PlayerOrchestration.kt` — the guard wiring (arm on skip activation, cancel on any other seek, check on readout).
- `web/dist` regenerated (the embedded bundle).
