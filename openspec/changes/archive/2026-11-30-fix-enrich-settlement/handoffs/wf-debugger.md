# Diagnosis handoff — fix-enrich-settlement (wf-debugger, 2026-11-30)

Root cause (code fact, red repro proven): settle is gated behind `statusEnriched`
(queue.go:811–813) which requires `dr.begun && dr.succeeded > 0` (queue.go:767–768) — a
chain whose every source ends terminal-but-zero-success never reaches enriched, so
`allSourcesTerminal` (worker.go:413–427) is never consulted. Three red-proven shapes:
skip-only → frozen `pending` (no begun, no ledger — and re-dispatch churn every sweep);
no_data-only → status-lie `parsed` (evParsed legal, succeeded 0); exhausted-only →
frozen `pending`. `ready`'s B1 definition (state.go:18) ALREADY names this state
("all queueable sources terminal") — only reachability is broken.

FIX SHAPE (smallest; success-gated semantics untouched):
1. state.go transitions: +{pending, evSettled} → ready, +{parsed, evSettled} → ready
   (+ amend the table doc B1 block).
2. queue.go settle precondition: `status != statusEnriched` → the in-flight set
   {pending, parsed, enriched}. The `begun && succeeded > 0 → evEnriched` block stays
   byte-identical. settle re-fetches a fresh failure index — all-exhausted settles
   in the same pass.
3. TestNextState (enrich_test.go:284): +2 legal rows.
4. Repro suite: internal/enrich/settle_gate_parity_test.go — table-driven subtests
   (skip-only / no_data-only / exhausted-only, both queueable sources driven
   terminal-unsuccessful via retrySource knobs: applies=false / noData=true / failN=10
   Backoff=1ms), each asserting `statusReady` post-fix; all three RED-proven on the
   current law (pending/parsed/pending).

Blast radius: NO consumer must be shielded — listings default-drop only deleted; recs
status-blind; /home status-blind; enrich-admin pending-count reads the derivation not
the column; the SPA renders doc fields (slot-notes law); reengage/scan nextScanState
already forward-compatible with ready. Deferred pairs: identical to today's enriched
path. Excluded: statusNew (no prod shape — noted residual).

NON-GOALS: the skip-churn dispatch quiet-down (P3 follow-up — ~200 rows re-persist
every sweep); the parsed-with-ns scan-vs-queue write race (P3, suspected not
reproduced); tmdb dormancy (unverified, non-blocking).
Prod evidence: lib-6 stuck population 229→214 and draining (the operator sweep settles
rows whenever ONE real success lands — the existing law works then); the canonical
static freeze is LIBRARY 4: 6 parsed rows frozen since 2026-11-13, one with 863 stage
entries (hourly skips ×17 days). The fix converges both without operator action.
