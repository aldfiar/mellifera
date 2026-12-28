# Spec Delta

## MODIFIED Requirements

### Requirement: Facet filtering on collection listings

`GET /api/v1/series` and `GET /api/v1/items` SHALL accept the library's
declared facet params additively (browse group) — each param taking ONE value
(the chips' single-conjunct law), conjunct ACROSS params — that narrow the
listing to entities carrying the given facet values, resolved server-side
against the same facet corpus the aggregates count with an in-Go filter over
the library's rows, within the caller's visible libraries. A query param is a
facet param only when the library's module declares it or the implicit trio
supplies it; every other query param keeps its existing meaning and unknown
params stay ignored. Neither listing takes a facet-`status` param: the
`status` param name is pinned to the enrichment-lifecycle filter on BOTH
listings by the living specs (`/items` since its own serve law — plugin-pipeline
"Item status over the API"; async-enrichment's "new statuses SHALL list via the
unchanged `GET /api/v1/items?status=` passthrough"; `/series` by the
serial-library serve law's exact-match audit lane). The `status` facet key
keeps its canonical-param reservation and its aggregate counting — its chips
simply do not ride the listings' query params. Filter matching SHALL read the SAME block of the resolver
output the facet counting read for that key — string equality verbatim; a
multi-value key (a cast array, a genres array) matches when ANY member equals
the requested value. A module's `filter_fields` declaration SHALL be rejected
at decode when it names a param twice, names a param in the reserved set
(`status`, `library`, `sort`, `path`) — EXCEPT the canonical-param exemption:
a trio key carrying its CANONICAL param (`genres` MUST carry param `genre`,
`kind` param `kind`, `status` param `status` — the implicit wire names) SHALL
pass the reservation, while `library`, `sort`, and `path` stay unconditionally
reserved and any non-trio key claiming `status` or another reserved param
SHALL refuse; it SHALL also be rejected when it maps a trio key to a
non-canonical param, or names a key outside the facet-key vocabulary
(`genres`, `kind`, `status`, `cast`, `studio`, `aired_on`); the module keeps
its prior config on refusal. A declaration SHALL replace the implicit trio wholesale — a module
declaring any filter_fields serves only its declared keys. The params SHALL
compose with the existing `library`, path, and sort params. An unknown facet
value SHALL yield 200 with an empty list, never an error.

#### Scenario: Chips narrow the grid

- **WHEN** the operator activates the genre chip "Adventure" on a serial
  library grid
- **THEN** the listing returns only series carrying that genre value, and
  deactivating the chip restores the unfiltered served order

#### Scenario: The serial grid carries no facet-status chip

- **WHEN** a serial library's facet corpus counts the implicit trio's status facet and the client renders the serial grid's chip lane
- **THEN** no facet-status chip renders (the movies grid's exclusion law now on both grids) while the genre and kind chips do, and the facet's aggregate counts are unchanged

#### Scenario: Filters compose with existing params

- **WHEN** a listing request carries `genre=` together with the library scope
  and `sort=path`
- **THEN** the response is path-ordered and restricted to both the library and
  the genre value

#### Scenario: Unknown value is an empty success

- **WHEN** a filter names a value no entity carries
- **THEN** the response is 200 with an empty list — no error body

#### Scenario: A declared param narrows the listing

- **WHEN** the operator activates a cast chip "X" on a library whose module
  declares cast (param `cast`)
- **THEN** the listing returns only entities whose cast block carries a
  `name` member equal to X, and deactivating the chip restores the unfiltered
  served order

#### Scenario: A trio key carrying its canonical status param passes decode

- **WHEN** a module config PUT carries a filter_fields declaration with
  `{key: "status", param: "status"}` — the trio's canonical param, the
  implicit wire name
- **THEN** the declaration decodes and the module serves the status facet
  under its canonical param

#### Scenario: Reserved and duplicate params are refused at decode

- **WHEN** a module config PUT carries a filter_fields declaration naming
  param `status` on a NON-trio key (cast, studio, or any other), naming
  `library`, `sort`, or `path` on any key, or naming the same param on two
  keys
- **THEN** the config write is refused at decode, the module keeps its prior
  config, and no facet ever serves a reserved param

#### Scenario: The trio keeps its canonical params

- **WHEN** a module re-declares the trio in filter_fields mapping `genres` to
  a param other than `genre`
- **THEN** the declaration is refused at decode and the module keeps its
  prior config

#### Scenario: Declared params compose conjunctively

- **WHEN** a listing request carries cast=X and studio=Y together
- **THEN** the response is restricted to entities carrying BOTH values — one
  conjunct per param, AND across params
