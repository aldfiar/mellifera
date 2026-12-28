# Spec Delta

## MODIFIED Requirements

### Requirement: Series API surface

The API SHALL expose, in the browse role group (admin+client, read-only):
`GET /api/v1/series?library={id}` (integer `library` required — a missing or
non-integer value SHALL yield `400 bad_request`), `GET /api/v1/series/{id}`
(full serial-level document, opaque on the wire; an unknown id SHALL yield `404
not_found` with the canonical error body), and `GET /api/v1/series/{id}/episodes`
(the series' episode items, mirroring the item shape). Every series read SHALL
be viewer-scoped: a series inside a library outside the caller's visible set —
which includes every RESTRICTED library for non-admin callers (the floor
composes before these reads; no series-specific visibility check exists) —
and the episode listing of such a series SHALL yield the SAME `404
not_found` as an unknown id (hidden ≡ unknown, never 403, never an empty
marker); the library-scoped listing SHALL omit invisible libraries' series
entirely. A tombstoned series SHALL be absent from every surface that lists or
serves series: the default listing (the `status` query param is the row
lifecycle filter — empty, the default, serves ACTIVE rows only through a
caller-side drop after the read; a non-empty value is an exact-match
passthrough, so an explicit `?status=deleted` keeps working as the operator
audit lane), the series detail route (`404 not_found` with the same unknown-id
canonical body — a tombstoned row is indistinguishable from an unknown one),
the global search hit group (the row drops silently, never an existence
signal), the tombstoned series' own episode listing (`200` with an EMPTY list —
the episodes route's item join already excludes deleted items, the item serve
law's not-deleted join, so the endpoint serves the empty set rather than an
error), and the enrichment derivation (the enrich-preview accounting and the
frontier's serial set read live rows only — a dead series has nothing to
enrich and no episode facts to serve the frontier). The store's series read
keeps its ALL/exact-match semantics — the exclusion is caller-side, and the
scan sweep's own unfiltered series read stays untouched (the sweep is the
tombstone writer). Handlers SHALL be pure
delegation; the admin mutating group SHALL be unchanged; no write endpoint for
series or item documents SHALL be added by this change.

#### Scenario: Series endpoints sit in the browse group

- **WHEN** the route table is inspected and requests hit the series routes without a valid token
- **THEN** the three series routes are mounted in the browse role group and unauthenticated calls yield `401` with the canonical error body and no side effect

#### Scenario: Episodes listing and 404 edges

- **WHEN** a client lists the episodes of an existing series and then requests an unknown series id
- **THEN** the episodes endpoint returns the series' episode items in the item wire shape, and the unknown id yields `404 not_found`

#### Scenario: An invisible series is indistinguishable from an unknown one

- **WHEN** a scoped user requests a series from a library their groups do not carry — by id, its episode listing, and its library-scoped listing
- **THEN** the direct routes answer `404 not_found` with the canonical body and the listing omits the series — identical to the unknown-id answers, no existence signal

#### Scenario: A restricted library's series answer unknown

- **WHEN** a user session whose groups grant a now-restricted library requests one of its series by id, its episode listing, and the library-scoped series listing
- **THEN** both direct routes answer `404 not_found` and the listing omits the series — identical to the ungranted answers, the floor riding the same viewer scoping with no series-specific branch

#### Scenario: A tombstoned series is absent from the default listing

- **WHEN** a series' folder vanishes and a clean re-scan's post-drain sweep advances its row to `deleted`, and the client then lists the library's series
- **THEN** the default listing omits the tombstoned series while an explicit `?status=deleted` passthrough still serves it (the operator audit lane)

#### Scenario: A tombstoned series answers unknown by id and in search

- **WHEN** the client requests the tombstoned series by id and searches for its served display name
- **THEN** the detail route answers `404 not_found` with the canonical body and the search omits the series hit — identical to the unknown-id answers, no existence signal
