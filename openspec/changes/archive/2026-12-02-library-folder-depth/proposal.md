# Proposal

## Why

The folders endpoint and the photos chip lane aggregate depth-1 relative-path
prefixes only, but the adult library's useful split lives at depth 2 — the
prod census (lib 6) reads `vr/japan` 231, `vr/stasyq` 170, `vr/massage` 71,
`vr/stripper` 54, `vr/solo` 15, plus ~10 loose `vr/*.mp4` files — so today the
library answers ONE useless `vr` chip, and the movies body has no folder lane
at all. The operator asked to split the grid on the subfolders; the chips must
mirror the disk.

## What Changes

- Store: `LibraryFolders` gains a depth parameter. Depth 1 keeps the existing
  SQL literal byte-identical (the photos behavior — no regression risk).
  Depth N groups items under the first N path segments; a file shallower than
  the requested depth groups under all its folder segments (loose `vr/*.mp4`
  land in the `vr` entry, never a singleton entry per file); top-level files
  report `""`; ordering, the deleted carve-out, and viewer visibility are
  unchanged.
- API: `GET /api/v1/libraries/{id}/folders` gains `?depth=` (integer, default
  1; non-integer or negative → 1; above-cap clamps to 5). The response shape,
  the 404 law (unknown ≡ invisible), and the viewer scope are unchanged.
- SPA: `MoviesBody` mounts the photos body's folder-chip lane at depth 2 —
  chips from the folders endpoint, a pick riding `path_prefix` on the paged
  listing SERVER-side (never a client-side post-filter) and composing
  CONJUNCTIVELY with the facet chips on one request. `PhotosBody` stays
  depth-1 byte-identical; `SerialsBody` is untouched (series-grain libraries
  have no folder law).
- **BREAKING**: none — the parameter is optional and defaults to today's
  depth-1 behavior.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `scan-library`: the Library folders endpoint requirement gains the depth
  law — the optional `depth` parameter, the depth-N aggregation and the
  shallow-file rule, and the out-of-band fallback (non-integer/negative → 1,
  over-cap clamp to 5).
- `web-ui`: the Collection pages requirement's `tv` body gains the folder
  chip lane — depth-2 chips above the grid, a server-side `path_prefix` pick
  that restarts pagination and composes conjunctively with facet chips.

## Impact

- `internal/store/libraries.go` — `LibraryFolders` depth parameter; its
  existing call sites in `internal/store/store_test.go` (chip-parity) and
  `internal/store/viewer_reads_test.go` pass the default mechanically; new
  depth tests.
- `internal/api/handlers.go` — the `libraryFolders` handler parses `?depth=`
  and passes it through; the swag `@Param` block gains depth; subtests in
  `internal/api/libraries_test.go`.
- `web/src/lib/api.ts` + `web/src/lib/queries.ts` — optional depth on
  `getLibraryFolders`/`useLibraryFolders`, folded into the cache key;
  `web/src/pages/collections/Collection.tsx` — the MoviesBody lane;
  `web/src/pages/collections/Collection.test.tsx` — wiring tests.
- Non-goals (from the design handoff): serial libraries, folder
  curation/renaming, navigation deeper than 2, and the `docs/api-reference`
  refresh (known docs debt — a separate docs pass).
