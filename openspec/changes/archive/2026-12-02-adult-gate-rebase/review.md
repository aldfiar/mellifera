# Review — adult-gate-rebase

## GATE 2 — APPROVED (2026-12-02, after two fix rounds)

Reviewer: @wf-reviewer (fresh launches, openspec-loop in scope). Round 1: CHANGES-REQUIRED with a concrete fix list; round 2 re-verdict: one comment-only batch remained, with the explicit ruling that landing it + green 3.3/5.1 receipts satisfies the gate WITHOUT a third round. The batch landed exactly as specified; both receipts green → **gate satisfied**.

### Round 1 — all 13 duties re-ran green; the gate's re-run law caught:

1. **Three change-caused itest breaks** (the change's own R2/R3 laws invalidated legacy harness pins no task owned): TestQA_LibraryWireKeySet_INV4 (INV4 wire pin rejected the additive `restricted` key), TestPairingJointFlow + TestPlaybackUnblockJoint (nil-Identity fixtures → device playback 404 under the fail-closed law). → NEW task 5.3 authored + applied: INV4 key set gains `restricted`; both fixtures gain the real `identity.NewService` so the 200s stand via the resolved non-restricted set; a new restricted-flagged 404 probe pins fail-closed at the seam (canonical `not_found`).
2. **User-facing copy defect** (4.2): the switch hint said "group grants restore access" — the OPPOSITE of the floor law → reworded to "Invisible to non-admin viewers; grants do not lift this floor.", now test-pinned; 4.3 re-ran the dist build AFTER the web sources (the round also caught the stale-dist process defect: 4.3 had run before 4.2 against the DAG — cured, and the reviewer reproduced the bundle byte-identically).
3. **Comment-law id leaks** on introduced lines → reworded across 3.1/3.2/3.3/5.1 files (round 2 cleared the final 15 sites: relayjobs.go, api/relay_test.go ×5, enrich/relay_test.go ×2, relayjobs_test.go ×6, accounts_ac_matrix_test.go ×1).
4. **Infra finding**: the bare `go test ./...` anchor structurally cannot complete internal/itest (680s package vs 10m default) — remedy applied: explicit `-timeout 20m` on the anchor.

### Round 2 — re-anchors held

- Touched-duty re-runs all green (3.1 2.5s, 3.2 1.1s, 3.3 1.4s, 4.2 12/12 vitest, 4.3 web-build, 5.1 45.3s, 5.3 2.3s).
- Go anchor `go test ./... -timeout 20m`: everything ok EXCEPT exactly the four proven pre-existing itest failures (TestIntegrationAsyncPipeline, TestQA_AsyncAcceptance, TestSourceGateJoint, TestSameCollectionTwoViewers — base-probe evidence at 37fae64, branch-owner follow-up, NOT charged to this change). Zero unexpected reds; the enrich 2s-poll flake and the TempDir api flakes did not fire.
- Web anchor: 738/738 (54 files).
- `wf pipeline status`: 15 tasks, all authored tasks green, receipts cmd-match; git-check red pre-close by design.

### Spec axis — PASS everywhere

Floor-in-JOIN (mutes still merge), RestrictedFloor explain contract, nil-Identity fail-closed, set-valued LegacyDevice, R2 claim law + failed-only give-up truth, media-type blindness via the photo leg, unknown-family progress + slot-0, PATCH-only SPA switch. All six surveyor resolutions verified landed (3.4 exists; 7 files named; photo leg + slot rows + TestPairingJointFlow named; variant helper with the L6 file touched only at the relay leg).

### /audit-routed (untouched lines, not charged)

Residual delivery-id sightings (relayjobs :59/:123/:178/:214, enrich/relay :158/:226/:236, viewer.go :22/:31, handlers D-refs, admin_scoping/libraries D-refs, scan/adopt.go :29/:117, qa_endpoints provenance idiom) — one provenance-id cleanup pass covers them all.

### Human approval

- Archive approved by the operator, 2026-12-02 (option: "Approve archive" — with the local merge-into the parent branch).
