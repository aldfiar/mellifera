# Proposal — fix-series-serve-law-leak

## Why

`GET /api/v1/series` serves tombstoned series rows — the tombstone serve law shipped
for items (tombstone-lifecycle, PR #35) was never applied to the series list surface.
Verified live on prod (alatoic v0.5.2): `/api/v1/series?library=3` returned 27 rows
including 11 tombstoned series (oldest 9 Nov); the SPA serial grid (`useSeries`) and
the TV browse render ghost cards that no rescan can heal — tombstones are permanent
soft rows with no purge path (only library deletion removes rows). The series detail
route and global search leak the same rows, and the enrichment derivation still
dispatches tombstoned series.

## What Changes

- `internal/api/handlers.go` `listSeries` — the `/items` serve law mirrored onto
  `/series`: the `status` query param becomes the row lifecycle filter (empty = the
  default listing, a Go-side drop of `deleted` rows after the read — the
  `allFilteredItems` idiom; a non-empty value = exact-match passthrough, so
  `?status=deleted` keeps working as the operator audit lane); facet parsing drops
  the `status` param (the `listItems` `delete(facets, "status")` idiom). The store's
  `QuerySeries` keeps its ALL/exact-match semantics — the drop is caller-side Go
  filtering, never a store-level change.
- `internal/api/handlers.go` `getSeries` — a tombstoned series answers `404
  not_found` with the same unknown-id canonical body (hidden ≡ deleted, mirroring
  the item detail route's law).
- `internal/api/search.go` `searchSeriesRows` — a hit whose series row is
  tombstoned drops silently beside the `ErrNoRows` continue (nothing leaks, not
  even existence); its item twin `searchItemRows` gains the symmetric one-line
  drop — item search closes the identical stale-index hole.
- `cmd/mellifera/main.go` enrich-preview accounting + `cmd/mellifera/playback.go`
  sweepFrontier — the derivation paths skip tombstoned series (preview counts and
  the frontier's `Serial` set read live rows only); the scan sweep's own unfiltered
  read stays untouched (it is the tombstone writer).
- `internal/scan/run.go` + `cmd/mellifera/main.go` — `scan.Result` gains a `Swept`
  count (rows the post-drain sweeps advanced to `deleted`), and the watcher's
  `Scan` closure logs ONE INFO line per watcher-triggered scan (library, discovered,
  persisted, swept) — the watcher is mute on success today (warns-only).
- `web/src/pages/collections/Collection.tsx` — the serial grid's `FacetChips` gains
  `exclude={["status"]}` (the movies grid's shipped exclusion): with the `status`
  param name pinned to the row lifecycle filter on `/series`, a status facet chip
  would send dead facet-status queries and serve 200-empty grids; the status facet
  keeps its aggregate counting.
- Embedded web dist regenerated from the final SPA source.
- Out of scope (operator-approved 28 Dec): go-plugin stdout panic P1, orch budget
  P2, adoption SQLITE_BUSY + enrich queue P3s.
- Deferred (operator-accepted follow-up, 28 Dec GATE 1): the TV app keeps rendering
  the serial grid's status facet chip after the flip — a TV pick serves a 200-empty
  grid. Fix: filter `param == "status"` at BOTH TV sites — the render-side chip
  filter `val chipped = state.facets.filter { it.param.isNotEmpty() }` in
  `android/src/main/java/tv/mellifera/browse/BrowseScreen.kt:981` (governs whether
  a status chip RENDERS) and the facetSelection build at
  `android/src/main/java/tv/mellifera/browse/BrowseFlow.kt:478` (governs picks) —
  excluding only at :478 leaves a dead-rendering chip + a TV test pin; rides the
  NEXT TV APK release (the box is already behind on APK installs).

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `serial-library`: "Series API surface" gains the tombstone serve law — the
  default series listing drops tombstoned rows while the exact-match
  `?status=deleted` audit lane keeps working; the series detail route answers
  `404 not_found` for a tombstoned series; global search omits tombstoned series;
  the derivation paths read live series only.
- `library-facets`: "Facet filtering on collection listings" — the facet-`status`
  param surface retires from the SERIES listing (the `status` param name is pinned
  to the row lifecycle filter on `/items` AND `/series`); the status facet keeps
  its aggregate counting and its canonical-param reservation.

## Impact

- Code: `internal/api/handlers.go`, `internal/api/search.go`,
  `cmd/mellifera/main.go`, `cmd/mellifera/playback.go`, `internal/scan/run.go`,
  `web/src/pages/collections/Collection.tsx`, new `internal/itest` joint itest;
  embedded web dist regen.
- Behavior: ghost cards disappear from serial grids and TV browse; the operator
  audit lane (`?status=deleted`) serves tombstoned rows; the serial grid's status
  facet chip retires (facet-status values unreachable on listings — the movies
  grid's law since browse-scale).
- API: `GET /api/v1/series?status=X` semantics flip from facet-conjunct to
  row-lifecycle exact-match — wire-visible, covered by the `library-facets` delta.
