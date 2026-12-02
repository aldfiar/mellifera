# Spec Delta

## MODIFIED Requirements

### Requirement: Global search endpoint

The API SHALL expose `GET /api/v1/search` (browse group, admin+client) with
optional `q`, `library`, and `limit` query params, returning grouped results
`{"series":[…], "items":[…]}` — each group bounded at 8 entries (server-ranked,
no pagination). An empty or absent `q` SHALL return 200 with both lists empty
(browsing is the facets' job). A query matching nothing SHALL return 200 with
empty lists, never an error. Search SHALL cover media libraries only — photo
libraries are excluded in v1. When `library` is present, results SHALL be
scoped to that library; when absent, all media libraries are searched.
Results SHALL be visibility-conjunct to the calling viewer — hits in
libraries outside the caller's visible set are never served, nor do they
leak existence through names or counts — and served names SHALL mute
through the caller's `ChainMutes` exactly as every other browse-group route
mutes. The restricted floor composes at serve: a non-admin caller's visible
set excludes restricted libraries, so hits living there are never served
nor leak through names or counts — and the RAM index itself stays shared
and full (its rebuild is System-scoped; the filtering lives at serve).

#### Scenario: Cyrillic query matches across case and ё/е

- **WHEN** a series composes the served name «Ария» and the operator queries
  "ариЯ" or "ария"
- **THEN** the series is returned in the `series` group, matched through the
  shared Unicode fold plus the bidirectional ё→е fold applied identically at
  index-write and query-time

#### Scenario: Alternate-name recall

- **WHEN** a ru-preference module composes «Ария» from the russian title while
  the romaji title "Aria" went unpicked by the walk
- **THEN** querying "aria" still finds the series through its indexed
  alternate names, ranked below any composed-name match

#### Scenario: Empty query is an empty success

- **WHEN** `GET /api/v1/search` is called with no `q` (or an empty one)
- **THEN** the response is 200 with `series: []` and `items: []`

#### Scenario: Scoped search

- **WHEN** `GET /api/v1/search?q=<q>&library=N` is called and the only name
  match lives in library M
- **THEN** the response carries no entries from library M, and the same query
  without `library=` returns it

#### Scenario: No match is not an error

- **WHEN** the query matches no composed or alternate name in scope
- **THEN** the response is 200 with both groups empty — no 404, no error body

#### Scenario: Hits in restricted libraries drop at serve

- **WHEN** a non-admin caller queries a name whose only match lives in a restricted library
- **THEN** the response carries no entry for it — identical to an invisible-library hit — while the admin token's same query returns it; the index behind the route stays shared and full
