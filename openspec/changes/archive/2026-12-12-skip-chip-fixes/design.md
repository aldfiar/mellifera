# Design

## Context

PR #50 taught the SPA to classify marker sections and left the TV a chapter-only classifier; the chip's presentation law on both clients dates to watch-flow-polish 3.1 (a 4-second in-range fade, then inert). The skip-detection pipeline now serves `kind: "marker"` sections on the same wire shape as chapters, so every fix in this change is client-side law over data that already exists. Grounding at HEAD f571462: `SkipSections.kt:119` (`kind != "chapter"` → null), `SkipChip.tsx:18` (`SKIP_FADE_MS = 4000` + `faded` → `pointer-events-none opacity-0`), `PlayerScreen.kt:232-236` (alpha holds 4 s, tweens to 0 over 4 s), `Player.tsx:409` (`handleSkip` seeks to `end + 0.5`), `KeyRouting.kt:43` (OK hidden → `ShowControls`), `PlayerOrchestration.kt:213/218` (`seekBy`/`seekTo` — every TV seek funnels here).

## Goals / Non-Goals

Goals: one presentation law per concern, mirrored across both clients — classification parity, persistence, pre-roll window, landing re-assert, OK routing.

Non-Goals: server changes (none — the wire shape is served); TV light theme (explicitly parked); dimming the chip to a ghost (if ever wanted, it must stay clickable — not in this change); a general rework of the player overlay; changing `skipSectionAt`'s containment law (start-inclusive/end-exclusive stays, pins intact — the skip target must keep leaving the range closed).

## Interfaces (cross-group)

The web `web/src/lib/skipSections.ts` ↔ android `SkipSections.kt` mirror law extends to every constant and predicate this change adds — same value, same predicate shape, same honest-absence rule, both JVM/JS-pinned:

| Shared law | Web | Android |
|---|---|---|
| Classification: `kind` `chapter\|\|marker`, usable numbers, end > start, exact lexicon title | `classifySkipSection` (unchanged since PR #50) | `skipSectionOf` (this change flips it) |
| Pre-roll constant `PRE_ROLL_SECONDS = 10` | new const in `skipSections.ts` | new const in `SkipSections.kt` |
| Windowed presenting lookup: first range in served order with `start − 10 ≤ t < end`, else null | new `skipSectionPresentingAt` | new `skipSectionPresentingAt` |
| Activation beat `SKIP_SEEK_PAST_SECONDS = 0.5` | hoisted to `skipSections.ts` as an export (value unchanged; `SkipChip.tsx` + `Player.tsx` import — surveyor Q1) | unchanged (`SkipSections.kt:94`) |
| Landing guard: window 2 s, one-shot, user-seek-cancelled, armed with the whole range (answers only while `start ≤ t < end`), target `end + 0.5` | refs inside `Player.tsx` | pure `SkipLandingGuard` (in `SkipSections.kt`, `arm(start, end)`) + wiring in `PlayerOrchestration.kt` |

The chips mirror too: `SkipChip.tsx` ↔ the `SkipChip` composable — hold fully visible the whole in-range stay, exit fade on range exit (~300 ms web, 300–500 ms TV), exiting chip inert. The players mirror the activation law: `handleSkip` ↔ the OK in-range branch — seek to `end + 0.5`, credits activation still the watched-states completion edge (web only; rides activation, not display). The `inRange` routing input is TV-only (the web chip is a pointer/hover target, not a key-routing consumer).

## Decisions

- **Sibling windowed lookup, not widening `skipSectionAt`.** `skipSectionAt`'s start-inclusive/end-exclusive predicate is the containment law the activation target relies on (the seek to `end + 0.5` must leave the range closed — pinned on both clients). `skipSectionPresentingAt` adds the widened head for display-and-activate without touching it. Alternative rejected: widening in place would silently change the containment law everywhere, including the pins that prove the skip target never lands back in.
- **One lookup drives chip AND OK branch on TV.** `PlayerScreen.kt:118`'s `activeSkip` switches to `skipSectionPresentingAt`; the chip render (:212) and the OK in-range branch (:130) both read it. The chip's presence and OK's skip law cannot disagree — a visible chip that OK doesn't actuate is exactly the defect class this change removes. Web: the chip's internal lookup switches the same way, so pre-roll activation seeks to the range's real `end + 0.5` automatically.
- **`routePlayerKey` gains `inRange: Boolean = false`** (defaulted, after `controlsShown`) — every existing call site and pin stays valid; the new pins pass it explicitly. `inRange` → `TogglePlay`, whose overlay branch already resolves to the skip when `activeSkip != null`. `inRange` is exactly `activeSkip != null`, so the routed action and the branch agree. Alternative rejected: routing OK straight to a new `Skip` action — duplicates the branch's law in two places.
- **The landing guard is a pure state machine, wired per client.** Android: `SkipLandingGuard` lives in `SkipSections.kt` (existing module — no new module), clock injected, JVM-pinnable: `arm(start, end)` (the whole range — containment needs both bounds; a landing below the start must not re-seek), cancel on any other seek, `readout(position)` answers the re-seek target once, then disarms — and only while `start ≤ position < end` inside the window; window `2_000 ms`. Web: the same law as refs inside `Player.tsx` — `handleSkip` arms and marks its own `seeking` event (so the activation doesn't self-cancel), any other `seeking` cancels, the next `timeupdate` inside the armed range within the window re-seeks once; the guard's containment check consumes `skipSectionAt` (the kept containment law — task 1.4) rather than inlined bounds, re-seeking only when the re-derived range matches the armed range, so web-side `skipSectionAt` keeps its live production consumer; the guard consumes the beat from the shared lib home (Q1's hoist). The TV guard holds the armed range inline by waiver — `skipSectionAt` carries no TV production caller (gate-stop round 1 ruling, recorded in integration.md §5). The mechanism cannot be shared (DOM events vs ExoPlayer readouts); the law is what mirrors.
- **Guard placement on TV: the orchestration.** All user seeks funnel through `PlayerOrchestration.seekBy`/`seekTo` (:213/:218) — the single cancellation point. The screen's OK branch calls a skip-activation entry on the orchestration (seek + arm atomically); every other seek entry cancels; a readout collector checks the guard inside the window. The resume seek (:488) happens before any chip can exist — outside the guard's life.
- **Exit fade keyed per range, inert while leaving.** Web: a leaving state holds the last-active range, renders it at opacity 0 under a ~300 ms transition with `pointer-events-none` (a stale click would seek with a stale end), then unmounts; re-entry (same or adjacent range) clears it immediately so the next range's chip never waits behind a fade. TV: the chip is never focusable (OK is the activation), so the same shape is `AnimatedVisibility`/leaving-state keyed on the range — alpha holds 1 for the whole stay.
- **`SKIP_FADE_MS` retires on both clients.** The in-range hold constant has no remaining consumer after the persistence law; its death is a duty-pinned negative assertion on each side.

## Risks / Trade-offs

- [A wrong re-assert guard becomes a seek fight] → strictly one shot, 2 s window bounds all damage, any user seek cancels; the guard's pins cover loop-prevention and cancellation explicitly.
- [Adjacent ranges: exit fade delays the next chip] → leaving state keyed per range, cleared on re-entry; first-match-in-served-order over the windowed predicate keeps the overlapping-windows case (next range's pre-roll overlapping this range's tail) answering the range actually playing.
- [Pre-roll leaks a chip across an unrelated gap] → the window is per-range; a range starting < 10 s into the episode simply presents from t=0 (fine, standard).
- [Compose cannot run on JVM] → the chip composable's persistence law is pinned structurally (compile + the retired-constant negative assertion + the presenting-lookup positive), same honest split the parity change used for non-JVM Compose laws; the pure classifier/window/guard law carries the JVM pins.
- [Inert-while-leaving regresses into a dead-click window again] → the leaving render accepts no clicks and unmounts in ~300 ms; the web pins assert a click late in the range (still in-range) fires.

## Migration Plan

No data, wire, or server migration — pure client laws. Rollback is reverting the client commits. The embedded web bundle must be regenerated (`npm run build`) so the SPA laws ship in the dist; the TV app ships via the normal APK build at deploy (versionCode law: `make apk`). Deploy order is free: the SPA flip is self-consistent at any server build, and the TV laws land in the next APK.

## Open Questions

None — the six drafts resolved the design space, and the surveyor's five questions folded as pre-register amendments at GATE 1: Q1 the beat const hoisted to the shared lib home; Q2 the guard armed with the whole range; Q3 the projection pin's marker flip named in 2.1; Q4 the completedWrite seam rides 1.2's duty; Q5 the adjacency transition pin added to 1.2.
