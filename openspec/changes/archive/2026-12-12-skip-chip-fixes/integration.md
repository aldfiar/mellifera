# Integration audit — skip-chip-fixes

Surveyor audit of the PLANNED integration graph. Grounding: live map at worktree HEAD f571462 (`wf index query status` → CURRENT), backend python-graph — TS/Kotlin symbol claims G6-verified by live grep (`file:line` below), file existence G2-verified through `wf index query file`. Read-only audit; the human decides amend or waive on every question.

## 1. Nodes (planned surface)

### Web (group 1 + 3.1)

| # | Node | Status | Grounding |
|---|---|---|---|
| W1 | `web/src/lib/skipSections.ts` (module) | touched (1.1) | map FILE, 79 lines; `classifySkipSection` :38 (chapter\|\|marker law already live), `skipSections` :58 (served-order projector), `skipSectionAt` :72 (containment, start-incl/end-excl) |
| W2 | `skipSectionPresentingAt` (new fn) | new (1.1) | absent today — `grep skipSectionPresentingAt web/src` → 0 hits |
| W3 | `PRE_ROLL_SECONDS = 10` (new const) | new (1.1) | absent today |
| W4 | `skipSectionAt` (kept) | kept (1.1 pins unchanged) | web/src/lib/skipSections.ts:72; production caller SkipChip.tsx:47 (flips, E3); guard containment consumer arrives with 1.3 (E7) |
| W5 | `web/src/components/playback/SkipChip.tsx` (module) | touched (1.2) | map FILE, 78 lines; lookup :47, `faded` :48, timer :53-60, activation :70 |
| W6 | `SKIP_FADE_MS` (web) | retired (1.2) | SkipChip.tsx:16-18, :58 — sole consumer is the module's own timer |
| W7 | `SKIP_SEEK_PAST_SECONDS` (web) | consumed by 1.2 + 1.3 (home: Q1) | SkipChip.tsx:20-23 — **file-private**; Player.tsx has no copy |
| W8 | `handleSkip` + guard refs in `Player.tsx` | touched (1.3) | Player.tsx:409-414 (seekTo + credits report); `seeking` listener exists :386 (ended-edge onLive); timeupdate tracking :361-369; SkipChip mount :462 |
| W9 | `skipSections.test.ts` | touched (1.1 pins) | exists; containment pins :91-101 stay green per task |
| W10 | `SkipChip.test.tsx` | touched (1.2 flips) | exists; `fades after 4 s` :56; `chip_renders_only_inside_classified_range` :36 |
| W11 | `Player.test.tsx` | touched (1.3 new pins) | exists — **no chip/skip pins today** (grep: only unrelated codec language :541/:709); 1.3's pins are new authorship, not flips |
| W12 | `web/dist` (embedded bundle) | regenerated (3.1) | `internal/web/dist/index.html` exists |

### Android (group 2)

| # | Node | Status | Grounding |
|---|---|---|---|
| A1 | `SkipSections.kt` (module) | touched (2.1, 2.2) | map FILE, 149 lines; `SKIP_FADE_MS` :88-89, `SKIP_SEEK_PAST_SECONDS` :93-94, `skipSectionOf` :116, projector :141, `skipSectionAt` :148 |
| A2 | `skipSectionOf` kind law | flipped (2.1) | SkipSections.kt:116 (`kind != "chapter"` → null today); SPA parity law at skipSections.ts:39 |
| A3 | `skipSectionPresentingAt` (kt mirror) | new (2.1) | absent today |
| A4 | `PRE_ROLL_SECONDS` (kt mirror) | new (2.1) | absent today |
| A5 | `SkipLandingGuard` (pure, clock-injected) | new (2.1) — arity: Q2 | absent today |
| A6 | `SKIP_FADE_MS` (kt) | retired (2.2, duty-pinned greps) | SkipSections.kt:88-89; consumers PlayerScreen.kt:221,223,234,235 |
| A7 | `SkipSectionsTest.kt` | touched (2.1) | exists; `marker_kind_classifies_to_nothing` :44-49; containment :95-106 (references `SKIP_SEEK_PAST_SECONDS` :105); **projection pin :78-93 (Q3)** |
| A8 | `PlayerScreen.kt` — `activeSkip` :118, OK branch :125-136, `SkipChip` composable :230, routing call :178 | touched by THREE tasks (2.2, 2.3, 2.4) | map FILE, 509 lines |
| A9 | `KeyRouting.kt` — `routePlayerKey` + `inRange` | touched (2.3) | KeyRouting.kt:35-49 (OK law :42-43); param slot after `controlsShown` :38 |
| A10 | `KeyRoutingTest.kt` | touched (2.3 pins) | exists; named-arg call sites :35-93 — defaulted param keeps every pin valid |
| A11 | `PlayerOrchestration.kt` — skip-activation entry + guard wiring | touched (2.4) | map FILE, 555 lines; `seekBy` :213, `seekTo` :218-221 (`closeEndedEdge` + controller), readout ticker :88, `_skipRanges` :125/:134/:449, resume seek :488 (untouched) |

### Adjacent, observed, NO task touches (context, not scope)

- `completedWrite.test.tsx:132-163` — drives the chip through `renderPlayer` + clicks (Q4).
- `Player.tsx:501` — section-jump button calls the same `seekTo` helper (E5 family).
- `AutoNext.tsx` / `AutoNextCard` (PlayerScreen.kt:213) — shares the overlay shell.
- `onLive` seeking listener (Player.tsx:386) — ended-edge clear; coexists with the guard's own listener.

## 2. Edges (planned relations)

**Web:** E1 wire→classify (existing, untouched) · E2 presenting→projector order (1.1, first-match-in-served-order; served order = start order, skipSections.ts:57 + SkipSectionsTest.kt:78) · E3 SkipChip.tsx:47 → `skipSectionPresentingAt` (1.2 flip) · E4 chip onSkip → `handleSkip` (existing :462, preserved) · E5 `handleSkip` → `seekTo` → currentTime (:409-410) · E6 credits activation → completed write (:411-412; completion edge rides activation, not display) · E7 guard → `skipSectionAt` containment + `SKIP_SEEK_PAST_SECONDS` (1.3; Q1) · E8 guard → DOM `seeking` cancel (own seek marked; coexists with :386) · E9 guard → `timeupdate` check (:361-369 rider) · E10-E12 duty pins (1.1/1.2/1.3) · E13 dist ← npm build (3.1).

**Android:** E14 `skipSectionOf` → chapter||marker (2.1) · E15 projector → `skipSectionOf` (existing :141) · E16 presenting mirror (2.1) · E17 guard pure law arm/cancel/readout, window 2_000 ms (2.1; Q2) · E18 test pins incl. the projection flip (2.1; Q3) · E19 `activeSkip` :118 → presenting lookup (2.2) · E20 chip composable ← same `activeSkip` (:212; one source — presence and OK law cannot disagree) · E21 OK branch :130 reads the same value (existing) · E22 composable fade → alpha-hold + keyed exit ~300-500 ms (2.2) · E23 negative duty greps: no `SKIP_FADE_MS` in PlayerScreen.kt nor SkipSections.kt (2.2; current mentions :221,:223,:234,:235 / :88-89 all inside rewritten or retired regions — feasible) · E24 `routePlayerKey` + `inRange = false` after `controlsShown` (2.3; positional call :178 and named-arg pins stay source-compatible) · E25 screen passes `inRange = activeSkip != null` at :178 (2.3) · E26 routing pins (2.3) · E27 OK branch :132 → orchestration skip-activation entry, seek+arm atomic (2.4; replaces the only bare skip seekTo) · E28 `seekBy`/`seekTo` funnels → guard cancel (2.4; screen callers :122 seekBy, :132 activation — the funnel claim is grounded: no other production seek entries) · E29 readout ticker → guard check (2.4; rides the :88 sampler) · E30 resume seek :488 → untouched (direct `controller.seekTo`, bypasses the funnel, pre-chip — plan states this correctly) · E31 BackHandler :168 → Back routing (inRange default false; unaffected).

## 3. Check verdicts

### Wiring coverage — PASS

Every new node carries an implementing edge into the live system; no orphan module, no dead scope. `skipSectionAt` (W4/A-mirror) loses its chip-display caller (E3/E19) but keeps: (a) the guard's containment check as a production consumer (E7 web; the TV guard law mirrors it), (b) its containment pins proving the skip target leaves the range closed — design.md Decisions ¶1 ruling, deliberate. Group order as DAG verified: 1.1→1.2 (lookup before consumption), 2.1→{2.2,2.3,2.4} (pure laws before wiring), 3.1 after group 1 — no inversions.

### qa seam coverage — PASS with residuals

- **TV presence↔actuation** (the dispatch-critical joint): covered structurally — one `activeSkip` val feeds both the chip render (:212) and the OK branch (:130) after 2.2 (E19/E20/E21); 2.2's positive grep pins the presenting lookup in PlayerScreen.kt; 2.3's KeyRoutingTest pins OK+inRange→TogglePlay in both visibility states. Residual (accepted by design.md Risks ¶4, honest Compose split): the screen-side wiring (`inRange = activeSkip != null`, :178) is compile-only — re-check at GATE 2 full suite + on-device.
- **Web guard vs user seeks**: covered — 1.3's pins (user seek cancels; landing re-seeks exactly once; out-of-range landing inert).
- **Exit-fade stale click**: covered web-side — 1.2's pin (leaving chip inert, pointer-events-none). TV-side N/A: the composable takes no dpad focus; OK is the activation.
- **completedWrite seam** (chip credits activation → completed flag): exercised by completedWrite.test.tsx:132-163, named by NO task — receipted only at GATE 2 (Q4). Predicted green: both click positions (t=45 intro, t=4050 credits) are presenting+in-range under the new law; the guard's readouts land out-of-range (90.5→4050 is outside intro) and jsdom fires no events on currentTime assignment, so no re-seek or extra write can disturb the pin count.
- **Adjacency transition** (leaving cleared on re-entry): the lookup law is pinned in 1.1 (overlapping windows → first in served order); the chip-side transition has no pin (Q5).

### Complexity — PASS

No edge lands in a file outside the tasks' contracts. Blast radius: `PlayerScreen.kt` carries three tasks (2.2, 2.3, 2.4) — **dispatch group 2 strictly serial in tasks.md order**; concurrent same-file launches would race (the loop's "≤3 concurrent" applies across groups: 1.x ∥ 2.x is safe — disjoint file sets). Adjacent files: completedWrite.test.tsx (Q4), Player.tsx:501 section jump (guard-cancelling via DOM `seeking` — correct by law, no action), AutoNext card (unreachable: `activeSkip == null` at the ended edge, so the OK-routing change cannot touch it), post-skip OK still reveals controls via onPlayerInput (:150-152 — deltas promise only "no reveal step first"; no contradiction). `.tmp/.dep_surface.json` is the Pillow machine-dependency surface (`files: []`, scope=imported) — zero plan-relevant constraints; no task assumes a dependency it fails to list.

## 4. Numbered questions (recommended answers — the human decides)

**Q1 — Where does the web guard get `SKIP_SEEK_PAST_SECONDS`?**
Contradiction: task 1.3 re-seeks "to that range's end + SKIP_SEEK_PAST_SECONDS" from Player.tsx, but the constant is file-private in SkipChip.tsx:23 — Player.tsx cannot reference it without a new edge; the design Interfaces table calls the beat "unchanged" (true of value, not of home; the kt twin already lives in the shared module, SkipSections.kt:94).
*Recommended answer:* hoist `export const SKIP_SEEK_PAST_SECONDS = 0.5` into `web/src/lib/skipSections.ts` in task 1.1; SkipChip.tsx (1.2) and Player.tsx (1.3) import it. Mirrors the kt home, gives the JS pin a home in skipSections.test.ts, and keeps one value one law.

**Q2 — `SkipLandingGuard arm(endSeconds)` cannot satisfy its own pins.**
Contradiction: 2.1 arms the guard with the end only, but pins "out-of-range landing answers null" and the spec delta says "landing back INSIDE the same range" — containment needs `start` too (a landing below `start` must not re-seek).
*Recommended answer:* arm with the range (`arm(section: SkipSection)` or `arm(startSeconds, endSeconds)`); amend 2.1's prose. The web mirror law (1.3, "inside the same range") already implies both bounds.

**Q3 — 2.1's pin enumeration omits a test that MUST change.**
Contradiction: `projection_preserves_served_order_and_drops_unclassified` (SkipSectionsTest.kt:78-93) currently expects the marker fixture (:82) to be DROPPED; once the kind law flips it classifies as Intro(100,110) and the expected projection gains it. The 2.1 duty runs the whole class — red until updated — yet the prose names only `marker_kind_classifies_to_nothing`'s flip.
*Recommended answer:* amend 2.1's prose to name the projection pin's flip (marker now projects; order still served order). Inside the file contract, so no scope breach — this is a prose-completeness fix.

**Q4 — the completed-write seam is receipted only at GATE 2.**
Finding: completedWrite.test.tsx:132-163 is the only pin of the chip→handleSkip→completed-write joint and no task names it. Predicted green under all five law changes (analysis under qa seam coverage), so this is a receipt-coverage question, not a breakage prediction.
*Recommended answer:* name `src/components/playback/completedWrite.test.tsx` in 1.2's prose (six-slot contract records the joint) — or consciously record the seam as gate-only coverage here.

**Q5 — no adjacent-range transition pin in 1.2.**
Finding: the leaving-state-must-not-delay-the-next-chip law (design Risks ¶2, "cleared immediately on re-entry") has a lookup-side pin in 1.1 but no chip-side pin in 1.2 (e.g. playhead crosses r1.end into r2's pre-roll → r2's copy renders immediately, no fade wait).
*Recommended answer:* add the adjacency transition pin to 1.2's pin list.

## 5. Resolutions

GATE 1 approved the proposal with all five questions folded (planner applied the amendments); confirmation sweep re-verified the amended surface 2026-12-12. Frontier: **EMPTY** — no open questions, none waived.

| Q | Resolution | Sweep verdict |
|---|---|---|
| Q1 | AMENDED — beat hoisted to `web/src/lib/skipSections.ts` as an export (proposal.md Impact ¶1; design.md Interfaces row :22 + decision ¶:32; tasks.md 1.1 hoist + pin "the hoisted beat exports 0.5"; 1.2 and 1.3 name the import) | VERIFIED — hoist lands in 1.1 ahead of its consumers; consumer sweep: SkipChip.tsx (:23 def, :70 use) is the only non-test web consumer, so no existing consumer breaks; tests assert literals (`end + 0.5`, 90.5, 4100.5) — no import churn; no import cycle (skipSections.ts imports only the PlaybackSection type) |
| Q2 | AMENDED — guard arms with the whole range: design.md :23/:32 `arm(start, end)` with "only while `start ≤ t < end`"; tasks.md 1.3 ("the guard holds the whole range, not the end alone" + before-the-start pin) and 2.1 (`arm(startSeconds, endSeconds)`, `startSeconds <= positionSeconds < endSeconds`, "past the end or below the start — answers null") | VERIFIED — web/kt signatures and predicate shapes agree; consistent with both spec deltas ("landing back inside the same range" — the below-start case merely answers null, no delta claim contradicted) |
| Q3 | AMENDED — tasks.md 2.1 names `projection_preserves_served_order_and_drops_unclassified` and its expected projection gaining the marker range | VERIFIED — "between the chapter intro and credits — served order kept" matches the test fixture's actual order (SkipSectionsTest.kt:81-83: chapter-intro 10-90, marker 100-110, credits 800-840) |
| Q4 | AMENDED (stronger form adopted) — tasks.md 1.2 names completedWrite.test.tsx:132-163 in prose ("its file rides this task's duty") AND the verify duty runs both files | VERIFIED — duty `vitest run src/components/playback/SkipChip.test.tsx src/components/playback/completedWrite.test.tsx` is bash-parse-clean and in-contract via the prose naming |
| Q5 | AMENDED — tasks.md 1.2 gains the adjacency transition pin (crossing r1's end into r2's pre-roll renders r2's copy immediately, leaving state cleared on re-entry) | VERIFIED — pin present; consistent with 1.1's overlapping-windows lookup pin and design.md Risks ¶2 |
| E7 TV-side waiver (gate-stop round 1, 2026-12-12) | AMENDED — TV `skipSectionAt` carries NO production caller by human ruling: `SkipLandingGuard` is the purpose-built pure law holding the armed range — its inline containment IS the law, JVM-pinned by SkipSectionsTest; `skipSectionAt` stays as the spec-delta-named containment law (kept + pinned per tasks 1.1/2.1, "untouched"); the WEB side keeps its live production consumer via task 1.4 (tasks.md 1.4: the web guard's containment check consumes `skipSectionAt(ranges, position)`, re-seeks only on a match with the armed range) + the cure task 2.5 (PlayerOrchestrationTest's projection pin flips to the marker-parity law) | Waiver recorded at GATE 2 by the human operator; reviewer honors it on re-ground |

Sweep scope: amended surface + new material only — the answered questions were not re-opened; no new contradictions found (specs deltas untouched at 82/137 lines; tasks.md 26 lines, group order still a valid DAG with the hoist in 1.1; no pipeline.yaml exists yet — pre-register amendment, drift gate N/A).
