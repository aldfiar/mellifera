# Proposal

## Why

When the operator picks a folder chip on a movies collection, the facet
chips keep showing LIBRARY-wide counts: `GET /libraries/{id}/facets`
aggregates over the whole library, while the grid behind the pick is
already folder-scoped (`path_prefix` on `/items`). Picking a genre that
exists only outside the folder then yields an empty grid under a non-zero
chip — the counts and the grid disagree about the same request (user:
"if collection switched to some subfolder — filters should be updated for
this subfolder").

## What Changes

- `GET /api/v1/libraries/{id}/facets` accepts the folder filters
  `path_prefix` and `top_level` — the SAME two query params, parse law,
  and 400 surfaces `/items` already composes (`parsePathFilter`). With
  neither param the endpoint serves the prebuilt per-library aggregates
  byte-identical to today; with either param the counts are computed
  per-request over the SAME facet corpus the aggregates count, narrowed
  to the folder — the chips and the folder-filtered grid finally answer
  from the same slice.
- The SPA's facets query carries the active folder (the `usePagedItems`
  folder mapping verbatim: named folder → `path_prefix`, `""` →
  `top_level=true`, null → no param) and folds it into the cache key, so
  a folder pick re-fetches scoped chips and All restores the library-wide
  read; the folder+facet pick stays conjunctive on ONE `/items` request
  (existing law, unchanged).
- `SerialsBody`/`PhotosBody` are untouched: the serial grid mounts facets
  but no folder lane (its counts stay library-wide — still correct), and
  the photos body mounts no facet lane at all; the API law still defines
  serial+folder scoping (series-grain corpus narrowing) so a future
  serial folder lane inherits correct behavior by construction.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `library-facets` — the Library facets endpoint requirement gains the
  folder-scoped serving law: folder params ride the request, the scoped
  counts aggregate over the same corpus narrowed to the folder, count ≥ 1
  zero-omission holds per folder (a value absent in the folder is never
  served), and the folder parse inherits `/items`' 400 surfaces.
- `web-ui` — the Collection pages requirement's movies body: the facet
  lane re-scopes to the picked folder (the facets query carries the
  folder param and re-keys), with the counts-vs-grid consistency the
  folder lane already promises.

## Impact

- `internal/browse` — the per-library facet counting body becomes the
  exported `CountFacets` (a rename of the package-internal
  `countLibraryFacets`; no behavior change, callers updated).
- `cmd/mellifera` — the browse composer gains a request-time folder-scoped
  count walk (the `facetIDs` precedent: store re-read, resolver, grain
  law — series docs for serial modules, live item docs otherwise, path
  predicate on the corpus rows' own relative paths), wired as a new
  `api.Deps.FolderFacets` closure beside the untouched `LibraryFacets`.
- `internal/api` — the `libraryFacets` handler parses the folder filters
  and forks between the prebuilt and scoped serve paths.
- `web/src` — `getLibraryFacets`/`useLibraryFacets` gain the optional
  folder argument; `MoviesBody` passes it.
- No store schema change, no new endpoint, no new dependency, no
  migration; the `/items` conjunctive composition and its laws are
  untouched.
