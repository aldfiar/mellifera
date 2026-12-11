# Handoff: adult-gate-rebase → wf-reviewer

From: wf-surveyor (integration audit, 2026-12-02). Grounded live @ worktree `feature/dynamic-metadata-filters+adult-gate-rebase`, map CURRENT @ `37fae64` (Go nodes grounded by live grep — the map's backend is python-graph; every `file:line` below grepped in this tree). Full record: `openspec/changes/adult-gate-rebase/integration.md`.

## Graph (nodes=30, planned edges=24, +7 compile-forced test-file edges)

- **G1 Column** — `internal/store/open.go` (CREATE TABLE libraries :51-57, `ensureColumn` :462, precedent `ensureLibrariesStreamsEnabled` :529-531; planned `ensureLibrariesRestricted`) + `internal/store/libraries.go` (`Library.Restricted` field, ListLibraries/GetLibrary SELECT+scan) + api DTO echo (`internal/api/handlers.go`, GET arms).
- **G2 User floor** — `internal/identity/resolve.go:31` `ResolveViewer`; floor term into the libraries LEFT JOIN (:45, `AND l.restricted = 0`); orphan-tolerant law absorbs restricted grants (code-true, resolve.go body read).
- **G3 Device clause + relay** — `internal/access/viewer.go:73` `LegacyDevice()` → `LegacyDevice(ids []int64)` (planned-new `identity.ResolveDeviceViewer` — verified ABSENT today); two call arms `internal/api/viewer.go:89` (unbound) + :106 (legacyScope collapse — free function today, needs ctx+deps to resolve: splits from the nil-Identity arm :68-70 which stays inline admin/zero per R3); `internal/store/relayjobs.go:66` `relayClaimWhere` non-Admin branch drops the `library_id = 0` disjunct (R2; consumers :127 claim splice and :190 result re-check unchanged); ledger slot-0 alignment is INHERITED via `ledgerSlotWhere` (`internal/store/viewer.go:67`) — no store/viewer.go code change.
- **G4 Toggle + wire** — `UpdateLibrary` COALESCE (`internal/store/libraries.go:79`, exact sig verified), `updateLibraryRequest` :61 + `patchLibrary` :394 + swag :389, `web/src/lib/api.ts` `updateLibrary` :1287, `web/src/pages/admin/Collections.tsx` switch (+ `Collections.test.tsx` exists today), `make web-build` → `internal/web/api/openapi.{json,yaml}` + dist.
- **G5 Matrix + police** — planned-new `internal/itest/adult_gate_ac_matrix_test.go` (qa: TestAdultGateACMatrix, TestAdultGateLegacyModeLeg) extending the `acMatrix*` helper family (`accounts_ac_matrix_test.go:117-371`, entry `TestAccountsACMatrix` :439, relay legs + `acMatrixExpectSlots` machinery already present); 5.2 strict-validate police.
- **Untouched by law** — `access.System()` and all internal control-plane callers (scan/enrich/watch-scan/recs/art-settle: compiler-forced explicit construction, zero edits — the §4.6 claim verified by the anticipation grep: `restricted` appears today only in access/viewer.go + access/doc.go comments).

## Verdicts

- **Wiring coverage: 1 ORPHAN.** Every §4 mechanism traces to a task EXCEPT **R4 visibility-explain floor-reason**: design ruling 4 says it ships WITH this change, the accounts delta carries two scenarios for it (delta lines 130-143, incl. "A granted-but-restricted library reports the floor"), but `admin_scoping` / visibility-explain appears NOWHERE in tasks.md — the walk-skip lives at `internal/api/admin_scoping.go:302-308` and no task edits that file. All 12 tasks trace to deltas; all 15 deltas ↔ §8 table 1:1 (15 folders, skipped-list absent — verified).
- **qa seam coverage: MOSTLY COVERED, 3 THIN LEGS.** 5.1's matrix names AC-1..AC-7/AC-10/AC-13/AC-14 legs; unit tasks carry AC-8/9/12. Thin: AC-11 photo-library leg (acMatrix rides serial bins — no photo library anywhere in the plan), AC-5's ledger-slot-0 + admin-PUT-200 legs (unit-level 3.2 only; matrix prose doesn't name them despite `acMatrixExpectSlots` existing), AC-4's unbind transition leg (prose names bind but not unbind).
- **Complexity: 1 HIDDEN-SCOPE CLASS.** The `LegacyDevice` signature flip compile-breaks SEVEN test files no task names — access/viewer_test.go, api/viewer_test.go (:91-125 pins the OPPOSITE of R3), api/admin_scoping_test.go (:285-295 ×4, one test: TestAdminBindAdoptExplain), store/{ledger_reads,ledger_writes,viewer_reads,viewer_test}.go — at least three pin the OPPOSITE posture (Admin:true, see-all, all-slot ledger reads) and must FLIP assertions, not just calls. Duty `-run` patterns in 3.1/3.2 match NONE of the edited names (TestViewerConstructors, TestViewerForMapping, TestLedgerReadsViewerScoped, TestLibraryReadsViewerScoped, …) — the duty law ("pattern must match every test the task edits by name") goes red at gate. Same class, smaller: 5.1 "extends the helper family" = edits accounts_ac_matrix_test.go, whose TestAccountsACMatrix is outside 5.1's `TestAdultGate` pattern.

## Questions (6 — full text + recommended answers in integration.md)

1. **R4 orphan** (wiring, high) — add the visibility-explain floor-reason task (admin_scoping.go walk + restricted marker + test) or defer R4 by amending the accounts delta scenarios. Recommend: add the task — the delta scenario as written would be false at close.
2. **Compile-forced test blast radius** (complexity, high) — name the 7 test-file amendments in 3.1/3.2 contracts and widen their duty patterns to cover every edited test name.
3. **AC-11 photo leg** (qa, medium) — add a photo-library matrix leg or scope AC-11's black-box claim down to store-level proof, recorded in 5.1.
4. **AC-5 slot legs** (qa, low) — name slot-0 ledger + admin-PUT-200 assertions in 5.1's matrix rows (machinery exists) or accept unit-level coverage explicitly.
5. **AC-4 unbind leg** (qa, low) — add the unbind transition row to the matrix or rely on qa_pairing_joint and name it.
6. **acMatrix helper extension scope** (complexity, low) — either extend via a new-file variant helper (no edit to accounts_ac_matrix_test.go) or widen 5.1's pattern to include TestAccountsACMatrix.

## What the gate must re-check

- Q1's resolution lands as EITHER a new task editing `internal/api/admin_scoping.go` (then the accounts delta scenarios become true) OR amended delta text (then ruling 4 is reversed — needs the human's word, not a reviewer inference).
- Every edited legacy-posture test (Q2 list) carries a flipped assertion with a WHY-comment naming the surrender (device SQL byte-identity, slot-0 alignment, R3 zero-Viewer) — the flip is the change's deliberate core, so a green suite with UNFLIPPED legacy assertions would mean the floor silently didn't land at the device seam.
- The one-seam gate (4.4) re-run: `restricted` only in store+identity SQL as column + the two resolution-site terms; `principalFromContext` only in api/viewer.go + middleware.go.
- GATE 2 runs the FULL suite (`go test ./...`), not scoped duties — the compile-forced test amendments and the untouched viewer_reads/ledger tables are the reason.
