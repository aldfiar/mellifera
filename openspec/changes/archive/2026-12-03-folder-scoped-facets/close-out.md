# Close-out — folder-scoped-facets

**Closed:** 2026-12-03. GATE 1 approved with the surveyor's Q1 adopted (item-grain joint fixture); applied as 4 tasks in one pass; GATE 2 APPROVED via the reviewer's pre-ruled comment-only condition (review.md in this folder); archive approved by the operator. Living specs updated: library-facets + web-ui (~2 requirements modified). Zero `Purpose: TBD` placeholders. Satellite exit: local `merge-into` the parent branch.

## Final receipt summary

| task | first green | reviewer re-run |
|---|---|---|
| 1.1 browse counting walk + CountFacets export | rc 0 (browse+cmd ok) | rc 0, 2.3s |
| 2.1 facets serve fork | rc 0, 2.8s (14/14 TestFacetsRoute subtests) | rc 0, 4.8s |
| 3.1 @qa chip↔grid joint (wf-qa) | rc 0, 2.0s (7 subtests) | rc 0, 1.2s |
| 4.1 SPA folder-scoped facets | rc 0, 94/94 | rc 0, 3.8s |
| git-check | rc 0, 34ms (0f75a6e-lineage feature commit) | — |

Anchors at the gate: `go test ./... -timeout 20m` exit 0 (29 packages, itest included); vitest **744/744**; tsc clean except ONE pre-existing vite.config.ts(38,3) error (disclosed not charged — reproduces at base).

## What shipped

- **The user's ask**: picking a folder chip now re-scopes the facet lane — chips + counts aggregate over that subfolder, All resets library-wide. Previously the chips stayed library-wide, so a pick could show counts that returned empty grids.
- Mechanism (grounded, not assumed): the browse RAM model keeps no paths, so folder scoping is serve-time — `browseWiring.FacetCounts` walks the facet-grain rows keeping `rel == prefix || HasPrefix(rel, prefix+"/")` (the == form is load-bearing: a series AT the prefix counts while its episodes fill the grid), resolves through the same pass-built resolver, tallies via `browse.CountFacets` (exported rename — one counting law, no third copy). `GET /libraries/{id}/facets` accepts the `/items` folder params VERBATIM (same parsePathFilter, same 400s); no-param serve byte-identical (golden-pinned + FolderFacets-never-wakes assertion); nil closure → canonical 503.
- SPA: `getLibraryFacets(id, folder?)` rides path_prefix/top_level only when set; `useLibraryFacets` keys `["facets", id]` when All (smart-omit — zero churn for existing consumers) / `["facets", id, folder]` otherwise; MoviesBody passes its folder state; serials (no folder lane) and photos (no facet lane) untouched.
- The Tier-1 joint makes the reported bug structurally impossible: on an item-grain fixture (surveyor Q1 adopted), EVERY served facet value sent back with its scope yields a grid of EXACTLY the chip's count; zero-omission proven both ways; the == form proven on serial grain.

## Gate ledger

Round 1 (only round needed): 8 comment-law items — a nonexistent symbol name in two browse_wiring comments (Deps.FacetCounts → FolderFacets), design/surveyor/provenance ids on joint-test comments, a stray duplicated line (editing artifact), a leading change-name on a queries-test comment. All landed; re-runs green; the anchors transferred across the comment-only delta per the reviewer's pre-ruled condition.

## Follow-up seeds

- Freshness asymmetry (accepted): folder-scoped counts are request-time reads; library-wide counts ride the ≤60s reconcile aggregates — All-vs-folder counts can differ in freshness, never in law.
- Serial root-dir top_level edge (accepted, design D3): a serial library mixing loose root files AND root-level series directories counts the directory series under top_level while the top-level grid shows only loose files — revisit only with a real-library report.
- Serial-grain chip↔grid pairing stays API-law-only (unreachable from the SPA; /items discards the series id set) — a future serial folder lane inherits correct API behavior.
- Pre-existing: vite.config.ts(38,3) tsc error (reproduces at base; untouched here) + the tsc -b untracked byproducts (vite.config.js/.d.ts, tsbuildinfo ×2 — deleted before git-check; consider gitignoring).

## Integration notes

- Satellite `feature/dynamic-metadata-filters+folder-scoped-facets` folds LOCALLY into `feature/dynamic-metadata-filters` via merge-into --apply. The parent branch (0f75a6e + this) is the ONE pending-PR story.
- No dist regen in any duty (per tasks.md header) — the parent-side merge-back regenerates dist + runs the full vitest floor. **Also regenerates internal/web/api/openapi.{json,yaml}**: the facets @Param annotations (path_prefix/top_level) landed in source but the committed contract predates them (docs-pass finding) — `make web-build` at merge-back cures it.
- Satellite worktree + branch removal = human steps after the parent PR merges.
- NOT yet deployed — alatoic runs 0f75a6e (this change rides the next deploy).
