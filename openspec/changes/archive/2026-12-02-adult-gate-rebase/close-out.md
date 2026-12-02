# Close-out — adult-gate-rebase

**Closed:** 2026-12-02. Design re-converged same-day (.tmp/adult-gate-rebase-design.md, grilled HOLDS-WITH-CHANGES → R1–R5 folded) → GATE 1 approved with all 6 surveyor resolutions → applied in one session (13 authored tasks + 5.3 from the gate) → GATE 2 APPROVED after two fix rounds (review.md in this folder) → operator archive approval same hour. Living specs updated: 15 capabilities (+4 added requirements, ~23 modified). Zero `Purpose: TBD` placeholders. Satellite exit: local `merge-into` the parent branch.

## Final receipt summary

- Build tasks 1.1–5.2 (13): all green, first-pass except where noted; re-ran green by the reviewer (--by wf-reviewer) in both gate rounds.
- 5.1 @qa (wf-qa): the 968-line AC matrix variant — 46.6s then 48s then 44s green across its re-runs; 4 pre-verify iterations, all class-C wiring (zero impl bugs).
- 5.3 (gate round 1): three change-invalidated itest pins amended, green with -timeout 20m.
- git-check: rc 0 (feature commit, satellite --merge local).
- GATE 2 anchors: go `./... -timeout 20m` — all green except the FOUR proven pre-existing itest failures (TestIntegrationAsyncPipeline, TestQA_AsyncAcceptance, TestSourceGateJoint, TestSameCollectionTwoViewers — fail identically at base 37fae64; branch-owner follow-up, likely cured by main's later satellites e.g. a612d8-family fixes this base predates). Web: 738/738.

## What shipped (the gate itself)

- `libraries.restricted INTEGER NOT NULL DEFAULT 0`, dual-site (CREATE TABLE + ensureLibrariesRestricted ALTER).
- Floor at exactly TWO resolution sites: `AND l.restricted = 0` in identity ResolveViewer's libraries join (rides the orphan-tolerant NULL-skip law; mutes still merge) + set-valued `access.LegacyDevice(ids []int64)` fed by `identity.Service.ResolveDeviceViewer` (`SELECT id FROM libraries WHERE restricted = 0`). ZERO store-fragment changes; every gated read composes through the existing Viewer threading; ~48 `access.System()` internal callers untouched.
- Nil-Identity non-admin principals → zero Viewer (fail-closed); env-admin keeps Admin() in both modes.
- Relay (R2): non-Admin claim conjunct drops `library_id = 0` — search jobs (identify query text rides descriptor bytes) are Admin-scope-only; enrich jobs flow to devices via their set; empty set `1=0` fail-closed. Starvation truth recorded: never-claimed restricted jobs accumulate pending forever (pre-existing relay gap; counter/dedup seeded as a named follow-up, out of scope).
- visibility-explain (R4): grant walk runs on invisible-but-EXISTING libraries; `restricted_floor` marker; granted-but-restricted never answers the false empty-grant.
- PATCH `/libraries/{id}` `restricted *bool` (COALESCE, pointer-presence law) + SPA Restricted switch, hint states the law: "Invisible to non-admin viewers; grants do not lift this floor." (test-pinned).
- Black-box AC matrix (adult_gate_ac_matrix_test.go, 968 lines): 5 principal kinds × 4 libraries (incl. restricted PHOTO leg) over the REAL pairing flow; relay claim floor; zero-user legacy leg; slot-0 ledger rows; unbind transition. L6 matrix file touched ONLY at the R2-invalidated relay leg.

## Gate-round ledger (what the gate caught)

Round 1: 3 change-caused itest pin breaks (INV4 key set, two nil-Identity fixtures — R2/R3 laws invalidated pins no task owned → task 5.3), the switch-hint copy stating the opposite of the floor law, stale dist (4.3 ran before 4.2 vs the DAG — process defect cured; the reviewer's re-run reproduced the bundle byte-identically), comment-law id leaks, and the 10m-anchor infra finding (remedy: explicit -timeout 20m). Round 2: 15 residual id-label sites on introduced comment lines (cleared; anchor result transferred across the comment-only delta).

## Follow-up seeds

- Branch-owner: the 4 pre-existing itest failures + the proven flake inventory (enrich 2s-poll, api TempDir cleanup race in TestArtworkThumbFloor/TestHomeRoute).
- Relay follow-up: enqueue-side round counter/dedup for never-claimed jobs (recorded in the client-relayed-fetch delta).
- /audit: one provenance-id cleanup pass over the residual inventory (review.md §/audit-routed).
- itest infra: internal/itest needs -timeout ≥15m everywhere or a package split (680s vs 10m default).
- OQ residuals: pre-flip 4h media tokens (hard revoke = fresh MELLIFERA_MEDIA_SECRET), pre-learned art oids, global tag weights, device ledger slot-0 narrowing (accepted, spec-aligned).

## Integration notes

- Satellite `feature/dynamic-metadata-filters+adult-gate-rebase` folds LOCALLY into `feature/dynamic-metadata-filters` via merge-into --apply. The parent branch becomes the ONE pending-PR story carrying dynamic-metadata-filters + library-folder-depth + photos-folder-depth + this gate.
- Dist WAS regenerated in this satellite (4.3 + the 4.3 re-run carry the switch + copy) — but the parent-side merge-back still regenerates per convention (deploy builds from source; byte-match law holds via the deterministic build).
- No alatoic deploy for this change alone; **this change is operator-visible** (the Restricted switch) — deploy notes should mention it.
