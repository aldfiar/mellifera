# Review — folder-scoped-facets

## GATE 2 — APPROVED (2026-12-02, one comment-only fix round, per the reviewer's pre-ruled condition)

Reviewer: @wf-reviewer (fresh launch, openspec-loop in scope). Round 1: CHANGES-REQUIRED with an explicitly comment-only fix list (8 items) and the ruling that landing them + green 1.1/3.1/4.1 re-runs satisfies the gate WITHOUT a second reviewer round. All 8 landed exactly as specified; re-runs green (1.1: browse+cmd ok; 3.1: 0.356s; 4.1: 94/94; full vitest anchor **744/744**) → **gate satisfied**.

### Anchors (reviewer's own shell)

- `go test ./... -timeout 20m`: exit 0 — 29 packages ok, zero FAIL (itest included).
- vitest: 54 files / 744 passed.
- `tsc -b`: ONE error in web/vite.config.ts(38,3) — **pre-existing, disclosed not charged** (file diff empty; identical error reproduces at the parent worktree base).
- Housekeeping recorded: `tsc -b` emits untracked byproducts (vite.config.js/.d.ts, tsbuildinfo ×2) at both worktrees — excluded from all commits, deleted before git-check.

### Spec axis — PASS end-to-end

- No-param serve byte-identical: full-body golden pin + FolderFacets never wakes (folderCalls == 0).
- The load-bearing `==` prefix form live in folderKeep, proven at both tiers (1.1's at-prefix series; 3.1's aria-1999 with yolka excluded, grid exactly ep1+ep2).
- top_level = no-"/" on both grains.
- parsePathFilter reuse verbatim (handlers.go diff EMPTY; three 400 messages byte-asserted incl. `//` and `..`).
- nil-FolderFacets → canonical 503 body asserted.
- SPA smart-omit keys + ride-only-when-set params; SeriesGrid byte-for-byte unchanged; MoviesBody folder pass-through; serials/photos untouched.
- 3.1's strict proofs stronger than the floor: grid count == chip count exactly (not just non-empty), non-vacuous omission witnesses, serial-grain exclusion with the mechanistic reason in-comment.

### Standards round-1 findings (all cleared)

1–3: browse_wiring.go named a nonexistent symbol (Deps.FacetCounts → FolderFacets) ×2 + a design-id in the wiring test. 4–6: provenance/role ids on joint-test comments. 7: a stray duplicated line (editing artifact). 8: a leading change-name in queries.test.tsx. Judgement-call left untouched: Collection.test.tsx:428 describe (matches sibling practice).

### Bookkeeping

Q1 resolution landed in full (item-grain libTV; strict proofs there; == form on serial grain; exclusion note). Rename blast radius exactly as claimed (2 callers + 2 walk arms; zero remnants). Checkboxes unticked by design.

### Human approval

- Archive approved by the operator, 2026-12-02 (option: "Approve archive" — with the local merge-into the parent branch).
