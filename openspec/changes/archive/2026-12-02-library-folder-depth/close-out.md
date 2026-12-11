# Close-out — library-folder-depth

**Closed:** 2026-12-02. GATE 1 approved at propose (2026-12-01 register); GATE 2 APPROVED round 1 (review.md in this folder), archive approved by the operator same day. Living specs updated: `scan-library` (1 requirement modified), `web-ui` (1 requirement modified). Zero `Purpose: TBD` placeholders after archive.

## Final receipt summary (per task)

| task | first green (wf-coder, 1 Dec) | reviewer re-run (2 Dec) |
|---|---|---|
| 1.1 store depth param | rc 0, 362ms (cached) | rc 0 cached + `go test -count=1` ok 3.3s |
| 1.2 api `?depth=` passthrough | rc 0, 6.5s | rc 0 (covered by `-count=1`: ok 8.9s) |
| 1.3 SPA folder lane | rc 0, 3.5s — Collection.test.tsx 64/64 | rc 0, 64/64 |
| 1.4 closure | rc 0, 19.9s — go store+api ok, vitest 733/733 (54 files) | rc 0, 12.2s — same floor |
| git-check | rc 0, 77ms (commit 934087c, branch pushed) | — |

## What shipped

- `internal/store/libraries.go`: `LibraryFolders(ctx, id, depth int, v)` — depth-1 SQL byte-identical (`libraryFoldersSQL` const); depth N>1 recursive CTE (`libraryFoldersDepthSQL`); shallow-file rule (loose `vr/x.mp4`@d2 → `vr`, never per-file singletons); top-level files `""`; depth<1 → 1 in the store; deleted carve-out + viewer visibility unchanged.
- `internal/api/handlers.go`: `?depth=` parse law (absent→1, non-integer/negative→1, cap `foldersMaxDepth`=5); swag `@Param depth`; response shape/404 law/viewer scope untouched.
- `web`: `getLibraryFolders` optional depth; `useLibraryFolders` cache key `["library-folders", id, depth ?? 1]`; MoviesBody folder chip lane (All + FolderChip @ depth 2, server-side `path_prefix`/`top_level` via usePagedItems, offset-0 restart, conjunctive with facet chips on one request, renders in all four body states). PhotosBody/SerialsBody untouched.
- Tests: store table tests (byte-identical, depth-2, above-every-path, below-1), api subtests (default/junk/negative/cap/404), Collection wiring tests (depth=2 fetch, path_prefix+reset after paging to 50, facet-after-folder one-request composition, All reset). Suite: 733/733 vitest, store+api green.

## Session story

Proposed + registered 1 Dec (lite lane, strict register); apply ran clean overnight — all four build tasks green by 08:24 1 Dec; the agent stopped before the closure commit. Session resumed 2 Dec: `/proceed` found 4/5 green via receipts (tasks.md boxes unticked by design — state lives in receipts), GATE 2 reviewer re-ran everything and APPROVED round 1, operator approved archive, close executed same hour.

## Follow-up seeds (from GATE 2)

- P3: provenance ids in test labels (`internal/api/libraries_test.go:323` "(web-ui-phase-3 1.6)" on a touched comment; `Collection.test.tsx:272` "(library-folder-depth 1.3)" describe). Convention-tolerated; optional cleanup pass.
- P3: MoviesBody folder lane near-duplicates PhotosBody's lane JSX (~15 lines) — duplication contracted by this change's scope; seed `FolderChipLane` extraction refactor.
- Serials folder depth: out of scope here (non-goal); if wanted, it composes on the same store/api param — new change.

## Integration notes

- Branch `feature/dynamic-metadata-filters+library-folder-depth` (934087c) is STACKED on `feature/dynamic-metadata-filters` (a518741, itself ~20 commits ahead of main, PR pending). Merge the base PR first, then this one rebased/merged onto it. **No dist tracked in this worktree — the integration merge-back needs the usual dist regen + vitest run on the base side** (per the tasks' authored "no dist regen in any duty").
- Deploy rides the base branch's eventual deploy; no alatoic deploy was done for this change alone.
