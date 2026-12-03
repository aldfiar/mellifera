# Close-out — photos-folder-depth

**Closed:** 2026-12-02. GATE 1 approved with the extraction option (a); GATE 2 APPROVED round 1 (review.md in this folder); archive approved by the operator same day. Living spec updated: `web-ui` (1 requirement modified). Zero `Purpose: TBD` placeholders after archive. Satellite exit: local `merge-into` the parent branch (see Integration notes).

## Final receipt summary (per task)

| task | first green (wf-coder) | reviewer re-run |
|---|---|---|
| 1.1 photos folder lane @ depth 2 + FolderChipLane | rc 0 — Collection.test.tsx 67/67 (one journaled red mid-dev: test-hygiene defect in the new test itself, fixed at cause) | rc 0, 5.2s — 67/67; full-suite gate anchor **736/736** (733 baseline + 3 new); `tsc --noEmit` rc 0 |
| git-check (local variant) | rc 0, 35ms (feature commit, porcelain leg — satellite merges locally, no upstream leg) | — |

## What shipped

- `web/src/pages/collections/Collection.tsx`: module-local **FolderChipLane** (props folders/active/onPick; DOM byte-identical: role="group" aria-label, All chip, one FolderChip per served row with label+count, `"" → "Top level"`); MoviesBody consumes it behaviorally unchanged (64 wiring tests = the floor; the library-folder-depth P3 extraction seed **retires here**); PhotosBody mounts `useLibraryFolders(id, 2)` (subfolders-in-subfolders become chips; store shallow-file rule keeps loose files under their folder entry) and renders the lane in ALL FOUR body states — the unmounting early returns are deleted (the folderLane law). Pick semantics untouched: server-side `path_prefix`/`top_level` via usePagedItems, offset-0 restart, cache-key law intact. **Store and api untouched.**
- `web/src/pages/collections/Collection.test.tsx`: new photos folder-lane block — depth=2 fetch + verbatim chips with counts; deferred-resolution pick proving the row stays mounted mid-refetch (path_prefix → offset 0 → top_level → All reset); four-state persistence. Deliberately NO facet-composition scenario (photos mounts no facet lane).

## Follow-up seeds (from GATE 2)

- /audit-routed (pre-existing, untouched line): provenance id in `describe("Collection — movies folder lane (library-folder-depth 1.3)")` at Collection.test.tsx:425 — same class as the library-folder-depth P3; a provenance-id cleanup pass covers both.
- Nit: beforeEach AND afterEach both call vi.restoreAllMocks() — judgement call only.

## Integration notes

- Satellite `feature/dynamic-metadata-filters+photos-folder-depth` folded LOCALLY into `feature/dynamic-metadata-filters` via `wf worktree merge-into --apply` (no push). The parent branch is now the ONE pending-PR story (~25 commits ahead of main, carrying library-folder-depth + this change).
- Deliberate per tasks.md header: no dist regen in any duty — the parent-side integration merge-back regenerates dist + runs the full vitest floor (deploy builds from source).
- Satellite worktree + branch removal = human steps after the parent PR merges (same plan-text rule as the previous satellite).
