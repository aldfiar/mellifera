# Spec Delta

## MODIFIED Requirements

### Requirement: Library registration via the API

The API SHALL expose `POST /api/v1/libraries` (admin only) accepting
`{module_id, root_path, display_name, description?}` — `description` is an
optional human string defaulting to `""` — and returning the created library as
`{id, module_id, root_path, display_name, description, restricted}` with
`restricted` additive and always false at creation (the flag is set only
through PATCH). The library DTO
carried by every library-returning endpoint SHALL include `description` and
`restricted`. The shipped validation posture is unchanged: `module_id` must be a seeded module,
`root_path` must pass the library-root path guard, and the store SHALL persist
the description on the library row.

#### Scenario: Create with and without a description

- **WHEN** `POST /api/v1/libraries` is called with `description: "Seasonal shows"` and again without the field
- **THEN** both calls create the library and return the DTO with the description persisted — `"Seasonal shows"` in the first case, `""` in the second — and `restricted` false in both

<!-- wf:probe id=a412a2004b1f0741 -->
```bash
set -e
grep -q 'description' internal/api/handlers.go
go test ./internal/api -run TestLibraryCreateDescription
go test ./internal/store -run TestLibraryDescriptionRoundtrip
```
<!-- /wf:probe -->

#### Scenario: create-library-and-list-items
- **WHEN** an operator creates a library pointing at a directory of TV-named media files, triggers a scan, and lists the library's items
- **THEN** the item list contains every discovered file, each carrying its parsed identity and probe data in its document

<!-- wf:probe id=8e3b5af30e95a861 -->
```bash
set -e
go test -run TestIntegrationScanLibrary .
```
<!-- /wf:probe -->

### Requirement: Library update via the API

The API SHALL expose `PATCH /api/v1/libraries/{id}` (admin only) accepting
`{display_name?, description?, restricted?}`: present fields update the library row and the
response is 200 with the updated DTO — an absent `restricted` leaves the
stored value unchanged (optional-field COALESCE, idempotent); an absent/unknown id SHALL be 404
`not_found`; a body attempting to change `root_path` or `module_id` SHALL be
rejected with 400 `bad_request` (identity is `(library_id, relative_path)` —
moving a root re-identifies every item and is not an API operation); a non-
canonical body SHALL be 400. Handlers SHALL NOT retry or auto-correct.

#### Scenario: Rename and describe succeed

- **WHEN** `PATCH /api/v1/libraries/{id}` is called with `{display_name: "ongoing", description: "Seasonal shows still airing"}`
- **THEN** the response is 200 with the updated DTO and a following `GET /api/v1/libraries` reflects both fields

<!-- wf:probe id=7b5af9af35da650b -->
```bash
set -e
go test ./internal/api -run TestLibraryPatchUpdate
```
<!-- /wf:probe -->

#### Scenario: Immutable fields are rejected

- **WHEN** the PATCH body contains `root_path` (or `module_id`) different from the library's current value
- **THEN** the response is 400 `bad_request` with the canonical error body, the library row is unchanged, and an unknown id yields 404 `not_found`

<!-- wf:probe id=77928e420935e248 -->
```bash
set -e
go test ./internal/api -run TestLibraryPatchImmutable
```
<!-- /wf:probe -->

#### Scenario: The restricted flag toggles idempotently

- **WHEN** `PATCH /api/v1/libraries/{id}` sets `restricted: true`, then patches again without the field, then sets `restricted: false`
- **THEN** each response is 200 with the updated DTO, the value survives the absent-field patch unchanged, and the final read reports false — admin-only by the route group, and the visibility flip needs no restart

## ADDED Requirements

### Requirement: Restricted libraries are unknown to non-admin callers

A library flagged `restricted` SHALL be invisible to every non-admin
principal — its listing entry, direct routes (`GET /libraries/{id}`,
`/summary`, `/folders`), items, and facets answer the same unknown family as
any library outside the caller's visible set (404 / omitted / 200-empty —
never 403, never a locked marker). The flag is media-type-blind (photo and
video libraries gate identically) and composes with every already
viewer-scoped read by construction — the caller's resolved visible set
excludes restricted libraries, so no endpoint adds its own visibility
check. Internal control-plane work is unaffected: scan, enrichment, and
watch-scan run at System scope and MUST keep processing restricted
libraries end-to-end (a restricted library enriches to ready while staying
invisible to every device and non-admin user).

#### Scenario: A restricted library vanishes for a user session

- **WHEN** a user session (even one whose groups grant the library) lists libraries and calls the restricted library's summary, folders, and item listing
- **THEN** the listing omits it, the direct answers are 404 `not_found` identical to an unknown id, and the item listing answers 200-empty — no 403, no count, no existence signal anywhere

#### Scenario: A restricted library still enriches while invisible

- **WHEN** a restricted library is scanned and enriched while a device token watches the served surfaces
- **THEN** the library's items reach enrichment-ready server-side and every device-facing surface keeps showing nothing — internal processing and user-facing visibility are independent scopes
