# Review — library-folder-depth

## GATE 2 — APPROVED (2026-12-02, round 1)

Reviewer: @wf-reviewer (fresh launch, openspec-loop in scope). Verdict: **APPROVED**, no fix list.

### Verify re-runs (reviewer's own shell, each landed its own receipt)

- 1.1 `go test ./internal/store` — rc 0 (cached; `-count=1` cross-check: ok 3.3s)
- 1.2 `go test ./internal/api -run TestLibraryFolders` — rc 0 (covered by the `-count=1` run: ok 8.9s)
- 1.3 vitest `Collection.test.tsx` — rc 0, 64/64
- 1.4 joint floor — rc 0, store+api ok, vitest 733/733 across 54 files

`wf pipeline status`: 4/5 green at gate time, all latest receipts cmd-match. Strict validate (pin 1.14.0): valid, zero ❌. `git-check` red at gate time by design (close-order first step).

### Spec axis — 4/4 PASS

- 1.1 PASS — depth-1 SQL literal diff-verified byte-identical (moved verbatim into the const); recursive-CTE depth walk re-derives the contracted semantics (shallow-file rule: `vr/x.mp4`@d2 → `vr`; top-level stays `""`; `MAX(k)` bare-column-with-max law stated in the comment); deleted carve-out + viewer visibility unchanged; depth<1 clamps in the store; call sites updated mechanically exactly as contracted; table tests cover byte-identical / depth-2 / above-every-path / below-1.
- 1.2 PASS — parse law one-for-one with the contract (absent→1; Atoi error or n<1→1; cap min(n,5)); swag `@Param depth` added; response shape, 404 law, viewer scope untouched; subtests match the contract including `depth=99` → depth-5 aggregate.
- 1.3 PASS — `?depth=` rides only when set; cache key `["library-folders", id, depth ?? 1]`; `useLibraryFolders(id, 2)` on MoviesBody; folder pick rides `usePagedItems`' server-side folder arg (`path_prefix` / `top_level`, never a post-filter); restart-proven (offset reset after paging to 50); conjunctive composition proven (`path_prefix=vr&genre=drama` on ONE request); folder lane renders in all four body states; PhotosBody/SerialsBody untouched.
- 1.4 PASS — no new code; joint floor green on the re-run.

Delta scenarios all evidenced; proposal non-goals respected (serials untouched, no curation, no docs refresh); BREAKING-none holds.

### Standards axis — clean

Parameterized SQL throughout; WHY-grade comments (not-a-400 rationale, bare-column-max law, cache-collision guard); handler ~26 lines (within budget); no stubs/dead code/unused imports; test additions are contract assertions.

### FLAGs (non-blocking, seeded as follow-ups per approval)

- P3 provenance ids in test labels: `internal/api/libraries_test.go:323` touched comment retains "(web-ui-phase-3 1.6)"; `Collection.test.tsx:272` describe reads "(library-folder-depth 1.3)". Repo convention tolerates provenance ids in test labels (merged siblings carry them) — optional cleanup at a later pass.
- P3 DRY seed: MoviesBody folder lane (Collection.tsx:1145-1164) near-duplicates PhotosBody's lane JSX (~15 lines). Duplication is contracted by this change's own scope ("PhotosBody untouched"); seed a follow-up extraction (`FolderChipLane`). Also note: the integration merge-back of this stacked branch needs the usual dist regen on the base side (no dist tracked in this worktree).

### Human approval

- Archive approved by the operator, 2026-12-02 (option: "Approve archive" — FLAGs seed as follow-ups, no fix-first cycle).
