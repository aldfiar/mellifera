# Spec Delta

## MODIFIED Requirements

### Requirement: Item media endpoint

The API SHALL expose `GET /api/v1/items/{id}/media` in the browse role group
(admin+client) behind the same bearer authentication middleware as every
`/api/v1` route; the endpoint SHALL NOT serve bytes without a resolved
principal. Without a `variant` parameter the endpoint SHALL serve the item's
original file bytes from the document's `parsed.absolute_path`; with
`?variant=thumb` it SHALL serve the frame-grabber JPEG at the document's
`sources["frame-grabber"].thumbnail_path` when the document carries one. The
response SHALL carry a Content-Type derived from the file extension and a
strong ETag; the cache policy SHALL be per-variant — the write-once `original`
and `sidecar` variants keep `Cache-Control: private, immutable`, while the
re-grabbable `thumb` variant SHALL carry `Cache-Control: private, no-cache`
(an `immutable` thumb would pin stale bytes in the browser cache forever after
a stop-frame re-grab) with its strong ETag still answering an unchanged
`If-None-Match` with 304; conditional requests
(`If-None-Match`) SHALL revalidate to 304, and `HEAD` SHALL be answered with
the same headers and no body. Non-image content SHALL carry
`Content-Disposition: attachment` — through this endpoint video files
download, they are not presented inline. The endpoint serves static bytes
only: no transcoding, no adaptive streaming on this surface — in-browser
video playback is served by the packaged-playback capability's token-gated
playback surface, not here. An item inside a restricted library SHALL answer
404 `not_found` to every non-admin caller — the floor rides the caller's
resolved viewer before any byte resolution, and the gate is media-type-blind
(photo and video identical).

#### Scenario: Media sits behind the bearer gate
- **WHEN** `/api/v1/items/{id}/media` is called with no credentials, and then with a valid bearer token
- **THEN** the unauthenticated call is rejected with 401 and the authenticated call is 200 — the endpoint never serves bytes without a resolved principal

<!-- wf:probe id=896f7266e42721c6 -->
```bash
set -e
go test ./internal/api -run TestItemMediaAuth
```
<!-- /wf:probe -->

#### Scenario: Original bytes served with caching headers
- **WHEN** an authorized caller requests `GET /api/v1/items/{id}/media` for an item whose document carries `parsed.absolute_path` pointing at an existing file, and then re-requests conditionally with the returned ETag in `If-None-Match`
- **THEN** the first response is 200 carrying the file's exact bytes, a Content-Type derived from the file extension, a strong ETag, and `Cache-Control: private, immutable`, and the conditional re-request answers 304

<!-- wf:probe id=0023777e45c1b1b9 -->
```bash
set -e
go test ./internal/api -run TestItemMediaOriginal
```
<!-- /wf:probe -->

#### Scenario: Thumb variant serves the frame-grabber grab
- **WHEN** an authorized caller requests `GET /api/v1/items/{id}/media?variant=thumb` for an item whose document carries `sources["frame-grabber"].thumbnail_path` pointing at an existing JPEG, and sends a `HEAD` request for the same URL
- **THEN** the GET answers 200 with that JPEG's exact bytes and the HEAD answers with the same headers and no body

<!-- wf:probe id=8fa5a1f368863c7f -->
```bash
set -e
go test ./internal/api -run TestItemMediaThumb
```
<!-- /wf:probe -->

#### Scenario: Thumb serves no-cache while original and sidecar stay immutable

- **WHEN** an authorized caller requests the `thumb`, `original` (no variant), and `sidecar` variants of an item whose document resolves all three
- **THEN** the thumb response carries `Cache-Control: private, no-cache` with a strong ETag that still answers an unchanged `If-None-Match` with 304, while the original and sidecar responses keep `Cache-Control: private, immutable`

<!-- wf:probe id=ae26726f293257a2 -->
```bash
set -e
go test ./internal/api -run 'TestItemMediaThumb|TestItemMediaOriginal|TestItemMediaSidecar'
```
<!-- /wf:probe -->

#### Scenario: A restricted item's media answers unknown

- **WHEN** a non-admin caller requests `GET /api/v1/items/{id}/media` (any variant) for an item inside a library that flips restricted
- **THEN** the answer is 404 `not_found` — identical to the unknown-item answer, no bytes and no variant resolved — while the admin token still serves the same URL

### Requirement: Playback visibility pre-check

The playback surfaces SHALL gate BEFORE minting: `POST /api/v1/items/{id}/play`
and `GET /api/v1/items/{id}/playback` SHALL resolve the named item through
the CALLER's Viewer (a viewer-scoped GetItem pre-check) before either the
media token mint or the playback descriptor closure runs. An item that is
unknown OR INVISIBLE to the caller SHALL answer 404 `not_found` with the
canonical error body — no media token is ever minted, no manifest is ever
composed, and the closure signatures are untouched (the pre-check rides the
handler). Existing responses for visible items SHALL be unchanged; the
restricted floor composes here by construction — a restricted library's item
is invisible to every non-admin caller, so no token is ever minted for it
(pre-flip residual: a token minted while the item was visible stays valid
until its TTL — the hard revoke is a restart with a fresh media secret).

#### Scenario: No token is minted for a hidden item

- **WHEN** a scoped user posts `/play` (or requests `/playback`) for an item inside a library their groups do not carry
- **THEN** the answer is 404 `not_found` — identical to the unknown-item answer, no media token exists for the item, and no playback closure ran

#### Scenario: Visible items keep today's flow

- **WHEN** a caller whose viewer carries the item's library posts `/play` and requests `/playback`
- **THEN** the responses are byte-identical to today's — the pre-check is invisible on the allowed path

#### Scenario: No token is minted for a restricted item

- **WHEN** a non-admin caller posts `/play` (or requests `/playback`) for an item inside a restricted library
- **THEN** the answer is 404 `not_found` — identical to the unknown-item answer, no media token exists, and no playback closure ran

## ADDED Requirements

### Requirement: Serving residuals under the restricted floor

Two serving-surface residuals are named and accepted: (1) a media token
minted BEFORE a library flips restricted SHALL stay valid until its
time-to-live — the pre-mint gate cannot retro-revoke, and the hard revoke is
an operator restart with a fresh media secret; (2) an art object oid learned
before the flip SHALL keep serving — art URLs are capability URLs resolved by pure
path lookup with zero store reads (the pinned serve law), cached private,
and garbage-collected by reference loss when composition stops referencing
them. Composition for non-admin callers SHALL NOT reference restricted
libraries' entities, so the oid residual is bounded by reference loss and
TTL — no serve-path store read SHALL be added to close either residual.

#### Scenario: Pre-flip media token stays valid to TTL

- **WHEN** a media token is minted for an item, the item's library then flips restricted, and the same token requests the playback surface until expiry
- **THEN** the token keeps working until its TTL elapses — the accepted residual; no serve-path visibility re-check exists

#### Scenario: Pre-learned art oid keeps serving until reference loss

- **WHEN** an art object oid was learned while a library was visible and the library then flips restricted
- **THEN** the oid keeps serving to whoever holds the URL (capability semantics, private cache) and drops out once composition no longer references it and GC sweeps — the serve path stays zero-read
