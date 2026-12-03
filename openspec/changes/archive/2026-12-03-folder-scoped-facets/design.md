# Design

## Context

The folder chip lane and the facet chip lane already compose CONJUNCTIVELY
on one `/items` request (`usePagedItems` folds `folder` + `facets` into the
same query; `listItems` composes `path_prefix`/`top_level` at the store and
intersects facet id sets in Go) — but the facet CHIPS' counts come from
`GET /libraries/{id}/facets`, which serves the browse index's per-library
aggregates: computed at rebuild time by the shared resolver over the
module's facet grain (series documents for serial modules, live item
documents otherwise), keyed by library id alone, carrying no path. The
browse RAM model keeps no paths at all (`Entry` is id/library/kind/name;
the facet docs are raw JSON), so no serve-side slice of the existing
aggregates can answer "counts under `vr/japan-style`".

The path lives on the STORE rows (`store.Series.RelativePath`,
`store.Item.RelativePath`); the store's item predicate is
`substr(relative_path, 1, len+1) = prefix + "/"` (under the folder, any
depth) and "no `/`" for top level. The request-time facet scan precedent
already exists: `browseComposer.facetIDs` re-reads the library's rows and
resolves them through the SAME pass-built resolver when — and only when —
a filter is actually requested.

## Goals / Non-Goals

Goals:

- Folder-scoped facet counts consistent with the folder-filtered grid,
  for both folder filters (`path_prefix`, `top_level`).
- Library-wide facets byte-identical to today when no folder rides.
- The facets request composes the folder EXACTLY like `/items` does —
  same params, same parse law, same 400 surfaces.
- Zero store-schema, endpoint-shape (`FacetsResponse`), or
  `FacetChips`-component change.

Non-Goals:

- No per-folder prebuilt aggregates (folder space is unbounded and
  request-time UI state; the reconcile model stays library-keyed).
- No change to the `/items` facet-filter composition or its laws (the
  conjunctive one-request law, the unknown-value 200-empty law).
- No serial or photos body changes (grounded: `SeriesGrid` mounts facets
  with no folder lane; `PhotosBody` mounts a folder lane with no facet
  lane).
- No SPA post-filtering or client-side counting — the counts stay
  server-truth.

## Decisions

- **D1 — Serve-time re-aggregation over the store rows (the `facetIDs`
  precedent), not RAM changes.** The folder-scoped counts are computed
  per request by a new composer walk: read the library's facet-grain
  rows (series rows for serial modules, paged item rows otherwise — the
  `facetDocs`/`facetIDs` grain law verbatim), keep the rows whose
  relative path is in the folder, resolve the survivors through the
  SAME pass-built resolver, and count with the SAME tallying law.
  Rejected alternatives: prebuilt per-(library, folder) aggregates
  (unbounded folder space, rebuild-cost multiplication, reconcile
  reshape); paths into the browse RAM model (`Deps.Corpus`/
  `FacetDocs`/`Service` contract ripples plus RAM growth, to save a
  store re-read the codebase already pays per filtered listing). The
  re-read is bounded by the `facetIDs` posture and paid only when a
  folder actually rides the facets request — the SPA fetches facets once
  per folder switch, at home-scale corpus sizes.
- **D2 — One counting law, exported once.** The tallying body
  (`countLibraryFacets`: declared keys, pinned-block reads, usable-value
  floors, count-desc/value-asc order) becomes the exported
  `browse.CountFacets`; the composer filters rows by path and hands the
  survivors' documents to it. No third copy of the block-reading law
  grows in cmd (the two existing copies — `countFacetKey` and the
  mirrored `facetCarries` — are the floor and the filter; this decision
  stops a third).
- **D3 — The folder predicate lifts to the facet grain with the
  `rel == prefix` form added.** On ITEMS the store law is strictly
  "under the folder" (`prefix + "/"` prefix match). The facet grain's
  unit is the folder-or-file, and the user's own scenario — a series
  folder AT the picked prefix (`vr/japan-style`) whose episodes sit
  directly inside — puts those episodes in the folder grid while the
  series row's path equals the prefix, so the grain law is
  `rel == prefix || strings.HasPrefix(rel, prefix + "/")`; `top_level`
  is the literal no-`/` test on both grains. Without the `==` form the
  most common serial-library folder pick would serve empty chips over a
  full grid — the exact disagreement this change removes. One accepted
  edge: a serial library mixing loose root files AND root-level series
  DIRECTORIES — the directory series' paths carry no `/`, so
  `top_level` counts them while the top-level grid shows only the loose
  files. Refining the grain law with the scanner's `parsed.backing` fact
  would couple the counting walk to a second namespace read against the
  one-resolver-output law; the edge needs a messy library (root dirs +
  root loose files) and degrades counts, never the grid. Accepted and
  documented here; the joint's strict chip↔grid proofs (task 3.1) run on
  an item-grain library ADDED to `newJointFixture` (root files plus one
  facet-bearing folder — the shape where the facets walk and the /items
  id sets resolve the same docs), never on serial grain (surveyor Q1,
  adopted 2026-12-02); the `==` form's series-at-prefix proof stays on
  the fixture's serial grain where it is live and sound.
- **D4 — Two serve closures, one projection.** `api.Deps.LibraryFacets`
  stays byte-identical (RAM serve, the no-folder path); the new
  `api.Deps.FolderFacets` (ctx + libraryID + folder filters → the same
  parallel slices) serves the scoped path, mirroring how `FacetIDs` was
  added beside `LibraryFacets`. The browse.Facet → parallel-slices
  projection extracts into one cmd helper both closures share. The
  handler forks on the parsed request: folder present → `FolderFacets`
  (nil closure → the canonical 503 `unavailable`, the chips-hide
  posture), absent → `LibraryFacets` (today verbatim). Walk failures
  floor log-and-skip to empty facets (the honesty-backstop posture —
  counts are browsing aids), never a 500.
- **D5 — The SPA folds the folder into the cache key with the
  smart-omit idiom.** `useLibraryFacets(libraryId, folder?)` keys
  `["facets", libraryId]` when folder is null — the plain two-element
  key, so every existing consumer (`SeriesGrid`, and `MoviesBody`'s own
  All state) stays on the same entry byte-for-byte (the `useSeries`
  empty-selection precedent) — and `["facets", libraryId, folder]`
  otherwise (the `useLibraryFolders` depth-fold precedent). One cache
  entry per folder; `staleTime: Infinity` stays (each folder's counts
  are the same session-scoped browsing aid the library-wide ones are).
  `getLibraryFacets` sends `path_prefix` only for a non-empty folder and
  `top_level=true` only for the `""` folder — the
  `getLibraryFolders`-depth ride-only-when-set idiom, `URLSearchParams`
  encoded like `listItems`.

## Interfaces

- **THE wire (the key interface decision): `GET
  /api/v1/libraries/{id}/facets` grows the two `/items` folder params,
  verbatim.** `path_prefix` (string) + `top_level` (`true` literal),
  parsed by the SAME `parsePathFilter` helper `/items` uses — trim,
  slash-only 400, `.`/`..`/empty-segment 400, mutual-exclusion 400 — so
  the SPA's folder state (`null | "" | path`, the `usePagedItems`
  mapping) maps onto BOTH endpoints through ONE shape and the server
  grows no second validation law. Rejected: one `folder` param with a
  sentinel — a new param vocabulary diverging from the `/items` params
  it must stay in lockstep with, plus a bespoke parse law. The response
  shape is unchanged (`FacetsResponse`); only the counts' scope moves.
- `browse.CountFacets(resolver func(libraryID string, raw json.RawMessage)
  map[string]any, keys []string, libraryID string, docs []json.RawMessage)
  []Facet` — the exported rename of `countLibraryFacets` (callers:
  `buildFacets`, `Service.Reconcile`; signature unchanged).
- `browseWiring.FacetCounts func(ctx context.Context, libraryID int64,
  pathPrefix string, topLevel bool) ([]browse.Facet, error)` — the
  composer walk; the composer floors its own walk failures
  (log-and-skip), so the error leg only carries whole-walk flooring (in
  practice always nil — kept for the `facetIDs` signature symmetry).
- `api.Deps.FolderFacets func(ctx context.Context, libraryID int64,
  pathPrefix string, topLevel bool) (keys, params []string, values
  [][]string, counts [][]int)` — the scoped serve closure, parallel
  slices in the `LibraryFacets` shape; nil-safe 503.
- `getLibraryFacets(id: number, folder?: string | null)` /
  `useLibraryFacets(libraryId: number, folder?: string | null)` — the
  optional trailing folder, `null`/`undefined` = library-wide.

## Risks / Trade-offs

- A folder-scoped facets request re-reads the library's rows from the
  store and re-resolves every survivor — the same per-request cost
  `facetIDs` already accepts, bounded by home-scale corpora and
  request-rarity (once per folder switch). If a deployment ever feels
  it, the walk is the natural seed for a cached per-folder aggregate —
  a follow-up, not a contract change.
- The serial+folder combination is defined at the API (series-grain
  narrowing) but unreachable from today's SPA (no serial folder lane);
  the series-at-prefix `==` form (D3) keeps that combination consistent
  should a future serial folder lane mount.
- The facets 503 family gains one member (`FolderFacets` unwired) —
  wiring always builds both closures, so the surface is test-only.

## Migration Plan

None needed: additive query params on an existing GET, additive Deps
closure, additive SPA argument; the no-folder paths are byte-identical.
No store migration, no config, no feature flag.

## Open Questions

None — the param shape, the grain law, and the SPA key shape were the
decision points; all three are pinned above (D3/D5, Interfaces).
