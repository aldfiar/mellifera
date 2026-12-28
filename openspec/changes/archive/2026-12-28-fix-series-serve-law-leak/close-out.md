# Close-out — fix-series-serve-law-leak (2026-12-28)

Archived as `2026-12-28-fix-series-serve-law-leak`. GATE 1 approved (operator, bundle: Q1/Q3/Q4 fold, Q2 defer-record, Q5 spec-sentence, Q6/Q7 rewords); GATE 2 APPROVED (@wf-reviewer, `review.md` in this folder).

## Final receipt summary (all via `wf pipeline verify`, per-task green)

| Task | Duty | Final rc | Notes |
|---|---|---|---|
| 1.1 | joint itest TestSeriesServeLawJoint (4 legs, first RED-by-design) + serve law on listSeries/getSeries/searchSeriesRows/searchItemRows + pin family + facets_test rewrite | 0 | itest 10.4s + api pkg 8.5s; @qa real (tests/internal/itest/qa_series_serve_law_joint_test.go::TestSeriesServeLawJoint) |
| 1.2 | serial grid exclude=["status"] + FIRST mount-level pin + dist regen (index-Cpdw2GpV.js) + FacetChips comment cure (sanctioned micro-amendment) | 0 | vitest 70/70, tsc+vite clean, dist byte-match proven |
| 1.3 | enrich-preview + sweepFrontier skip "deleted"-literal rows + differential pins; GUARD held (store QuerySeries + sweep writer untouched) | 0 | cmd pkg 5.9s |
| 1.4 | scan.Result.Swept + put-only increments + watcher success-path INFO line; WARN law untouched; Swept off the wire | 0 | structural floor + gofmt (log emission, no behavior) |
| git-check | tree committed, branch pushed | 0 | HEAD 7b9862c, 20 files +1179/−40 |

Journal note: red receipts inside 1.1 (repro legs, by design + fix rounds), 1.2 (mock-seam fix rounds), 1.4 (gofmt alignment conflict) — all diagnosed at cause and superseded by fresh green receipts; the journal is honest.

## Surveyor frontier

7 questions (Q1–Q7) — all folded pre-register via planner amendments; confirmation sweep returned 1 residual (R1, defer-record TV sites), cured; frontier EMPTY. Q2 recorded as operator-accepted defer: TV app keeps rendering a status chip until the NEXT TV APK release (sites: BrowseScreen.kt:981 render filter + BrowseFlow.kt:478 pick build).

## Seed for later

- **F1 (pre-existing, not this change)**: internal/api art tests flake under machine churn (TempDir RemoveAll races art's background-acquire goroutines) — route to /audit or a fix satellite.
- **Q2 TV follow-up**: fold the TV-side status exclusion into the next TV APK build (android/ untouched here by design).
- Separate P1 from the diagnosis, still open: go-plugin stdout mux desync panic (app crashes ~every 2 weeks; Dec 13/25/27 UTC). P2: orch budget 60 GB below the 59.5 GiB pack working set (permanent eviction churn). P3s: adoption SQLITE_BUSY strands, enrich queue-full bursts.

## Deploy

Post-close: merge-back → PR → merge to main → tag v0.5.3 → deploy alatoic. Live-verification results live in the session memory (`series-serve-law-leak-investigation`), not here.
