# Handoff — wf-surveyor → wf-reviewer (skip-chip-fixes)

Integration audit of the PLANNED graph, grounded at worktree HEAD f571462 (map CURRENT, backend python-graph; TS/Kotlin symbols G2/G6-verified by live grep since the floor backend carries no defs). Full graph + questions: `openspec/changes/skip-chip-fixes/integration.md`. Belief for your re-check — evidence, not verdicts.

## Verdicts

- **Wiring coverage: PASS** — every new node carries an implementing edge into the live system; no orphan module. `skipSectionAt` survives with a deliberate production consumer (the landing guard's containment check, 1.3 web / 2.1+2.4 TV mirror) plus its containment pins — design.md ¶29 ruling, not dead scope.
- **qa seam coverage: PASS with residuals** — the three critical joints are pinned (TV presence↔actuation via single-source `activeSkip` + 2.2 structural greps + 2.3 KeyRoutingTest routing pins; web guard-vs-user-seek via 1.3's Player.test.tsx pins; exit-fade stale click via 1.2's inert-leaving pin). Residuals: Q4 (completedWrite seam gate-only), Q5 (web adjacency transition pin), TV screen wiring compile-only (design.md ¶4 honest split — accepted, re-check at GATE 2 + on-device).
- **Complexity: PASS** — no edge lands in a file no task touches. `PlayerScreen.kt` carries THREE tasks (2.2, 2.3, 2.4): dispatch group 2 strictly serial in tasks.md order or the same-file edits race.

## Open questions (recommended answers in integration.md — human decides)

1. Web `SKIP_SEEK_PAST_SECONDS` is file-private in SkipChip.tsx:23 but 1.3's Player.tsx guard needs it — hoist to `web/src/lib/skipSections.ts` (mirrors SkipSections.kt:94 home).
2. 2.1's `SkipLandingGuard arm(endSeconds)` cannot answer the pinned "out-of-range landing → null" law (needs `start` too; web law says "inside the same range") — arm with the range, amend prose.
3. 2.1's pin list omits `projection_preserves_served_order_and_drops_unclassified` (SkipSectionsTest.kt:78-93) — its expected projection MUST gain the marker range once the kind law flips; the whole-class duty goes red until updated. Name the flip in prose.
4. `completedWrite.test.tsx:132-163` drives the chip through Player (clicks t=45, t=4050 → completed-write seam) — no task names the file; predicted green under the new laws (both positions presenting+in-range; guard readout lands out-of-range) but receipted only at GATE 2. Recommend naming it in 1.2.
5. 1.2 has no adjacent-range transition pin (leaving cleared on re-entry, r1.end → r2 pre-roll) though 1.1 pins the lookup law — recommend adding the pin.

## Adjacent surfaces checked, no action

- `Player.tsx:501` section-jump seekTo — fires DOM `seeking` → cancels guard (correct by law).
- Resume seek `PlayerOrchestration.kt:488` — direct `controller.seekTo`, bypasses the seekBy/seekTo funnel; plan explicitly leaves it untouched (pre-chip).
- `AutoNextCard` (PlayerScreen.kt:213) shares the overlay — unreachable by the OK-routing change (`activeSkip == null` at the ended edge).
- Post-skip OK still reveals controls (PlayerScreen.kt:150-152 onPlayerInput) — deltas only promise "no reveal step first"; no contradiction.
- `.tmp/.dep_surface.json` is the Pillow machine surface — zero plan-relevant constraints.
