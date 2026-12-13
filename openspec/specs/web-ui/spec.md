# web-ui Specification

## Purpose

Mellifera's embedded UI capability: a single static Go binary serving a React SPA (built by Vite, embedded via `go:embed`), a code-generated OpenAPI contract (`/openapi.{yaml,json}`), Swagger UI (`/docs/`), and a role-gated `/api/v1/*` API — with a token-entry SPA shell and an admin panel for library management, scan triggering, and system status.

Seeded from `docs/web-ui` (Phase 1: Go UI foundation) + `docs/web-ui-phase-2` (Phase 2a: React SPA, on `feature/web-ui-phase-2`).

## Requirements

### Requirement: Role-gated API authentication

The API SHALL resolve a valid `MELLIFERA_ADMIN_TOKEN` bearer credential to
`Principal{Role: RoleAdmin}`; a missing or wrong token SHALL be rejected with
401 unauthorized. A bearer credential that misses the admin compare SHALL
additionally be resolved against the credentials store: a device-kind hit
SHALL mint `Principal{Role: RoleClient}` (device-pairing); a session-kind hit
SHALL mint the owning user's principal — role `admin` for an admin-role user,
`RoleClient` routing for a user-role principal — carrying the user's
resolved Viewer. Routes SHALL be gated by per-group role checks: browse
routes (`GET /libraries`, `GET /items`, `GET /items/{id}`, playback and
progress verbs) accept admin+client; admin routes (`POST /libraries`,
`POST /libraries/{id}/scan`, `GET /admin/status`, pairing/device and
accounts administration) accept admin only; the pairing endpoints
(`POST /pair`, `GET /pair/{id}/wait`) and `POST /auth/login` are the ONLY
unauthenticated API surface. Handlers SHALL NOT fork on role;
`RoleClient` is minted by device tokens minted through pairing, never by the
admin token.

#### Scenario: Admin token reaches both route groups
- **WHEN** the admin token calls a browse route and an admin-only route
- **THEN** every call succeeds

#### Scenario: Client role denied admin routes
- **WHEN** a client-role principal calls `GET /api/v1/admin/status` (or another admin-only route)
- **THEN** the request is rejected with 403

#### Scenario: Pairing endpoints are unauthenticated
- **WHEN** a device calls `POST /api/v1/pair` or `GET /api/v1/pair/{id}/wait` with no Authorization header
- **THEN** the calls reach their handlers (no 401), while every other API path without a valid token still 401s

#### Scenario: A session token authenticates as its user

- **WHEN** a minted session token calls a browse route and an admin-role user's session token calls an admin route
- **THEN** the user-role session reaches the browse handler and the admin-role session reaches the admin handler — the session kind rides the same route groups

#### Scenario: Login is the only new unauthenticated verb

- **WHEN** `POST /api/v1/auth/login` is called with no Authorization header and any other new API path is called unauthenticated
- **THEN** the login reaches its handler while the other path is rejected with 401

### Requirement: Single-binary embedded web surface

`internal/web.Handler` SHALL compose one top-level handler: `/api/*` to the API router, `/openapi.{yaml,json}` + `/docs/` to the embedded Swagger serving, and every other path to the SPA embedded via `//go:embed all:dist`. The binary SHALL serve all of this as a single static Go binary with no Node runtime at serve time.

#### Scenario: One binary serves API, contract, and UI
- **WHEN** the built binary (CGO disabled, no node/npm in the build path) serves requests to `/api/v1/*`, `/openapi.yaml`, `/docs/`, and `/`
- **THEN** each surface is served from the one binary; the SPA shell, `/openapi.*`, and `/docs/` are public (no auth); only `/api/v1/*` carries data behind role-gating

### Requirement: SPA static delivery and caching

The embedded SPA delivery SHALL serve hashed `/assets/*` with `Cache-Control: public, max-age=31536000, immutable`, serve `index.html` with `Cache-Control: no-cache`, and fall back to `index.html` (200) for any non-`/api`/`/openapi`/`/docs`/`/assets` path so client-side routes work. A request for a missing asset SHALL return 404. `MELLIFERA_WEB_DEV=true` SHALL disable the immutable cache headers (no-cache everywhere) for the Vite dev-proxy workflow.

#### Scenario: Client-side route fallback and cache headers
- **WHEN** a browser requests `/` (or a client route like `/admin`), a hashed `/assets/*` file, and an unknown asset path
- **THEN** `/` and the client route return index.html (200, `no-cache`), the hashed asset returns `immutable`, and the missing asset returns 404

### Requirement: Code-generated OpenAPI contract and Swagger UI

The OpenAPI spec SHALL be code-generated from handler annotations (swag) — never hand-written — embedded, and served at `/openapi.yaml` and `/openapi.json` listing every actual endpoint. Swagger UI SHALL be served at `/docs/` (bundled via `swaggo/http-swagger`), unauthenticated.

#### Scenario: Served spec matches the real routes
- **WHEN** `GET /openapi.yaml` and `GET /docs/` are requested with no auth
- **THEN** the spec returns listing `/libraries`, `/items`, `/items/{id}`, `/libraries/{id}/scan`, and `/admin/status`, and `/docs/` returns 200 HTML (Swagger UI loads)

### Requirement: Library list endpoint

The API SHALL expose `GET /api/v1/libraries` (admin+client) returning every
library VISIBLE TO THE CALLER via `store.ListLibraries` as
`{items:[{id, module_id, root_path, display_name, description, restricted}]}`
where `description` is the library's human description (empty string when
unset) and `restricted` is the additive adult-gate flag (false for every
library a non-admin caller can see — a restricted library never reaches
their listing at all). A user principal's listing SHALL contain exactly the
union of its groups'
member Collections — an invisible library is indistinguishable from a
nonexistent one; legacy principals and admin-role users keep the full
non-restricted listing.

#### Scenario: Listing created libraries

- **WHEN** libraries exist and `GET /api/v1/libraries` is called
- **THEN** the response is 200 with one entry per library, each carrying its `description` (empty string when never set)

<!-- wf:probe id=10a04e7e23934383 -->
```bash
set -e
grep -q 'description' internal/api/handlers.go
go test ./internal/api -run TestLibraryListDescription
```
<!-- /wf:probe -->

#### Scenario: A scoped user lists only granted libraries

- **WHEN** a user whose groups carry libraries 1 and 3 calls `GET /api/v1/libraries` on a four-library server
- **THEN** the response lists exactly libraries 1 and 3 — no 403, no empty-marker for the hidden pair

#### Scenario: The admin listing echoes the restricted flag

- **WHEN** an admin lists libraries after flagging one restricted
- **THEN** the flagged entry carries `restricted: true` and the others false — and no non-admin caller ever observes a `restricted: true` entry, because such libraries never reach their listing

### Requirement: Item detail endpoint

The API SHALL expose `GET /api/v1/items/{id}` (admin+client) returning the item's full document — `sources.<plugin>`, `_view`, `_provenance`, `_stages`, precision preserved — via `store.GetItem`.

#### Scenario: Full-document detail and not-found
- **WHEN** `GET /api/v1/items/{id}` is called for an existing item and for a non-existent id
- **THEN** the existing item returns 200 with the full document; the missing id returns the canonical 404 error body

### Requirement: Admin status endpoint via closure seam

The API SHALL expose `GET /api/v1/admin/status` (admin-only) returning plugin health and enrich-queue stats through a `Deps.Status` closure built in `cmd/mellifera` — `internal/api` SHALL NOT import `internal/plugin` or `internal/enrich`. A nil closure SHALL yield 503 `unavailable`; a closure error SHALL yield 500 `internal_error`.

#### Scenario: Status snapshot
- **WHEN** the admin token calls `GET /api/v1/admin/status` with the closure wired
- **THEN** the response is 200 with per-plugin health (state, restarts, checked_at) and enrich-queue stats (pending, in_flight, done, failed); with a nil closure it is 503

### Requirement: Node-free Go build gate

The Go build gate (`make build`/`check`/`lint`/`test`) SHALL stay green on a host without node by embedding committed artifacts only. `make web-build` (the swag + npm regen) SHALL be a dev-time target and SHALL NOT be a prerequisite of the gate. Changes SHALL be additive: no proto/sdk/scan/enrich contract changes.

#### Scenario: Gate green without node
- **WHEN** `make build && make check` runs on a node-less host
- **THEN** it exits 0 with no node/npm/swag invoked

<!-- wf:probe id=b0341cf7e1b1f06e -->
```bash
set -e
make build check
```
<!-- /wf:probe -->

#### Scenario: The change's full Go gate stays green

- **WHEN** the change's Go gate runs from the repo root — `make build check test lint`
- **THEN** it exits 0 node-free

<!-- wf:probe id=ebd254ceacffd32c -->
```bash
set -e
make build check test lint
```
<!-- /wf:probe -->

### Requirement: SPA token authentication

The SPA SHALL store the caller's credential — the admin token, a login
session token, or a device token — under `mellifera.token`; `<RequireAuth>`
SHALL guard protected routes by credential presence, redirecting to
`/login` when absent. Every `/api/v1/*` request SHALL carry
`Authorization: Bearer <token>` via the fetch wrapper. A 401 from any API
call SHALL clear the credential and redirect to `/login` — the existing
handle401 rotation stays the SOLE 401 authority; no feature code clears
credentials directly.

#### Scenario: Login flow and 401 rotation
- **WHEN** an operator without a token opens a protected route and submits the token on `/login`, and later an API call returns 401
- **THEN** the token is stored and the operator reaches the requested route; the 401 clears the token and redirects back to `/login`

#### Scenario: A session credential rides the same wrapper

- **WHEN** a user logs in with username and password and opens protected routes
- **THEN** the stored session token rides the same Authorization wrapper on every request, and a 401 (revoked session) clears it through the same rotation

### Requirement: Admin library management panel

The admin panel (`/admin`) SHALL be collections management: a collections table
rendering every library (name + description, pastel type badge, root folder in
monospace, item count and last-updated from
`GET /api/v1/libraries/{id}/summary`, per-row Scan and Edit actions, inline scan
results `{discovered, persisted, warnings?}`) whose header row stays sticky when
the table scrolls (the panel MUST stay correct at 20+ collections); an
add-collection form (type, name, description, root folder — network roots
documented as OS-mounted) POSTing `{module_id, root_path, display_name,
description}` to `POST /api/v1/libraries`; and an **edit overlay** per row —
opened by Edit, rendering Name (input), Type (read-only, fixed at creation),
Description (input), Root folder (read-only monospace with the identity warning
"moving the root re-identifies all items"), and a Restricted switch (the
adult-gate flag; on means only admin principals ever see the collection) —
submitting
`PATCH /api/v1/libraries/{id}` with `{display_name, description, restricted?}`. The overlay
SHALL surface canonical errors inline (400 for an immutable-field attempt, 404
unknown) without auto-retry. The panel SHALL NOT render a plugin/enrich status
section.

#### Scenario: Add a library
- **WHEN** the operator submits the add-collection form with a module type, a name, a description, and an absolute root path
- **THEN** the new collection appears in the table with its summary re-fetching; a 400/500 instead shows the canonical error inline

<!-- wf:probe id=43d0b2ce71a94805 -->
```bash
set -e
grep -q 'description' web/src/pages/admin/Collections.tsx
go test ./internal/api -run TestLibraryCreateDescription
```
<!-- /wf:probe -->

#### Scenario: Collections table with inline scan result

- **WHEN** the admin opens `/admin` with 20+ libraries and triggers Scan on one row
- **THEN** every library renders with its type badge, root folder, item count, and updated date, the table header stays visible while the rows scroll, and the scan result renders inline on the scanned row only

<!-- wf:probe id=107d8a9a99bec216 -->
```bash
set -e
grep -q 'sticky' web/src/pages/admin/Collections.tsx
grep -q 'Edit' web/src/pages/admin/Collections.tsx
go test ./internal/api -run TestScanInline
```
<!-- /wf:probe -->

#### Scenario: Edit overlay patches name and description

- **WHEN** the admin submits the edit overlay with a new name and description
- **THEN** the panel PATCHes `/api/v1/libraries/{id}` with `{display_name, description}`, re-fetches the table, and an immutable-field attempt surfaces the canonical 400 error inline

<!-- wf:probe id=fdc92080f01735e6 -->
```bash
set -e
grep -q 'PATCH' web/src/lib/api.ts
grep -q 'root_path' web/src/pages/admin/Collections.tsx
go test ./internal/api -run TestLibraryPatch
```
<!-- /wf:probe -->

#### Scenario: Status section is gone

- **WHEN** the admin panel source is inspected
- **THEN** no plugin-health or enrich-stats section renders anywhere in the SPA while `GET /api/v1/admin/status` remains available at the API layer

<!-- wf:probe id=bbfedb503f8ff6ff -->
```bash
set -e
test ! -e web/src/pages/admin/Status.tsx
! grep -rn "admin/status" web/src/pages/admin/
```
<!-- /wf:probe -->

#### Scenario: The edit overlay flips the restricted switch

- **WHEN** the admin opens a row's edit overlay, toggles Restricted on, and submits; then a device token lists libraries
- **THEN** the PATCH carried the restricted field, the row's stored flag reads true on the next admin fetch, and the collection vanishes from the device's listing on its very next request (no restart — viewers resolve per request)

### Requirement: Scan triggering from the admin panel

The admin panel SHALL offer a per-library scan trigger POSTing to `POST /api/v1/libraries/{id}/scan` and SHALL render the result `{library_id, discovered, persisted, warnings?}` inline, without auto-retry. The status view SHALL reflect the async enrich queue draining (pending → in_flight → done) as scanned items progress.

#### Scenario: Trigger a scan
- **WHEN** the operator clicks Scan on a library row
- **THEN** the scan response (discovered/persisted/warnings) is shown inline and the status page's enrich stats move toward `done`

### Requirement: SPA consumes only pre-existing endpoints

The SPA SHALL be a pure HTTP client over the versioned API — calling only
`GET /api/v1/libraries`, `POST /api/v1/libraries`, `PATCH
/api/v1/libraries/{id}`, `GET /api/v1/libraries/{id}/summary`,
`GET /api/v1/libraries/{id}/folders`, `POST /api/v1/libraries/{id}/scan`,
`POST /api/v1/libraries/{id}/refresh`, `GET
/api/v1/libraries/{id}/enrich/preview`, `GET /api/v1/items`, `GET
/api/v1/items/{id}`, `PUT /api/v1/items/{id}/parsers`, `DELETE
/api/v1/items/{id}/parsers`, `GET /api/v1/items/{id}/media`, `GET
/api/v1/series`, `GET /api/v1/series/{id}`, `GET /api/v1/series/{id}/episodes`,
`GET /api/v1/progress`, `PUT /api/v1/progress/{item_id}`, `GET
/api/v1/admin/status`, `GET /api/v1/items/{id}/playback`, `POST
/api/v1/items/{id}/play`, `PUT /api/v1/series/{id}/title`, `DELETE
/api/v1/series/{id}/title`, `PUT /api/v1/items/{id}/title`, `DELETE
/api/v1/items/{id}/title`, `GET /api/v1/admin/sources`, `PATCH
/api/v1/admin/sources/{plugin_id}`, `POST /api/v1/admin/sources/preview`, `PUT
/api/v1/libraries/{id}/sources/{plugin_id}`, `DELETE
/api/v1/libraries/{id}/sources/{plugin_id}`, `GET /api/v1/admin/plugins`,
`GET /api/v1/admin/plugins/{plugin_id}/logs`, `POST
/api/v1/playback-events`, `GET /api/v1/enrich/failures`, `POST
/api/v1/relay/claim`, and `POST /api/v1/relay/{id}/result` — with wire
shapes mirrored verbatim. Media loads (originals, thumbs, and
`?variant=sidecar` subtitle bytes) SHALL go through
the authenticated fetch wrapper into object URLs (an
`<img>`/`<track>` channel cannot carry the bearer header), keeping the media
endpoint's bearer gate intact. Every new SPA consumer SHALL keep the
byte-identical Go contract posture: no client-side shaping that the server
does not send.

#### Scenario: No off-contract calls

- **WHEN** the SPA's network calls are audited and the Go tree is built
- **THEN** every app call targets one of the allowlisted `/api/v1` routes and `go build ./...` succeeds

<!-- wf:probe id=6c03f9c2829e0509 -->
```bash
set -e
go build ./...
violations=$(grep -rnE "fetch\(|['\"]/api/" web/src --include="*.ts" --include="*.tsx" \
  | grep -v "\.test\." \
  | grep -vE "/(items|libraries|series|progress|relay|enrich|playback-events|admin/(status|sources|plugins))" \
  | grep -vE "fetch\(path") || true
test -z "$violations"
cd web && npx vitest run && npx tsc --noEmit
```
<!-- /wf:probe -->

#### Scenario: Items client mirrors the wire contract
- **WHEN** the SPA's API client is inspected for the items endpoints
- **THEN** listItems and getItem target the pre-existing `/api/v1/items` routes and the ItemDTO fields match the Go JSON tags verbatim

<!-- wf:probe id=b60a9bba64675000 -->
```bash
set -e
grep -q "listItems" web/src/lib/api.ts
grep -q "getItem" web/src/lib/api.ts
grep -q "schema_version" web/src/lib/api.ts
grep -q "relative_path" web/src/lib/api.ts
grep -q "media_type" web/src/lib/api.ts
```
<!-- /wf:probe -->

### Requirement: Item detail view

The SPA SHALL offer an `/items/:id` route (wrapped in `<RequireAuth>`) that
fetches the pre-existing `GET /api/v1/items/{id}` and renders the §3.1
document in two visual tiers. Which arrangement an item's page uses SHALL
follow the item's media type structurally — the image family
(`media_type === "image"`) versus the video family (every non-image item; the
registry media types production stores are `tv` and `serial`) — through one
shared predicate, never a `media_type` value no scanner writes. The
**Details** surface renders directly on the page and follows the media-first
ladder: the media stage is the dominant surface (for a video item the media
stage IS the player — a two-column arrangement with the player LEFT and the
identity column RIGHT, and no separate thumbnail or hero image rendered
beside or above the player; for image-typed items the photo IS the page,
full-width) with the identity block — element name, raw path, and the
module's mandatory identity badges per `identity_fields` — beside/below it,
and the parser-ordered metadata footer (`ParserFooter`, per the parser-display
capability) between the identity block and the Technical details disclosure —
together the always-visible reading view. The **Technical details** section —
the core-managed item fields (id, module_id, library_id, file_id,
relative_path, media_type, status, schema_version), Tier-1 `identifiers`,
`<ViewFields>` for `_view` entries (value + source + reason), one
`<SourceCard>` per `sources.<plugin>` namespace, a `<ProvenanceBadge>` per
`_provenance` entry, and `<StagesProgress>` for `_stages` entries (stage,
plugin_id, status, advanced_to, started_at, finished_at, error?) — SHALL be
collapsed (hidden) until the operator expands its disclosure, and SHALL
render those tiers exactly as delivered once expanded: verbatim values,
per-source namespaces never merged. An image-typed item's Details surface
SHALL lead with the item's own photo when the original is resolvable
(`parsed.absolute_path`) — fetched through the authenticated media channel at
content-column width, aspect preserved. A video item SHALL render no separate
media image: its frame-grabber thumb fact
(`sources["frame-grabber"].thumbnail_path`), when present, SHALL render as
the player's poster — the preview frame inside the video element until
playback starts — fetched through the same authenticated media channel, and a
video without the thumb fact SHALL play with no poster. An item whose media
cannot render as an image SHALL render no hero image and no broken-image
state. Episode thumbnails on surfaces outside the item page — episode mini
cards and collection tiles — are untouched. A missing item (404 not_found)
SHALL render a clear not-found state, not a crash.

#### Scenario: All document tiers render

- **WHEN** the operator opens `/items/:id` for an enriched item carrying core fields, identifiers, sources, _view, _provenance, and _stages and expands the Technical details disclosure
- **THEN** the always-visible surface renders the media-first ladder, the identity block, and the parser-ordered footer, and the expanded disclosure renders the core item fields, identifiers, view fields, one card per source namespace, one badge per provenance entry, and the stage progress including any per-stage error

<!-- wf:probe id=947598386519921e -->
```bash
set -e
test -f web/src/pages/browse/ItemDetail.tsx
for c in SourceCard ProvenanceBadge ViewFields StagesProgress; do
  grep -q "$c" web/src/pages/browse/ItemDetail.tsx
done
grep -q "identifiers" web/src/pages/browse/ItemDetail.tsx
grep -q "ParserFooter" web/src/pages/browse/ItemDetail.tsx
cd web && npx vitest run src/pages/browse/ItemDetail.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Technical details collapsed by default

- **WHEN** the operator opens `/items/:id` for an enriched item
- **THEN** the media stage, identity block, and parser footer render immediately while the core item fields, identifiers, view fields, sources, provenance, and pipeline stages stay hidden until the Technical details disclosure is expanded

<!-- wf:probe id=d3297b2a2432e0ad -->
```bash
set -e
grep -q "Technical details" web/src/pages/browse/ItemDetail.tsx
awk '/<details/{d=1} d && /schema_version/{f=1} END{exit !(d&&f)}' web/src/pages/browse/ItemDetail.tsx
cd web && npx vitest run src/pages/browse/ItemDetail.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Hero image leads the details surface

- **WHEN** the operator opens an image-typed item whose document carries the original-path fact
- **THEN** the Details surface leads with the photo fetched through the authenticated media channel (the original variant) at content-column width with its aspect preserved, while an item with no resolvable media renders no hero image and fires no media request

<!-- wf:probe id=6b18c335ec91f4b4 -->
```bash
set -e
grep -q "useItemMedia" web/src/pages/browse/ItemDetail.tsx
grep -q "ENDPOINTS.itemMedia" web/src/pages/browse/ItemDetail.tsx
grep -q "hasOriginalFile" web/src/lib/api.ts
grep -q 'media_type === "image"' web/src/lib/api.ts
cd web && npx vitest run src/pages/browse/ItemDetail.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Episode page shows only the player with the thumb as poster

- **WHEN** the operator opens a film or episode — any video item whose document carries the frame-grabber thumb fact
- **THEN** the media stage is the player alone — no separate thumbnail or hero image section above or beside it — and the thumb renders as the video element's poster until playback starts, while episode mini cards and collection tiles keep their thumbnails

<!-- wf:probe id=48fbdae3c2e491ca -->
```bash
set -e
grep -q "poster" web/src/components/playback/Player.tsx
cd web && npx vitest run src/components/playback/Player.test.tsx src/pages/browse/ItemDetail.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Missing item renders not-found

- **WHEN** the operator opens `/items/:id` for an id that does not exist and the API answers 404 not_found
- **THEN** the page renders a not-found state instead of the detail view

<!-- wf:probe id=d21734da805ad6a7 -->
```bash
set -e
grep -q "404" web/src/pages/browse/ItemDetail.tsx
grep -qiE "not.?found" web/src/pages/browse/ItemDetail.tsx
```
<!-- /wf:probe -->

#### Scenario: Media-first arrangement on a video item

- **WHEN** the operator opens a film or episode — any non-image item — whose document carries the thumb fact
- **THEN** the page leads with the player as the media stage (the thumb as its poster until playback starts), with the identity column (element name, raw path, mandatory identity badges, resume/progress row) beside it and the parser-ordered footer between the identity block and the Technical details disclosure

<!-- wf:probe id=3ed3895c59c23adf -->
```bash
set -e
grep -q "ParserFooter" web/src/pages/browse/ItemDetail.tsx
grep -qiE "play|resume" web/src/pages/browse/ItemDetail.tsx
grep -q "media-first\|mediaFirst\|element-stage" web/src/pages/browse/ItemDetail.tsx
cd web && npx vitest run src/pages/browse/ItemDetail.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Photo page is the photo

- **WHEN** the operator opens an image-typed item
- **THEN** the photo renders as the dominant full-width surface with the identity line and parser-ordered footer beneath it

<!-- wf:probe id=c831cad5cd9dbc55 -->
```bash
set -e
grep -q 'media_type === "image"' web/src/lib/api.ts
grep -q "ParserFooter" web/src/pages/browse/ItemDetail.tsx
```
<!-- /wf:probe -->

#### Scenario: Production media types select the lanes

- **WHEN** the operator opens an episode whose stored media_type is `serial` and a film whose stored media_type is `tv` — the values production actually writes
- **THEN** both pages render the video lane (media stage with the play affordance beside the identity column), and no `media_type === "video"` gate exists anywhere in the SPA source

<!-- wf:probe id=7a4e2f2915af9172 -->
```bash
set -e
! grep -rn 'media_type === "video"' web/src --include="*.ts" --include="*.tsx"
grep -q "isVideoItem" web/src/pages/browse/ItemDetail.tsx
grep -q "isVideoItem" web/src/lib/api.ts
grep -q 'media_type === "image"' web/src/lib/api.ts
cd web && npx vitest run src/pages/browse/ItemDetail.test.tsx
```
<!-- /wf:probe -->

### Requirement: Metadata rendering fidelity

The SPA's document layer SHALL model the §3.1 document verbatim — `sources`, `_view`, `_provenance`, `_stages`, `identifiers`, `ffprobe`, plus dynamic JSON, never collapsing a namespace or field — and the rendering layer SHALL preserve fidelity: numeric values rendered exactly as delivered (no toFixed, no Math.round, no locale reformatting — arch §3.4/§11.2); per-source namespaces rendered separately and never merged; all document content rendered as text or structured children, never `dangerouslySetInnerHTML`; UTF-8/Cyrillic content passed through unmodified (arch §11.1).

#### Scenario: Document model mirrors the wire shape
- **WHEN** the SPA's document layer is inspected
- **THEN** it types sources, _view, _provenance, _stages (with per-stage error), identifiers, ffprobe, and dynamic JSON without collapsing any namespace or field

<!-- wf:probe id=b6badf161ec80d19 -->
```bash
set -e
test -f web/src/lib/document.ts
for m in sources _view _provenance _stages identifiers ffprobe; do
  grep -q -- "$m" web/src/lib/document.ts
done
for t in StageEntry ProvenanceEntry ViewEntry; do
  grep -q "$t" web/src/lib/document.ts
done
grep -q "advanced_to" web/src/lib/document.ts
```
<!-- /wf:probe -->

#### Scenario: Rendering fidelity holds
- **WHEN** the rendering layer (metadata components and pages) renders document values
- **THEN** numbers pass through verbatim with each `sources.<plugin>` namespace as its own card, and all document content renders as text or structured children with no `dangerouslySetInnerHTML` usage anywhere in the SPA source

<!-- wf:probe id=b973f85a13db4470 -->
```bash
set -e
! grep -rnE "toFixed|Math\.round|toLocaleString|Intl\.NumberFormat" web/src/components web/src/pages web/src/lib
! grep -rn "dangerouslySetInnerHTML" web/src
```
<!-- /wf:probe -->

### Requirement: Responsive UI states and theming

The admin and browse surfaces SHALL render shared empty, loading, and error states on the browse and detail views, surfacing the canonical `{error:{code,message,retryable}}` inline; SHALL remain usable at mobile widths via responsive breakpoints; SHALL offer a dark-mode toggle that persists the preference (localStorage) and applies it via the class strategy; and SHALL keep interactive controls keyboard-accessible.

#### Scenario: Empty, loading, and error states render
- **WHEN** the browse list or the item detail view is loading, returns no rows, or fails with a canonical error
- **THEN** a loading state, an empty state, or an inline error carrying the error code and message renders respectively

<!-- wf:probe id=6d844211492488f4 -->
```bash
set -e
test -f web/src/components/states.tsx
for c in LoadingState EmptyState ErrorState; do
  grep -q "$c" web/src/components/states.tsx
done
grep -q "code" web/src/components/states.tsx
grep -q "EmptyState" web/src/pages/browse/Browse.tsx
grep -q "ErrorState" web/src/pages/browse/Browse.tsx
grep -q "ErrorState" web/src/pages/browse/ItemDetail.tsx
```
<!-- /wf:probe -->

#### Scenario: Layouts stay usable at mobile width
- **WHEN** the browse surface renders at a mobile viewport width
- **THEN** the layout reflows via responsive breakpoints rather than overflowing

<!-- wf:probe id=9f35857314b49244 -->
```bash
set -e
grep -rqE "(sm|md|lg|xl):" web/src/pages/browse
```
<!-- /wf:probe -->

#### Scenario: Dark mode toggles and persists
- **WHEN** the operator toggles dark mode and reloads the SPA
- **THEN** the theme applies immediately on load from the persisted preference

<!-- wf:probe id=d3b16f91acb5cda2 -->
```bash
set -e
test -f web/src/components/ThemeToggle.tsx
grep -q "mellifera.theme" web/src/components/ThemeToggle.tsx
grep -q "classList" web/src/components/ThemeToggle.tsx
grep -q "ThemeToggle" web/src/components/AppNav.tsx
grep -qE "darkMode.*class" web/tailwind.config.ts
```
<!-- /wf:probe -->

#### Scenario: Keyboard accessibility
- **WHEN** the operator navigates the admin and browse surfaces with the keyboard only
- **THEN** every interactive control is reachable and operable in a visible focus order

UNPROBEABLE

### Requirement: Embedded build carries the phase UI

The committed embedded build (`internal/web/dist/`) SHALL be regenerated from
this phase's `web/src` via the dev-time `make web-build` and committed, so the
served SPA carries the `/collections` routes and the media surface; the Go
embed directive (`//go:embed all:dist`) and the node-free Go build gate stay
untouched. The regenerated OpenAPI contract (`internal/web/api/openapi.{json,yaml}`)
SHALL list the media route.

#### Scenario: Committed dist carries the new routes

- **WHEN** the committed `internal/web/dist` bundle is inspected
- **THEN** `dist/index.html` and hashed `assets/*.js` exist and the bundle contains the `/collections` route literal from this phase's build

<!-- wf:probe id=fe5d7468a0e434f4 -->
```bash
set -e
test -f internal/web/dist/index.html
ls internal/web/dist/assets/*.js >/dev/null
grep -qrs "/collections" internal/web/dist/assets
for f in internal/web/api/openapi.json internal/web/api/openapi.yaml; do
  grep -qF '/libraries/{id}/summary' "$f"
  grep -qF '/libraries/{id}/folders' "$f"
done
grep -qF '"/libraries/{id}":' internal/web/api/openapi.json
grep -qF '"/progress/{item_id}":' internal/web/api/openapi.json
grep -qF '"description": {' internal/web/api/openapi.json
grep -A6 'api.libraryDTO:' internal/web/api/openapi.yaml | grep -q 'description:'
```
<!-- /wf:probe -->

#### Scenario: Committed dist carries the media surface
- **WHEN** the committed `internal/web/dist` bundle and the OpenAPI contract are inspected
- **THEN** the bundle contains the media endpoint literal from this phase's build and both `internal/web/api/openapi.{json,yaml}` list `/items/{id}/media`

<!-- wf:probe id=df34ab4dbc6e3d38 -->
```bash
set -e
test -f internal/web/dist/index.html
grep -qrs "/media" internal/web/dist/assets
for f in internal/web/api/openapi.json internal/web/api/openapi.yaml; do
  grep -qF '/items/{id}/media' "$f"
done
```
<!-- /wf:probe -->

#### Scenario: Delivery bar and visual walkthrough
- **WHEN** the full delivery gate runs — `make build && make check && make test` node-free, `cd web && npm test` green, and a manual walkthrough of the served SPA
- **THEN** every gate is green, the committed dist is the freshly rebuilt bundle, and the walkthrough shows photo tiles, episode thumbnails, collection card previews, and the collapsed Technical details disclosure

UNPROBEABLE

### Requirement: Sidebar shell

The SPA SHALL render a left sidebar panel (brand, Home/Admin/Plugins
navigation with icons — Plugins linking `/admin/plugins` —, a pinned profile
block showing the operator identity and role, and the
theme toggle) that is **hidden by default**: a floating menu button (fixed
top-left) opens it, the panel's chevron and the Escape key close it, and the
open/hidden choice persists in localStorage (`mellifera.side`). While hidden,
the content area uses the full width and the menu button MUST NOT overlap page
headings (the content reserves the button's zone). The role label SHALL be
probed via `GET /api/v1/admin/status` (success → `admin`, 403/failure →
`client`). While open, nav rows SHALL be full-width clickable (icon + label)
with the active page's row highlighted in its type accent, and detail pages
SHALL highlight their parent collection entry (series → Serials, film → Films,
photo → Photos).

#### Scenario: Hidden by default, opened from the floating button

- **WHEN** an authenticated operator loads the SPA and clicks the floating menu button
- **THEN** the content initially spans the full width with no sidebar, the button opens the 224px panel (brand, the Home/Admin/Plugins nav, profile, theme toggle) without overlapping headings, and the choice persists across reloads

<!-- wf:probe id=256315bd3250806b -->
```bash
set -e
grep -q 'menu-fab' web/src/components/Sidebar.tsx
grep -q 'side-open' web/src/components/Sidebar.tsx
grep -q 'mellifera.side' web/src/components/Sidebar.tsx
grep -q '/admin/plugins' web/src/components/Sidebar.tsx
grep -qi 'translateX' web/src/styles/index.css
```
<!-- /wf:probe -->

#### Scenario: Profile shows the probed role

- **WHEN** the panel is opened with an admin token and then with a client token
- **THEN** the pinned profile block renders the operator identity with role `admin` when `GET /api/v1/admin/status` succeeds and `client` on 403/failure, and the profile stays pinned at the panel bottom regardless of navigation list length

<!-- wf:probe id=e11f23f0dc338749 -->
```bash
set -e
grep -q 'admin/status' web/src/components/Sidebar.tsx
grep -q 'pinned\|margin-top: auto\|mt-auto' web/src/components/Sidebar.tsx web/src/styles/index.css
```
<!-- /wf:probe -->

### Requirement: Sidebar collections list

The sidebar SHALL render a fast-navigation list of ALL collections from
`GET /api/v1/libraries`, each entry carrying the collection name and its item
count from `GET /api/v1/libraries/{id}/summary`, a pastel type dot
(serials/movies/photos/audiobooks accents), and navigation to that collection's
page. The list SHALL scroll independently while Home/Admin and the profile stay
pinned, so the panel remains correct with 20+ collections. Counts SHOULD be
fetched lazily per visible entry or cached per session — the panel MUST NOT
block opening on summary requests.

#### Scenario: Twenty-plus collections keep the panel correct

- **WHEN** 20+ libraries exist and the operator opens the sidebar
- **THEN** every collection renders as a colored-dot entry with its count, the list scrolls independently, Home/Admin and the profile never move, and opening the panel does not wait for the summary requests

<!-- wf:probe id=2e30440ea6eccd07 -->
```bash
set -e
grep -q 'side-colls' web/src/components/Sidebar.tsx
grep -q 'summary' web/src/components/Sidebar.tsx
grep -q 'min-height: 0\|min-h-0' web/src/components/Sidebar.tsx web/src/styles/index.css
```
<!-- /wf:probe -->

### Requirement: Home collections surface

The root route (`/`) SHALL render the collections surface: a type filter chip
row (All + one chip per type present, client-side filtering) and one card per
library — name, pastel type badge, description, item count, and updated date,
all from `GET /api/v1/libraries` + `GET /api/v1/libraries/{id}/summary` — laid
out in a responsive grid that stays correct at 20+ cards. Cards SHALL NOT render
root paths or enrich-lifecycle status pills. Collections with zero items SHALL
render an explicit empty card state ("not scanned yet"). Below the grid, the
surface SHALL render the Continue and Next up rows (next requirements) after
the collections grid.

#### Scenario: Collection cards render summary data without paths or pills

- **WHEN** the home surface renders with 20+ libraries
- **THEN** each card shows name, pastel type badge, description, item count, and updated date from the summary; no card contains a filesystem path or a lifecycle status pill; the type chips filter the grid client-side; and the layout reflows without overflow

<!-- wf:probe id=25c42c993ff9a6c8 -->
```bash
set -e
grep -q 'summary' web/src/pages/home/Home.tsx
grep -qE 'fchip|TypeChip|filter' web/src/pages/home/Home.tsx
test -z "$(grep -rn 'root_path\|/Volumes' web/src/pages/home/)"
test -z "$(grep -rn 'pill ok\|pill warn\|pill stale\|pill bad' web/src/pages/home/)"
grep -q 'collections/' web/src/App.tsx
grep -q 'summary' web/src/pages/collections/Collection.tsx
grep -q 'module_id' web/src/pages/collections/Collection.tsx
test -z "$(grep -rn 'root_path\|/Volumes' web/src/pages/collections/)"
test -z "$(grep -rn 'pill ok\|pill warn\|pill stale\|pill bad' web/src/pages/collections/)"
```
<!-- /wf:probe -->

### Requirement: Continue and Next up surfaces

The home surface SHALL render the Continue rail from `GET /api/v1/home` in a
single request: one row per served continue entry, showing the series' served
`display_name`, its source collection name, a progress bar for the row's
current item rendered ONLY when the row carries `duration_seconds` (honest
absence — no duration, no bar), a remaining-time or percent label, and the
item's frame-grabber thumb preview loaded through the authenticated media
fetch (the same pattern as the collection card's preview); an item whose
document carries no thumb fact SHALL keep the honest badge-only row — never a
broken-image state. When a row carries a served `next` entry, the row SHALL
render its next-episode affordance — the served `label` (e.g. `S02E06`)
verbatim — navigating to `next.item_id`; when `next` is absent, no such
affordance SHALL render. The client MUST NOT re-derive next-up, re-implement
name composition, or carry per-surface copies of either chain: the home
surface's per-series episode fan-out (`GET /series/{id}/episodes` per started
series), the client started-series grouping, and the `module_id === "tv"`
gate are removed from it — films surface as continue rows without a next
offer. A row carrying `current` keeps a Play affordance for its current item
with the same navigation the Continue cards use today; a row WITHOUT
`current` — the caught-up series' anchor card — renders NO position, percent
bar, or Play-into-current affordance: the series' served `display_name`
promotes to the title slot and the served next affordance IS the card's
primary play affordance, navigating to `next.item_id`. The home surface SHALL
render the shared empty state when the `/home` response carries no rows. The
watch page's next-episode derivation is a different surface and is untouched
by this requirement.

#### Scenario: Continue renders in-progress items with progress

- **WHEN** the home response carries continue rows whose current items have
  positive positions
- **THEN** the Continue rail renders exactly those rows in the served order
  with progress bars and Play affordances, from the single `/home` request

#### Scenario: Next up derives the next unstarted episode

- **WHEN** a continue row's series holds later unstarted episodes
- **THEN** the row itself carries the server-served next offering the
  lowest-numbered unstarted episode with a Play affordance, a row whose series
  has nothing later renders no next affordance, and the shared empty state
  still renders when the whole rail is empty

#### Scenario: Continue cards carry the stop-frame thumb and the series-named title

- **WHEN** the home surface renders an in-progress serial episode whose
  document carries the thumb fact, alongside an episode with no thumb fact
  and a tv-module film
- **THEN** the serial episode row shows the thumb preview and its served
  `display_name` (the composed `<series title> · SxxEyy`), the no-thumb item
  keeps the honest badge-only row, and the film renders as a continue row
  without a next offer

#### Scenario: Next up derives from series records and their episode lists

- **WHEN** the server composes a row's next pick
- **THEN** it offers the lowest `(season, episode)` strictly after the
  highest-started one — the same reading the client derivation used to apply
  over series records and their episode lists — while the SPA performs no
  episode-list fetches, no started-series grouping, and no `module_id`
  gating itself

#### Scenario: Single-request home render

- **WHEN** the home surface mounts with several started series
- **THEN** exactly one `GET /api/v1/home` request fires — no `/progress`
  listing and no per-series episode fetches — and the rows render the served
  fields verbatim

#### Scenario: Honest progress bar

- **WHEN** a continue row arrives without `duration_seconds`
- **THEN** that row renders without a progress bar, its label and thumb
  otherwise intact

#### Scenario: Next affordance comes from the server

- **WHEN** one row carries `next` and another does not
- **THEN** the first row shows the served label navigating to `next.item_id`
  and the second renders no next affordance — the client composed neither
  label nor pick

#### Scenario: Anchor card renders the series as the primary affordance

- **WHEN** the home response carries an anchor card — a caught-up series
  whose row omits `current` — beside resume rows that carry `current`
- **THEN** the anchor card shows the series' served `display_name` in the
  title slot, its artwork, and the served next label as the card's primary
  play affordance navigating to `next.item_id`, with no position, percent
  bar, or Play-into-current affordance, while the resume rows render exactly
  as before

#### Scenario: Empty home is a shared empty state

- **WHEN** `GET /api/v1/home` returns no continue rows
- **THEN** the home surface renders the shared empty state in place of the
  rail

### Requirement: Collection pages

The SPA SHALL serve `/collections/{id}` (auth-wrapped) as the per-collection
page: a header from `GET /api/v1/libraries` + `GET
/api/v1/libraries/{id}/summary` (name, pastel type badge, description, item
count, updated date — no root path, no status pills; an explicit empty state for
zero-item collections) and a body keyed by the library's `module_id`:

- `tv` (movies) — a card grid over `GET /api/v1/items?library={id}`,
  paginated limit/offset; each card renders the item's frame-grabber
  thumbnail from the media endpoint (thumb variant) when the document carries
  one, over the placeholder fallback, the served `display_name` as its title,
  and ONE muted dot-separated meta line from the parsed facts (resolution ·
  duration — the season/episode token is never rendered as a chip, the
  display name already carries it). A folder chip row from
  `GET /api/v1/libraries/{id}/folders?depth=2` sits above the grid (the
  photos lane's mount at depth 2): a chip pick is SERVER-side — `path_prefix`
  on the paged listing, never a client-side post-filter — and composes
  CONJUNCTIVELY with the facet chips (both ride the one request), a pick
  restarting the page at offset 0. The facet chips re-scope to the picked
  folder: the facets query carries the active folder — a named folder as
  `path_prefix`, the top-level chip as `top_level=true`, no folder sending
  neither param (the folders read's ride-only-when-set idiom) — and folds it
  into its cache key, so a folder pick fetches folder-scoped counts, All
  restores the library-wide read, and a chip that would empty the folder
  grid never renders (the served counts omit it); the serial body keeps
  its library-wide facets (no folder lane mounts there) and the photos
  body mounts no facet lane;
- `image` (photos) — a subfolder chip row from
  `GET /api/v1/libraries/{id}/folders?depth=2` (the movies lane's depth:
  server-side filtering — `path_prefix` for a named folder, `top_level` for
  root files — riding the paged listing; second-level prefixes serve as
  chips, the store's shallow-file rule keeping loose files under their folder
  entry and top-level files under the `""` entry) sits above a masonry
  grid of item tiles with capture-date footers; each tile renders the item's
  media from the media endpoint — thumb variant when the document carries the
  frame-grabber fact, else the original — over the ratio-correct placeholder
  fallback; a tile renders NO filename row and NO title row (the thumbnail is
  the photo's identity). The chip row renders in EVERY body state — loading,
  error, empty, and grid — the controls driving the listing's query never
  unmount behind the refetch they triggered (the movies lane's law);
- `serial` — a series grid from `GET /api/v1/series?library={id}` (the
  serials-library surface) whose cards open the series' episode flow; episode
  cards render the episode's frame-grabber thumbnail when the document carries
  one, over the placeholder fallback, and follow the Serial title fallback
  chains requirement;
- unknown module ids — the generic item grid, one card per item with the
  served `display_name` as its title.

No collection card surface SHALL render the raw system filename — the
filename stays reachable in the item's Technical details. Card titles follow
the surface-scoped floor rule of the Serial title fallback chains
requirement: a card hosting the management menu floors an empty-or-filename
`display_name` to the extension-less stem plus a muted "Not identified"
marker; a card without the menu (the generic grid) floors to the stem with NO
marker; photo tiles render no title at all. No menu-bearing card (the
rename/identify/refresh menu hosts) and no series or episode card renders a
lifecycle status pill. Items whose documents carry no resolvable media fact
keep their placeholders — never a broken-image state. The shared empty,
loading, and error states, the pagination controls, and the metadata-fidelity
rules (verbatim values, per-source namespaces) SHALL apply to every layout.

#### Scenario: Movies collection page

- **WHEN** the operator opens `/collections/{id}` for a `tv` library
- **THEN** the page renders the collection header and a paginated card grid whose cards show the served `display_name` and ONE muted dot-separated meta line (resolution · duration), and no card carries the raw filename, an `SxxExx` chip, or a lifecycle status pill — the filename stays reachable in the item's Technical details

<!-- wf:probe id=1f07de8991d99bb5 -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Movies folder chips filter server-side and compose with facets

- **WHEN** the operator opens a movies collection, picks a folder chip, then picks a facet chip
- **THEN** one `/items` request carries both `path_prefix` and the facet param and the page restarts at offset 0, a folder chip picked alone pages exactly that folder — the chip's count is the stream's total — and no filter ever post-filters the page client-side

#### Scenario: Facet chips re-scope to the picked folder

- **WHEN** the operator opens a movies collection, picks a folder chip, and the facets read for that folder arrives
- **THEN** the facets request carried the folder's filter (`path_prefix` for a named folder, `top_level=true` for the top-level chip, neither for All), the rendered chip counts are the folder-scoped ones, picking a facet chip still rides the ONE `/items` request beside the folder param, and All restores the library-wide chips

#### Scenario: Photo tiles render no filename row

- **WHEN** the photos masonry renders tiles for items with and without a capture date
- **THEN** every tile renders no filename row and no title row, the capture-date footer appears only when a date exists, and the tile's accessible name no longer carries the raw filename

<!-- wf:probe id=7c2cd6378fdab521 -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Episode cards collapse the chip row into the meta line

- **WHEN** the episode flow renders cards whose documents carry season/episode facts, a resolution, and a duration
- **THEN** each card shows ONE muted dot-separated meta line (resolution · duration) with no `SxxExx` chip — the display name already carries the season and episode — and no status pill

<!-- wf:probe id=9cc379d7c17f9ed1 -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Generic grid floors an unnamed item to the stem

- **WHEN** the generic item grid renders an item whose served `display_name` is empty or equals the item's relative_path final segment, beside an item with a real `display_name`
- **THEN** the unnamed card's title renders the extension-less stem with NO "Not identified" marker — the surface hosts no menu — and the named card renders its `display_name` verbatim

<!-- wf:probe id=ba089b33b54631fd -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Photos collection page with subfolder chips

- **WHEN** the operator opens a photos collection and picks a subfolder chip
- **THEN** the paged masonry listing carries the folder server-side — `path_prefix` for a named folder, `top_level` for root files — at offset 0 with no client-side post-filter, and the chip row renders from `GET /api/v1/libraries/{id}/folders?depth=2`

<!-- wf:probe id=b44fac0b43f4f086 -->
```bash
set -e
grep -q 'folders' web/src/pages/collections/Collection.tsx
grep -q 'masonry' web/src/pages/collections/Collection.tsx
```
<!-- /wf:probe -->

#### Scenario: Photos chip row persists across body states

- **WHEN** the photos listing moves through its loading, error, empty, and grid states — the initial fetch, a failed fetch, a folder filter with no matches
- **THEN** the subfolder chip row renders in every one of them — the controls driving the query never unmount behind the refetch they triggered

#### Scenario: Serial collection page lists series

- **WHEN** the operator opens a serial collection
- **THEN** the page renders one card per series from `GET /api/v1/series?library={id}` linking into the series' episode flow

<!-- wf:probe id=df3ca14e8db184a5 -->
```bash
set -e
grep -q 'series' web/src/pages/collections/Collection.tsx
```
<!-- /wf:probe -->

#### Scenario: Tiles and cards render real media with a placeholder fallback
- **WHEN** a photos masonry, a movies grid, and a serial episode flow render items whose documents carry resolvable media facts alongside items that carry none
- **THEN** tiles with a resolvable fact render an image loaded through the authenticated media fetch and items without one keep the ratio-correct placeholder — never a broken-image state

<!-- wf:probe id=5c27ecc8715cde3b -->
```bash
set -e
grep -qE 'itemMedia|/media' web/src/lib/api.ts
grep -q '<img' web/src/pages/collections/Collection.tsx
grep -qE 'itemMedia|/media' web/src/pages/collections/Collection.tsx
```
<!-- /wf:probe -->

### Requirement: Collection card previews

Home collection cards SHALL carry a preview image above the badge row: for a
collection with items, the card SHALL attempt a representative item's media
through the media endpoint (thumb variant when the item's document carries the
frame-grabber fact, else the original), loaded through the authenticated
media fetch. When no item's media resolves, or the load fails, the card SHALL
keep the existing badge-only layout — never a broken-image state. Zero-item
collections SHALL render the explicit "not scanned yet" card without a
preview area. Cards continue to show name, pastel type badge, description,
item count, and updated date, and MUST NOT render root paths or lifecycle
pills.

#### Scenario: Collection card previews render with a fallback
- **WHEN** the home grid renders collections — one whose representative item resolves media, one with no resolvable media, and one with zero items
- **THEN** the first card renders a preview image from the media endpoint, the second keeps the badge-only card, and the empty collection renders the explicit "not scanned yet" state without a preview area

<!-- wf:probe id=bd1f5bcea31d67d8 -->
```bash
set -e
grep -qE 'itemMedia|/media' web/src/pages/home/Home.tsx
```
<!-- /wf:probe -->

### Requirement: Video playback in the SPA

The element page SHALL offer the playback surface for every video item,
derived structurally (any non-image item — never a media_type literal): the
page fetches the playback descriptor for each non-image item and mounts the
player from the descriptor, and the descriptor decides playability. A
`direct` item plays its minted play URL in a native media element; an `hls`
item plays the stream playlist through an HLS client library, attaching
equally to a partial (head-first) and a completed build, with a failed pack
offering a retry affordance wired to the play endpoint with `retry`. Before
mounting the HLS lane, the player SHALL ask the device what it is about to
feed it: when the descriptor carries `codecs`, the player composes ONE
`MediaSource.isTypeSupported` probe from the video codec plus the first
audio codec — the device's default mount — and a probe miss SHALL render an
explicit device-unsupported banner (this device cannot decode this pack's
codecs — never a spinner, never a cryptic fatal) and SHALL send one
best-effort beacon through `POST /api/v1/playback-events` with the closed
vocabulary (`mode: "hls"`, `phase: "video-error"`, the probe's mime as the
`detail`); no HLS lane mounts. A descriptor without `codecs`, or a device
without `MediaSource`, mounts exactly as before; a probe pass mounts with
zero behavior change. An MSE-less device — one whose HLS support check
answers false, taking the plain media-source path — SHALL NOT silently
mount an `hls` descriptor whose `layout` names the rendition layout: its
native parse renders the master's video variant alone and never fetches
the EXT-X-MEDIA audio renditions (the silent video-only mount). It SHALL
refuse honestly instead: the classified banner surface renders (this
device cannot play this pack's multi-audio layout — the
`rendition-layout-unsupported` class, distinct from the media-error
classes and from `device-cannot-decode`) and exactly one best-effort
beacon (`mode: "hls"`, `phase: "video-error"`,
`code: "rendition-layout-unsupported"`, a non-empty `detail`) is sent,
with NO media source mounted. An `hls` descriptor whose `layout` names the
single-variant layout, or which predates the layout record, mounts the
plain media source exactly as before — the flat single-audio direct floor
stays the MSE-less path's working lane. Sections from the descriptor SHALL
render as a section list; activating a section SHALL seek the playing
media to that section's start using standard media seeks, so TV remote
transport keys work unchanged. Playback position SHALL keep reporting
through the existing progress endpoint.

#### Scenario: Packaged item plays via the stream playlist and sections seek

- **WHEN** the operator presses play on a packaged episode whose descriptor carries sections, and activates one section while it plays
- **THEN** the player attaches to the stream playlist and the media element seeks to that section's start

<!-- wf:probe id=09c51040619755c7 -->
```bash
set -e
grep -rnqiE "hls" web/src/components/playback/ web/src/pages/browse/ItemDetail.tsx
grep -rnq "sections" web/src/components/playback/
grep -rnqiE "seek|currentTime" web/src/components/playback/
```
<!-- /wf:probe -->

#### Scenario: Direct item plays natively with progress reporting intact

- **WHEN** the operator presses play on a direct (browser-decodable) item and watches past the resume point
- **THEN** the native media element plays the minted play URL and the playback position keeps reporting through the existing progress endpoint

<!-- wf:probe id=387dd052d5bc3e83 -->
```bash
set -e
grep -rnqiE "<video|createElement\(.video" web/src/components/playback/
grep -rnq "progress" web/src/components/playback/
grep -rnqiE "retry" web/src/pages/browse/ItemDetail.tsx
```
<!-- /wf:probe -->

#### Scenario: A ready serial episode mounts the player

- **WHEN** the operator opens an episode whose stored media_type is `serial` (the value production writes) with status ready and a descriptor answering an `hls` complete build
- **THEN** the page fetches the descriptor and mounts the player with the play affordance — the surface is reachable without any fixture value production never writes

<!-- wf:probe id=572a62bf23c6aeb0 -->
```bash
set -e
grep -q 'media_type: "serial"' web/src/pages/browse/ItemDetail.test.tsx
cd web && npx vitest run src/pages/browse/ItemDetail.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Joint: a scanned serial episode yields a player-capable descriptor

- **WHEN** a hermetic fixture serial library is scanned through the real plugin subprocesses and the stored episode's playback descriptor is fetched through `GET /api/v1/items/{id}/playback`
- **THEN** the stored episode carries media_type `serial` (never `video`), the descriptor answers 200 with mode `direct` or `hls`, a packaging state, a non-empty token-carrying play_url, and sections and voiceovers arrays — the exact shape the SPA's player mounts

<!-- wf:probe id=dbec622421aa3de9 -->
```bash
set -e
go test ./internal/itest -run TestVideoItemPagesJointE2E
```
<!-- /wf:probe -->

#### Scenario: Fixtures carry production-shaped media types

- **WHEN** the SPA's test suites are inspected for the media_type values their fixtures carry
- **THEN** every fixture media_type is a value production writes (`tv`, `serial`, or `image` for image modules) and no `media_type: "video"` fixture remains anywhere in `web/src`

<!-- wf:probe id=f7e4e5f8f6fad844 -->
```bash
set -e
! grep -rn 'media_type: "video"' web/src --include="*.ts" --include="*.tsx"
grep -q 'media_type: "serial"' web/src/pages/browse/ItemDetail.test.tsx
cd web && npx vitest run src/lib/api.test.ts src/pages/home/Home.test.tsx src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: A device that cannot decode the pack sees the honest banner

- **WHEN** the operator presses play on a packaged item whose descriptor carries `codecs` on a device whose `MediaSource.isTypeSupported` answers false for the video-plus-first-audio probe
- **THEN** the device-unsupported banner renders naming the codecs — no spinner, no hls fatal, no mount — and exactly one best-effort beacon (`mode: "hls"`, `phase: "video-error"`, `code: "device-cannot-decode"`, the probe mime as `detail`) is sent

#### Scenario: Capable devices and codec-less answers mount unchanged

- **WHEN** a capable device plays the same packaged item (probe passes), and a build whose descriptor answers no `codecs` is opened on any device
- **THEN** the first mounts the HLS lane exactly as before the probe existed, and the second skips the probe and mounts as before — no behavior change on either path

#### Scenario: An MSE-less device refuses a rendition master with banner and beacon

- **WHEN** a device whose HLS support check answers false (no usable MSE) opens an `hls` descriptor whose `layout` names the rendition layout
- **THEN** the `rendition-layout-unsupported` banner renders on the classified banner surface, exactly one best-effort beacon (`mode: "hls"`, `phase: "video-error"`, `code: "rendition-layout-unsupported"`, a non-empty `detail`) is sent, and no media source mounts — no silent video-only playback, no spinner

#### Scenario: Flat single-audio builds keep the direct floor on MSE-less devices

- **WHEN** the same device opens an `hls` descriptor whose `layout` names the single-variant layout, and one whose descriptor predates the layout record
- **THEN** both mount the plain media source on the descriptor's play URL exactly as before the refusal existed — the flat single-audio direct floor keeps playing, and no beacon fires for either

### Requirement: Element browsing

The element page SHALL offer previous/next browsing within the ordered
collection view the operator navigated from: `←/→` keys and on-screen
chevrons move to the previous/next element with wrap-around at the edges, a
position counter (n / N) shows the place in the view, and the keyboard hint
is rendered on the page. Every photo tile, film card, and episode row SHALL
navigate to its own item (not only the first), and the detail page SHALL
open at that item's position in the view. Browsing SHALL NOT refetch the
item beyond the ordinary single-item fetch; navigation is a view operation.
Series-level pages stay hierarchical — browsing lives in the episode list.

#### Scenario: Arrows browse with wrap-around

- **WHEN** the operator presses `→` on the last photo of the loaded view and then `→` again from the counter's wrap edge
- **THEN** the page advances to each next photo in view order, wraps from the last to the first, and the counter reflects every move

<!-- wf:probe id=f7828854518d4efe -->
```bash
set -e
grep -q "ArrowRight" web/src/pages/browse/ItemDetail.tsx
grep -q "ArrowLeft" web/src/pages/browse/ItemDetail.tsx
grep -qiE "wrap" web/src/pages/browse/ItemDetail.tsx
grep -qi "browse" web/src/pages/browse/ItemDetail.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Every tile opens its own item at its position

- **WHEN** the operator opens the third photo tile of a photo collection, then a film card, then an episode row
- **THEN** each opens that exact item as the detail page with the counter showing its position in the navigated view

<!-- wf:probe id=4fbcf412bcbaa05e -->
```bash
set -e
grep -qE "data-p|position|index" web/src/components/PhotoTile.tsx web/src/pages/collections/*.tsx 2>/dev/null || grep -qrnE "state.*position|navigate.*items/" web/src/pages web/src/components
grep -qiE "counter|position" web/src/pages/browse/ItemDetail.tsx
```
<!-- /wf:probe -->

### Requirement: Photo slideshow

The photo detail page SHALL offer a slideshow affordance (button and the
`S` key) that auto-advances through the loaded view on a fixed interval
(~2.5s), toggling to a pause affordance while running. Manual previous/next
navigation SHALL reset the interval. `Esc` SHALL stop a running slideshow
first and only navigate back when it is not running; leaving the photo page
SHALL always stop it. Slideshow state SHALL NOT survive navigation —
returning to the page starts paused.

#### Scenario: Slideshow advances and pauses

- **WHEN** the operator starts the slideshow on a photo page and waits through more than one interval, then presses `S` again
- **THEN** the page advanced to the next photo (or wrapped) at roughly the interval, the affordance showed the running state, and the second `S` paused it with the current photo kept

<!-- wf:probe id=9bec8b9a5052df21 -->
```bash
set -e
grep -qiE "slideshow" web/src/pages/browse/ItemDetail.tsx
grep -qiE "slideshow" web/src/pages/browse/ItemDetail.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Manual navigation resets the interval; Esc stops first

- **WHEN** the operator navigates manually while the slideshow runs, and then presses `Esc` twice
- **THEN** the first `←/→` moved to the neighbor photo without losing the running state and reset the timer, the first `Esc` stopped the slideshow on the same photo, and the second `Esc` navigated back to the collection

<!-- wf:probe id=6dbafb440f895ee6 -->
```bash
set -e
grep -q "Escape" web/src/pages/browse/ItemDetail.tsx
grep -qiE "reset" web/src/pages/browse/ItemDetail.tsx
```
<!-- /wf:probe -->

### Requirement: Serial title fallback chains

The serial collection surface SHALL render the server-composed `display_name`
on every series card and episode row — the fallback chain (the stored manual
override first, else the best plugin-provided title carried by the document,
else the raw directory name / the document floor) SHALL be resolved by the api
alone; the client MUST NOT re-implement it and SHALL NOT carry per-surface
copies of the chain. The client MAY floor only as specified: on the
menu-bearing item cards (episode rows, movie cards) a served `display_name`
that is empty or equals the item's relative_path final segment renders the
extension-less filename stem in the normal title style plus a muted
"Not identified" line (superseding the earlier "floor-empty renders empty,
never a client-side fallback" contract); a file-backed series whose
`display_name` is its own filename renders the stem WITHOUT the marker (no
menu is offered on series identity); a directory-backed series card renders
its `display_name` verbatim — a directory name is never stemmed. An operator
override that happens to equal the filename wears the marker (accepted,
self-inflicted, not special-cased). Rename affordances SHALL be offered from
the series card's menu and from each episode row's menu: submitting a name
PUTs the title route, clearing the custom name DELETEs it and the display
returns to the served chain value, and canonical errors surface inline
without auto-retry. The ONE sanctioned exception is the Sources admin
preview mirror: a client `naming.ts` walk fed by server-served inputs and
pinned to the shared golden fixture MAY resolve the plugin-title walk for
preview rendering only — a mirror of the composer, not a second chain, and
it MUST stay fixture-pinned.

#### Scenario: Series title falls back through the chain

- **WHEN** the series grid renders a series carrying a manual override, a series whose document carries only the parser title, and a series whose document carries neither
- **THEN** the three cards display the served `display_name` values — the override, the parser title, and the raw directory name — without the client resolving any chain itself

<!-- wf:probe id=b4b7bfc14f02a737 -->
```bash
set -e
go test ./internal/api -run TestSeriesDisplayName -count=1
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Rename sets and clears an override

- **WHEN** the operator renames a series from its card and then clears the custom name, and separately submits an invalid name
- **THEN** the card PUTs the series title route and the displayed title follows it, clearing DELETEs the override and the display returns to the chain value, and the invalid submission surfaces the canonical error inline without auto-retry

<!-- wf:probe id=4f52eb9b1c948be9 -->
```bash
set -e
grep -q "setSeriesTitle\|setItemTitle" web/src/lib/api.ts
grep -q "deleteSeriesTitle\|deleteItemTitle" web/src/lib/api.ts
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Episode rows title through the same chain

- **WHEN** the episode flow renders one overridden episode, one episode whose facts and series compose a name, and one episode carrying neither facts nor a title
- **THEN** the rows display the served `display_name` — the override and the composed name verbatim as served, and the empty floor as the extension-less stem plus the muted "Not identified" marker — per the floor rule, never a client-resolved chain

<!-- wf:probe id=a03a93181a216e6a -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: File-backed series floor to the stem without a marker

- **WHEN** the series grid renders a file-backed series whose served `display_name` is its own filename beside a directory-backed series whose `display_name` is the raw directory name
- **THEN** the file-backed card renders the extension-less stem with no marker and the directory-backed card renders its `display_name` verbatim — never a stemmed directory name

<!-- wf:probe id=96de26cc2dc61a10 -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

### Requirement: Episode watch-page track controls

The episode element page SHALL carry, beside the play affordance, a
voiceover-selection button and a subtitle-selection button. The voiceover
control SHALL list the descriptor's `voiceovers` alongside the embedded
audio; on a packaged (`hls`) build selecting a voiceover SHALL switch the
player's audio rendition without restarting the video; on a direct item the
control SHALL render disabled with a visible state naming that voiceover
switching requires the packaged build. The subtitle control SHALL list the
episode document's subtitle sidecars — labeled by the language fact, else
the containing folder name, else the file name — plus an off entry;
selecting one SHALL fetch its bytes through the authenticated media channel
(`variant=sidecar`) and render them as timed text over the playing video:
`.vtt`/`.srt` verbatim-convertible, `.ass`/`.ssa` as dialogue with timing
(styling MAY degrade), and a sidecar format the SPA cannot render (`.sub`)
listed with an explicit not-renderable state. Track selections are
per-visit state and SHALL NOT survive navigation.

#### Scenario: Subtitle sidecar renders as timed text

- **WHEN** the operator selects an `.srt` subtitle sidecar while an episode plays, lets playback pass a cue time, and then selects the off entry
- **THEN** the page fetched the sidecar through the authenticated channel, the converted timed cues render over the video at their times, and the off entry removes the rendered text

<!-- wf:probe id=67c6610f8728cd27 -->
```bash
set -e
grep -q "variant=sidecar\|variantSidecar\|sidecar" web/src/lib/api.ts
cd web && npx vitest run src/lib/subtitles.test.ts
```
<!-- /wf:probe -->

#### Scenario: Unrenderable subtitle states explicitly

- **WHEN** the operator opens the subtitle control on an episode whose sidecar facts include a `.sub` file
- **THEN** the `.sub` entry renders with an explicit not-renderable state instead of being selectable into silence

<!-- wf:probe id=b1d397901df1cf19 -->
```bash
set -e
cd web && npx vitest run src/lib/subtitles.test.ts
grep -qE "not.?renderable|unsupported" src/lib/subtitles.ts
```
<!-- /wf:probe -->

#### Scenario: Voiceover switches the audio rendition on a packaged build

- **WHEN** the operator picks the second listed voiceover on an episode playing an `hls` build, and separately opens a direct item whose document carries voiceover facts
- **THEN** the player switches to that audio rendition without restarting the video, and on the direct item the control renders disabled with a visible state naming the packaged-build requirement

<!-- wf:probe id=034765eab6e162aa -->
```bash
set -e
grep -rq "audioTrack" web/src/components/playback/
grep -q "voiceover" web/src/pages/browse/ItemDetail.tsx
cd web && npx vitest run src/pages/browse/ItemDetail.test.tsx
```
<!-- /wf:probe -->

### Requirement: Embedded build carries the serial watch surface

The committed embedded build (`internal/web/dist/`) SHALL be regenerated
from this change's `web/src` via the dev-time `make web-build` path and
committed, and the committed OpenAPI contract
(`internal/web/api/openapi.{json,yaml}`) SHALL list the four title routes —
the Go embed directive and the node-free Go build gate stay untouched.

#### Scenario: Committed dist and OpenAPI carry the watch surface

- **WHEN** the committed `internal/web/dist` bundle and the OpenAPI contract are inspected
- **THEN** `dist/index.html` and hashed `assets/*.js` exist, the bundle carries the voiceover/subtitle control and title-route literals from this build, and both OpenAPI files list `/series/{id}/title` and `/items/{id}/title`

<!-- wf:probe id=89a70056cfbff67c -->
```bash
set -e
test -f internal/web/dist/index.html
ls internal/web/dist/assets/*.js >/dev/null
grep -qrsi "voiceover" internal/web/dist/assets
grep -qrsi "subtitle" internal/web/dist/assets
for f in internal/web/api/openapi.json internal/web/api/openapi.yaml; do
  grep -qF '/series/{id}/title' "$f"
  grep -qF '/items/{id}/title' "$f"
done
```
<!-- /wf:probe -->

### Requirement: Embedded build carries the video item pages

The committed embedded build (`internal/web/dist/`) SHALL be regenerated from
this change's `web/src` via the dev-time `make web-build` path and committed;
the OpenAPI contract files (`internal/web/api/openapi.{json,yaml}`) SHALL come
out unchanged (this change edits no route or annotation), and the Go embed
directive and the node-free Go build gate stay untouched.

#### Scenario: Committed dist is the fresh build of this change's SPA

- **WHEN** the committed `internal/web/dist` bundle is compared against a fresh build of this change's `web/src`
- **THEN** `dist/index.html` and hashed `assets/*.js` exist, the bundle carries the Technical details surface, and the committed tree stays clean after a fresh `npm run build` — the committed dist IS the current build

<!-- wf:probe id=db2523330ec28b10 -->
```bash
set -e
test -f internal/web/dist/index.html
ls internal/web/dist/assets/*.js >/dev/null
grep -qrs "Technical details" internal/web/dist/assets
(cd web && npm run build >/dev/null 2>&1)
test -z "$(git status --porcelain internal/web/dist)"
```
<!-- /wf:probe -->

### Requirement: Embedded build carries the poster-only episode page

The committed embedded build (`internal/web/dist/`) SHALL be regenerated from
this change's `web/src` via the dev-time `make web-build` path and committed;
the OpenAPI contract files (`internal/web/api/openapi.{json,yaml}`) SHALL come
out unchanged (this change edits no route or annotation), and the Go embed
directive and the node-free Go build gate stay untouched.

#### Scenario: Committed dist is the fresh build of this change's SPA

- **WHEN** the committed `internal/web/dist` bundle is compared against a fresh build of this change's `web/src`
- **THEN** `dist/index.html` and hashed `assets/*.js` exist, the bundle carries the player poster wiring, and the committed tree stays clean after a fresh `npm run build` — the committed dist IS the current build

<!-- wf:probe id=e18c0ff5aece57c0 -->
```bash
set -e
test -f internal/web/dist/index.html
ls internal/web/dist/assets/*.js >/dev/null
grep -qs "poster" internal/web/dist/assets/*.js
(cd web && npm run build >/dev/null 2>&1)
test -z "$(git status --porcelain internal/web/dist)"
```
<!-- /wf:probe -->

### Requirement: CardActions element menu

Every item card (movie cards, episode flow rows) and every series card SHALL
carry a quiet CardActions trigger (a ⋯ glyph at the card's top-right) that
reveals on card hover/focus and opens ONE dialog overlay: `role="dialog"`,
`aria-modal`, `aria-haspopup="dialog"` on the trigger, `aria-expanded`
tracking the open state. The overlay is portaled/fixed-position (never
clipped by the card's overflow), carries a scrim with click-away, traps focus
while open (a Tab loop), and returns focus to the trigger on close; the
trigger's open state persists while focus is inside the overlay
(`data-open`). On coarse pointers (`pointer: coarse`) the trigger SHALL be
persistently visible with a muted glyph and a hit target of at least 40px —
touch/TV need no pointer and no learned gesture. Escape SHALL back out of a
view to the menu, close everything from the menu, and be IGNORED while a
mutation is pending (an error never renders into an unmounted view). The
overlay hosts views — menu → rename | identify | refresh — as local state,
never URL state: a route change discards it, and an awaited mid-flight
mutation completes with its result simply not shown. A successful mutation
closes its view via the awaited-mutation collapse; a canonical error renders
inline and the overlay stays open.

Item-card menu rows: Rename… (the rename view), Identify… and Refresh
metadata… (offered when the library's module block is present AND its parser
chain is non-empty — the gate signals module wiring, not authorization; today
every minted token is admin so the two coincide — and Identify is promoted to
the first row when the card is unidentified). The watched state is NOT a
menu row: the card's WatchedToggle ✓ owns it (see Watched element states) —
the ✓ rides the card's meta row, no longer the top-right corner — and the
manual `position=duration` mark path is retired.

Series-card menu rows: Identify… (the three-step series identify overlay,
offered under the same module-wired gate as the item rows — the row is
absent when the module block is missing or its chain empty), Rename… (curing
a polluted composed name on every episode at once through read-time
recomposition), and Refresh metadata… (the series id as the refresh row —
series rows live in the refresh row space).
The series card's lifecycle status pill and its "file" chip leave the chip
row; the backing fact re-lands as a menu footer ("File-backed series")
rendered only when the document's backing marker is `file`.

The rename view SHALL reuse the existing rename form semantics untouched —
the `useTitleOverride` mutations (retry:0, awaited-collapse, `role="alert"`
inline error, the same invalidation keys) with the closed-button branch
removed; the always-visible per-card rename affordance dies, and MovieCard's
`rename` prop slot dies with it.

#### Scenario: The menu opens with accessible state and closes through the shell

- **WHEN** the operator opens a card's menu, tabs through it, and closes it — by Escape and by a scrim click
- **THEN** the trigger carries `aria-haspopup="dialog"` with `aria-expanded` tracking the open state and the open state persists while focus is inside the portaled overlay, focus stays trapped while open, each close affordance works, and focus returns to the trigger on close
<!-- wf:probe id=f96cbb81e18b86b9 -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: The Escape matrix backs out of views and respects pending mutations

- **WHEN** the operator presses Escape inside an open view, then inside the menu, and once more while a mutation is pending
- **THEN** the first Escape returns to the menu, the second closes the overlay entirely, and the pending-mutation Escape is ignored — no error renders into an unmounted view
<!-- wf:probe id=8bf67e2f3056a1f9 -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Success closes via the awaited mutation; an error stays open

- **WHEN** the operator submits a rename that succeeds and, separately, one that answers a canonical error
- **THEN** the success collapses the overlay once the awaited mutation resolves — never via a flag that fires before the close — and the error renders inline with the overlay still open
<!-- wf:probe id=2f40c64b4dc63f01 -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Mark watched is gated on a known duration

- **WHEN** the manual watched path is sought in any item card's menu — the
  item's duration known or unknown
- **THEN** no Mark watched row exists at any duration: the retired
  `position=duration` gate no longer applies because the row is gone — the
  state route needs no duration and the card's WatchedToggle ✓ is the only
  manual path

#### Scenario: Series cards manage from the menu with the file-backed footer

- **WHEN** the operator opens a directory-backed series card's menu and a file-backed series card's menu
- **THEN** both cards carry no status pill and no "file" chip, both menus offer Identify, Rename, and Refresh metadata rows — the Identify row opening the series identify overlay, and the file-backed card's menu carries the "File-backed series" footer while the directory-backed card's carries none
<!-- wf:probe id=5f877a45c887f1cc -->
```bash
set -e
grep -q 'identify={seriesIdentifyGate' web/src/pages/collections/Collection.tsx
```
<!-- /wf:probe -->

#### Scenario: Coarse pointers see the menu without hover

- **WHEN** the collection surface renders on a coarse-pointer device (touch/TV)
- **THEN** the CardActions trigger is persistently visible with a muted glyph and a hit target of at least 40px, with no hover and no learned gesture required

### Requirement: Identify view (item parser attachment)

Opening the Identify view SHALL fetch `GET /items/{id}` first — MANDATORY,
because `extra_parsers` (the item's attached parser ids) is populated only by
the detail endpoint; computing attachable from list rows would show attached
parsers as attachable and a full-replacement PUT would silently drop existing
attachments. The view SHALL offer as attachable exactly the library module's
declared parsers minus the item's `extra_parsers` (an absent field → empty),
show the attached chain from the page-level library module block, and offer
up/down reorder (keyboard-native; drag is a later refinement). Saving SHALL
`PUT /api/v1/items/{id}/parsers` with the complete ordered parser-id list —
FULL replacement, and an empty list IS allowed on items (the never-clear
rejection is the library PATCH rule only); a 400 (unknown or mismatched
parser) renders inline and the overlay stays open. After a save the view
SHALL invalidate the item/episode reads and state the staleness honestly,
verbatim: "Enrichment runs in the background; the name updates when it lands.
A recently failed row waits out its cooldown before retrying." The Identify
and Refresh rows stay hidden — a designed empty state, never spinners —
whenever the module block is absent or its chain is empty.

#### Scenario: Identify opens with the detail fetch and computes attachable correctly

- **WHEN** the operator opens Identify on an item whose detail document carries `extra_parsers` of one attached parser while the module declares three, and on an item whose detail document carries no `extra_parsers` field
- **THEN** the view fetches `GET /api/v1/items/{id}` before rendering the parser list, the first item shows its parser attached and the other two as attachable, and the second item shows every declared parser as attachable

<!-- wf:probe id=dc7b05e9ebc81327 -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Tapping an add chip appends the parser to the draft

- **WHEN** the operator taps an attachable parser's add chip in the Identify view, and separately removes a parser from the draft
- **THEN** the tapped parser joins the draft at the end and its add chip disappears, and removing a parser returns it to the attachable chips

<!-- wf:probe id=84a36128157ac9fd -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Identify save sends the full ordered replacement and handles errors inline

- **WHEN** the operator reorders the parsers and saves, and separately empties the list and saves
- **THEN** the SPA PUTs `/api/v1/items/{id}/parsers` with the complete ordered id list (an emptied list saves as empty — allowed on items), invalidates the episode reads, closes on success, renders a 400 inline with the overlay open, and shows the staleness copy verbatim

<!-- wf:probe id=8ab43daf57f1a8d9 -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Identify hides without a wired module chain

- **WHEN** the library's module block is absent or its parser chain is empty
- **THEN** the Identify and Refresh rows do not render for that library's cards — a designed empty state, never spinners

<!-- wf:probe id=5a37f0052f9f04b5 -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

### Requirement: Per-item metadata refresh

The Refresh view SHALL offer a dropdown of the module block's served
`refresh_sources` — the loaded, effectively-enabled title sources (one option
per entry; the endpoint requires exactly one `plugin_id` per invocation) — and
POST `/libraries/{id}/refresh` with `{plugin_id, row_ids: [id]}` — the item's
own row for an item card, the series id for a series card (series rows live in
the same refresh row space); the per-row call bypasses the whole-library 409
guard. An empty list SHALL render the view's empty state with explanatory copy
and a disabled trigger — no refreshable source, no kickoff. A 202 SHALL render
the response inline — the queued/stripped counts (the synchronous strip pass
makes them real) and, for a deferred row, the copy "kept its data — try again
shortly" (the row is busy). A 409 SHALL render "A refresh is already running"
inline. Canonical errors surface inline without auto-retry.

#### Scenario: Refresh posts one parser per invocation and renders the counts inline

- **WHEN** the operator picks a refresh source in the view's dropdown and triggers the refresh on one item row
- **THEN** the SPA POSTs `/libraries/{id}/refresh` with that `plugin_id` and `row_ids` of exactly the one id, and the 202 body renders inline including the deferred copy when the row was deferred

<!-- wf:probe id=d9b16926fa78011a -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: A running whole-library refresh says so

- **WHEN** the refresh answers 409 `refresh_in_flight`
- **THEN** the view renders "A refresh is already running" inline without auto-retry

<!-- wf:probe id=4237edd856cd7c71 -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

### Requirement: Library Manage overlay

The collection header SHALL carry a quiet gear trigger (hover/focus reveal,
keyboard-reachable) opening ONE wide Manage overlay rendered through the
shared lifted dialog shell — portal + fixed positioning, scrim with
click-away, Escape, focus-return, focus trap, `aria-modal` — with a width
variant and a scrollable sheet. The overlay renders five sections — Rescan,
Parser chain, Naming, Refresh metadata, Edit library — and each section is an
independent SAVE BOUNDARY: one request per section save, never one giant
PATCH (the library PATCH writes the row and the chain in two non-atomic store
calls).

- **Rescan**: `POST /libraries/{id}/scan` rendering
  `{discovered, persisted, warnings}` inline, warnings omitted when empty.
- **Parser chain**: the served-order chain from the module block; up/down
  reorder, add from the module's declared parsers, remove; a save PATCHes
  `parsers` and MUST NEVER submit an empty list (present-and-empty is a 400);
  hint copy "Order is enrichment priority".
- **Naming**: `naming_group_style` (one of `""`, `clean`, `raw`) and
  `naming_element_name` (groups exactly `{title}`, `{season}`, `{episode}`),
  PATCHed on save; a live preview composed CLIENT-side through a mirror that
  MUST match the Go composer byte-for-byte, pinned by golden-vector tests
  (including `{episode}` inside the title, 3-digit episodes rendered in full,
  an absent token rendering as empty, Cyrillic verbatim); the sample row is
  the library's first episode; copy "names re-compose on save, no rescan".
- **Refresh metadata**: a dropdown of the served `refresh_sources` (the
  loaded, effectively-enabled title sources — chain parsers and scanners never
  appear) fetching `GET /libraries/{id}/enrich/preview?plugin_id=` on
  selection with a loading line (the preview is per-plugin and slow — a
  whole-library computation on demand); the preview renders BEFORE the
  trigger; a module with no refreshable source renders the section's empty
  state with explanatory copy; a 409 renders "A refresh is already running";
  an unwired endpoint (503) renders the section disabled with explanatory
  copy.
- **Edit library**: the admin EditOverlay's form extracted and shared (name
  and description editable; type and root folder read-only) — the overlay
  stays open on error and closes on success.

Save/invalidation contract: the SPA's `UpdateLibraryRequest` type gains
`parsers`, `naming_group_style`, `naming_element_name` (the Go PATCH already
accepts them); a section save's success SHALL invalidate `["libraries"]` AND
`["library", id]` and re-read the module block from `GET /libraries/{id}` —
NEVER from the PATCH body (PATCH responses never carry the module block).
The module-block-absence gate signals module wiring, not authorization; a
write refusal surfaces through the existing canonical inline-error path.

#### Scenario: Manage opens as a lifted dialog with trapped focus

- **WHEN** the operator opens the Manage overlay from the collection header gear, tabs through it, and presses Escape
- **THEN** the overlay renders through the shared lifted shell (portal/fixed, scrim with click-away, `aria-modal`), focus stays trapped inside while open, Escape closes it, and focus returns to the gear

<!-- wf:probe id=9612bc09a5e48060 -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Each section saves alone and the chain never submits empty

- **WHEN** the operator saves the parser chain after removing a parser, and separately saves the naming section
- **THEN** each save PATCHes `/api/v1/libraries/{id}` with ONLY its own section's fields, the chain save is blocked from submitting an empty list, and a failed save leaves the overlay open with the canonical error inline

<!-- wf:probe id=df3543034eaa8b4a -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Save re-reads the chain from the server, never the PATCH body

- **WHEN** a section save succeeds
- **THEN** the SPA invalidates `["libraries"]` and `["library", id]` and the chain re-renders from the `GET /libraries/{id}` module block — never from the PATCH request body

<!-- wf:probe id=abf0ee6f018eba9f -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Naming preview mirrors the server composer

- **WHEN** the operator edits the naming fields and the live preview is compared against the golden vectors
- **THEN** the client-composed preview matches the Go composer byte-for-byte on every golden vector — `{episode}` inside the title, 3-digit episodes in full, an absent token rendering as empty, Cyrillic verbatim — with the sample row drawn from the library's first episode

<!-- wf:probe id=09fc44e9bf09620b -->
```bash
set -e
cd web && npx vitest run src/lib/naming.test.ts
```
<!-- /wf:probe -->

#### Scenario: Refresh metadata previews per plugin before triggering

- **WHEN** the operator picks a refresh source in the section's dropdown
- **THEN** the preview loads for that plugin with a loading line and renders before the trigger, a module without refreshable sources renders the section's empty state with explanatory copy, a 409 renders "A refresh is already running", and an unwired endpoint renders the section disabled with explanatory copy

<!-- wf:probe id=8731478ff8246028 -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Rescan reports inline in its section

- **WHEN** the operator triggers a rescan from the Manage overlay
- **THEN** the section renders `{discovered, persisted}` inline with warnings omitted when the list is empty

<!-- wf:probe id=ccad8133226714a8 -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

### Requirement: Embedded build carries the management UI

The committed embedded build (`internal/web/dist/`) SHALL be regenerated from
this change's `web/src` via the dev-time `make web-build` path and committed;
the OpenAPI contract files (`internal/web/api/openapi.{json,yaml}`) SHALL
come out unchanged (this change edits no route or annotation), and the Go
embed directive and the node-free Go build gate stay untouched.

#### Scenario: Committed dist is the fresh build of this change's SPA

- **WHEN** the committed dist bundle is compared against a fresh build of this change's `web/src` and the full Go gate runs
- **THEN** `dist/index.html` and hashed `assets/*.js` exist, the bundle carries the management-surface literals, the OpenAPI files list `/libraries/{id}/refresh` and `/items/{id}/parsers` unchanged, the full Go gate exits 0 node-free, and the committed tree stays clean after the fresh build — the committed dist IS the current build

<!-- wf:probe id=6e519fd6cc1c27e0 -->
```bash
set -e
test -f internal/web/dist/index.html
ls internal/web/dist/assets/*.js >/dev/null
grep -qrs "Not identified" internal/web/dist/assets
grep -qF '"/libraries/{id}/refresh":' internal/web/api/openapi.json
grep -qF '"/items/{id}/parsers":' internal/web/api/openapi.json
(cd web && npm run build >/dev/null 2>&1)
make build check test lint
test -z "$(git status --porcelain internal/web/dist)"
```
<!-- /wf:probe -->

### Requirement: Sources admin surface

The SPA SHALL offer a Sources admin surface beside the Collections panel:
one row per loaded plugin showing its display name, health chip, serial-chain
position, and per-module effective-enabled state, each togglable — a module
toggle PATCHes `/admin/sources/{plugin_id}` and a Collection-scope toggle
PUTs/DELETEs the library gate route. A toggle response's queued count SHALL
render inline ("re-enriching N items") and canonical errors SHALL surface
inline without auto-retry. The surface SHALL offer a composition preview that
POSTs the hypothetical gate vector and renders the before/after name pairs
symmetrically, marking `no_data` rows. The surface SHALL consume the served
`title_sources` presentation pairs for chain display — it MUST NOT resolve
gates client-side.

#### Scenario: Toggling a source surfaces the queued count and errors

- **WHEN** the operator disables a source module-wide, re-enables it, and separately a toggle is refused by the server
- **THEN** the disable renders its queued count of 0 without a wake notice, the enable renders its queued count inline, and the refused toggle surfaces the canonical error inline without auto-retry

<!-- wf:probe id=28499782454703ae -->
```bash
set -e
cd web && npx vitest run src/pages/admin/Sources.test.tsx && npx tsc --noEmit
```
<!-- /wf:probe -->

#### Scenario: Preview renders before and after symmetrically

- **WHEN** the operator requests a preview for a hypothetical disable from the Sources surface
- **THEN** the response renders each row's before and after names side by side with `no_data` rows marked, and the surface sends no gate write in doing so

<!-- wf:probe id=68706750c7ddedd3 -->
```bash
set -e
cd web && npx vitest run src/pages/admin/Sources.test.tsx && npx tsc --noEmit
```
<!-- /wf:probe -->

### Requirement: The Go gate runs node-free

The Go gate SHALL stay green node-free: committed artifacts embedded, no
node/npm/swag step in the gate; `make web-build` SHALL stay dev-time (OpenAPI
and web dist regenerate at LANDING, never in a probe).

#### Scenario: The change's full Go gate stays green

- **WHEN** the change's Go gate runs from the repo root — `make build check test lint`
- **THEN** it exits 0 node-free

<!-- wf:probe id=ebd254ceacffd32c -->
```bash
make build check test lint
```
<!-- /wf:probe -->

### Requirement: Plugins admin surface

The SPA SHALL offer a Plugins admin surface beside Collections and Sources
(route `/admin/plugins`, reachable from the sidebar and from the admin pages'
tab row): one row per loaded plugin with its display name and description,
capability chips, state chips — the served health state rendered working for
`serving`, errored for `failed`/`not_serving` with the served message inline,
the served word otherwise, plus a disabled chip per module whose served
effective verdict mutes the plugin — and its config bindings rendered
read-only (module, kind, priority, enabled, auth mode, display fields,
options JSON verbatim). Each metadata binding whose served `required_secrets`
verdicts carry at least one secret without a provided value SHALL render an
operator-visible «Требует настройки» badge; bindings whose verdicts all
resolve, and bindings carrying no verdicts (no declarations — scanner rows
never carry the field), SHALL render no badge. Each METADATA binding's
options SHALL render as words through a small known-key presentation
vocabulary (recognized keys labeled, served values verbatim, string-valued
entries only), with every key outside the vocabulary — and every scanner
binding's options — staying behind the existing raw-JSON disclosure — the
surface still interprets no config semantics. Per
metadata binding the surface SHALL offer an options editor per the Binding
options editor requirement — the surface's ONLY write affordance. Per plugin
the surface SHALL offer a last-logs view fetching
`GET /admin/plugins/{plugin_id}/logs` on demand and rendering the bounded
tail oldest-first. The surface consumes the SERVED verdicts and never
resolves gates client-side; it writes nothing outside the binding options
editor; canonical errors surface inline without auto-retry.

#### Scenario: The surface renders state and config per plugin

- **WHEN** the operator opens `/admin/plugins` with the aggregate answering,
  one metadata binding serving `required_secrets` with an unprovided secret
  and ordinary option keys alongside
- **THEN** each loaded plugin renders its name, state chips (the served
  health state; a disabled chip per served module verdict muting it),
  capability chips, that binding renders the «Требует настройки» badge and
  its known options as words with the served values verbatim (unknown keys
  behind the raw disclosure), and the page issues no write outside the
  binding options editor

#### Scenario: The needs-config badge reads the served per-binding verdicts

- **WHEN** one metadata binding of a plugin bound by two modules reads
  `required_secrets` with a provided false while the other module's binding
  reads the same secret provided true
- **THEN** the first binding renders the badge and the second renders none —
  the per-binding verdicts are the visible state, never a plugin-level
  verdict

#### Scenario: Last logs render on demand

- **WHEN** the operator opens a plugin's last-logs view and the endpoint
  answers with the plugin's captured tail
- **THEN** the lines render oldest-first inline and a canonical error
  renders inline without auto-retry

### Requirement: Series identify overlay

The series card's Identify… row SHALL open ONE overlay with three steps:
search (the input pre-filled from the current display name), candidates (the
source's served order rendered verbatim), and confirm (stating plainly what
replaces what). The search step SHALL show the current match for
orientation — the served metadata identity (title, kind, year, score) when
the served about block carries them, the honest none-state when the row
carries no match. A search in flight SHALL render as a quiet text line,
never a spinner. Zero candidates SHALL render the honest empty state
suggesting the original title or the source id. A failed search SHALL
render the canonical inline error with retry disabled, the overlay staying
open. The candidates step SHALL offer a source picker built from the served
`refresh_sources` bindings when more than one is served, defaulting to the
first. The confirm step SHALL name the picked title and state that
description, genres, and facts re-pull from the source while the display
name stays. Confirm SHALL `PUT /api/v1/series/{id}/identify` with the picked
`{source_id, external_id}`, invalidate the series reads on the 202, state
the background-refresh staleness honestly, and collapse via the
awaited-mutation idiom; a canonical error renders inline with the overlay
open. The overlay SHALL obey the CardActions shell idioms (the Escape
matrix, awaited collapse, inline errors). A candidate's poster SHALL render
from the served URL when the source carries one and be honestly absent when
it does not.

#### Scenario: Search opens pre-filled with the current match for orientation

- **WHEN** the operator opens the series identify overlay on a series whose
display name is "Aria" and whose served metadata names «Проснись, Ария!»
- **THEN** the search input is pre-filled with "Aria" and the current-match
line names the served match with its kind, year, and score
<!-- wf:probe id=4f17167b11654553 -->
```bash
set -e
test -f web/src/components/manage/IdentifySeries.tsx
grep -q 'data-testid="identify-search-input"' web/src/components/manage/IdentifySeries.tsx
grep -q 'data-testid="identify-current-match"' web/src/components/manage/IdentifySeries.tsx
```
<!-- /wf:probe -->

#### Scenario: Candidates render the served order verbatim

- **WHEN** the search answers three candidates carrying titles, years,
kinds, episode counts, and posters
- **THEN** the list renders them in the served order with the served fields,
the optional poster rendering from its served URL when present, and no
client-side re-scoring or re-sorting exists in the component
<!-- wf:probe id=696a6aa22b39159b -->
```bash
set -e
grep -q 'data-testid="identify-candidate"' web/src/components/manage/IdentifySeries.tsx
if grep -qE '\.sort\(' web/src/components/manage/IdentifySeries.tsx; then exit 1; fi
```
<!-- /wf:probe -->

#### Scenario: The search states render honestly

- **WHEN** the search is in flight, answers zero candidates, and separately
fails
- **THEN** the in-flight state is a quiet text line (no spinner), zero
candidates render the suggest-original-title-or-source-id empty state, and
the failure renders the canonical inline error with retry disabled while
the overlay stays open
<!-- wf:probe id=7081cde90fb10bf5 -->
```bash
set -e
grep -q 'data-testid="identify-searching"' web/src/components/manage/IdentifySeries.tsx
grep -q 'data-testid="identify-empty"' web/src/components/manage/IdentifySeries.tsx
grep -q 'data-testid="identify-error"' web/src/components/manage/IdentifySeries.tsx
```
<!-- /wf:probe -->

#### Scenario: Confirm states the replacement plainly and PUTs the override

- **WHEN** the operator picks a candidate and confirms the replacement
- **THEN** the confirm step names the picked title and states that
description, genres, and facts re-pull while the display name stays, the SPA
PUTs `/api/v1/series/{id}/identify` with the picked source_id and
external_id, and the 202 invalidates the series reads with the staleness
copy
<!-- wf:probe id=1bdd78db58439891 -->
```bash
set -e
grep -q '/identify' web/src/lib/api.ts
grep -q 'data-testid="identify-confirm"' web/src/components/manage/IdentifySeries.tsx
```
<!-- /wf:probe -->

#### Scenario: The row gates on the wired chain

- **WHEN** a library's module block is absent or its chain is empty
- **THEN** the series card's menu offers no Identify… row — the designed
empty state, never spinners
<!-- wf:probe id=bb7791e40f40101e -->
```bash
set -e
grep -q 'identify={seriesIdentifyGate' web/src/pages/collections/Collection.tsx
```
<!-- /wf:probe -->

### Requirement: Poster art rendering through the binary

The SPA SHALL render poster artwork from the served document's `artwork` field only — it SHALL never read `sources.*.poster` and SHALL issue zero external image requests on library surfaces. A `PosterFrame` component SHALL show the art through the authenticated art-object byte channel (object-URL `<img>`, the existing media-fetch idiom) when `artwork` resolves, and otherwise SHALL render the deterministic generated fallback: a pure function of the display name hashing to two pastel HSL stops with the first grapheme as the initial (Cyrillic verbatim) — never today's blank span, never a broken-image glyph, never a known missing-art placeholder asset. The three surfaces SHALL adopt it: collection series cards (the `scard-poster` slot), the series-flow header poster beside the About panel (the header never collapsing), and the item page's identity-column lead image (`item.artwork` when served, else the existing frame-grab hero fallback; the player's poster behavior untouched). A module-scope LRU of object URLs (~64 entries) SHALL own revocation (on eviction and URL change) so grid remounts consult the cache instead of re-fetching. The art byte channel SHALL route a 401 through the app's single session-rotation sequence (the shared `handle401` path — the sole 401 authority) and SHALL NOT additionally mask it as the generated fallback: once rotation owns the session, an art surface keeps its current state; every other failure (404 serve miss, network, abort) keeps the generated fallback.

#### Scenario: Real art renders through the binary, absence renders the fallback
- **WHEN** the collection grid renders a series whose document carries `artwork` and a series whose document omits it
- **THEN** the first card shows the poster bytes fetched through the authenticated art-object channel, and the second shows the generated fallback card derived from its display name — same name, same gradient, no broken-image state

#### Scenario: Grid remount does not re-fetch art
- **WHEN** the operator navigates away from the collection grid and remounts it
- **THEN** the art objects come from the module-scope LRU and the network carries no additional art-object requests beyond the first load

#### Scenario: Item page lead image prefers served artwork
- **WHEN** an item page renders for an item whose served document carries `artwork` and for one that omits it but carries the frame-grabber thumb fact
- **THEN** the first renders the served artwork as the identity-column lead image, and the second falls back to the existing hero thumb — the player's poster behavior unchanged in both

#### Scenario: Art 401 rotates instead of masking
- **WHEN** an art-object fetch answers 401 (the stored token no longer authenticates)
- **THEN** the app's 401 rotation fires exactly as every other channel (credentials cleared, credential-aware redirect), and the art hook does not write the generated fallback over the surface — a previously rendered poster stays until the rotation lands; a non-401 failure still renders the generated fallback

### Requirement: Poster management overlay

The SPA SHALL offer a poster management overlay («Постер…») entered from the series card's CardActions menu and the item page's ⋯ menu, in the existing dialog-shell idiom (scrim, focus trap, escape matrix, awaited-mutation collapse, inline canonical errors with the overlay staying open). The overlay SHALL list one candidate card per served candidate (namespace poster, uploaded «user», item «thumb»), the active selection marked «Текущий» and the rest offering «Сделать главным»; staged candidates SHALL render their served proxy URLs while unstaged candidates render the raw remote URL hotlinked only inside this admin-only overlay (lazy load, hidden on error — the contractual exception to the zero-external-requests rule). Selecting a candidate SHALL PUT the selection and re-poll the candidates read until `current` flips, during which browse surfaces keep the previous artwork (no flash); the provenance footer SHALL read the served document's `_provenance.poster`. When the candidates envelope carries `reason: "no_upstream_art"`, the empty state SHALL render «У источника нет постера» — field-driven off the served reason, never inferred from a source literal; any other empty envelope keeps the generic no-posters line. The overlay SHALL offer an upload path (drag-and-drop + file picker with a client-side pre-check mirroring the server guard for fast feedback — the server stays authoritative), an in-flight quiet line, and «Сбросить к источнику» (DELETE, resetting to the chain).

#### Scenario: Single-source series shows current and reset
- **WHEN** the overlay opens on a series whose only candidate is the served chain poster and no override is pinned
- **THEN** that candidate is marked «Текущий», «Сбросить к источнику» is the only action, and activating it answers success without error while composition stays on the chain value

#### Scenario: Rejected upload keeps the overlay open with an inline error
- **WHEN** the operator drops a file that fails the pre-check, or the server rejects an upload with a canonical error
- **THEN** the overlay renders the inline error line without closing, and no candidate or selection state changes

#### Scenario: Select polls until current flips without flashing browse
- **WHEN** the operator activates «Сделать главным» on an unstaged candidate
- **THEN** the selection is PUT, the overlay polls the candidates read until `current` marks the new selection, and the grid card keeps showing the previous artwork until the flip completes

#### Scenario: Upstream-no-art state renders the served reason
- **WHEN** the overlay opens on a series whose candidates envelope carries `reason: "no_upstream_art"`
- **THEN** the empty state reads «У источника нет постера» and the upload path remains available, while an envelope without the reason keeps the generic no-posters line

### Requirement: Watch-view info column

The episode watch view SHALL compose the playing surface left and a watch info column right, and the info column SHALL carry, in order: the episode heading (the SxxEyy eyebrow with the served episode `title` beside or above it), the «Серия» block (the served episode `description`), the «В ролях» row (the served `cast[]` entries), and the About panel as standing context. Every block SHALL read the served convention projection on the item and series documents — the heading title from the episode block's `title`, the «Серия» block from the episode block's `description`, the «В ролях» row from `cast[]` {name, role?, photo_url?} — however many namespaces the projection carries. A block whose field is absent SHALL render nothing (no block, never a placeholder); the column SHALL NOT fabricate a value and SHALL NOT hard-code a source.

#### Scenario: Episode heading renders from the served episode block

- **WHEN** an episode's served projection carries an episode block with a `title`
- **THEN** the info column renders the SxxEyy eyebrow with the served title, and composes no title of its own

#### Scenario: Description absence leaves no block

- **WHEN** the served episode block carries no `description`
- **THEN** the column renders no «Серия» block — not a placeholder, not an empty frame

#### Scenario: Cast row renders served entries verbatim

- **WHEN** the projection carries cast entries
- **THEN** each entry renders its name, its optional role when present, and an image only when its `photo_url` is present

#### Scenario: Cast absence leaves no row

- **WHEN** the projection carries no cast entries
- **THEN** the column renders no «В ролях» row

#### Scenario: About panel stands as context

- **WHEN** the view resolves the About source (the episode's series row's served about block, else the item's own)
- **THEN** the About panel renders in the info column as the standing context

### Requirement: Skip intro/credits chip

While the playhead is inside a served section classified as an intro or
credits range — a served section (`kind` `chapter` or `marker`) carrying
start and end whose served `title` classifies it — the player SHALL render
a soft chip over the video's bottom-right corner: «Пропустить вступление»
for an intro range, «Пропустить титры» for a credits range. The chip SHALL
present across a windowed lookup — from ten seconds before a range's start
through its end — and SHALL stay fully visible and activatable for the
whole in-range stay: no in-range timeout, no in-range fade, and never a
state in which the chip is invisible or non-interactive while the playhead
remains inside the range. When the playhead leaves the range the chip
SHALL unmount behind a short exit fade, and the exiting chip SHALL accept
no activation. A section whose title classifies as neither, a section
without an end, or the absence of sections SHALL render no chip — the SPA
never fabricates a skip range; a marker-kind section qualifies only
because the server projects it with a lexicon title, never because the
client invented a range. Activating the chip — from inside the range or
from the pre-roll window — SHALL seek past the section's end with a
standard media seek, and the activation SHALL be guarded one-shot: when
the seek lands back inside the same range within a short guard window and
no user-initiated seek intervened, the player SHALL re-seek past the end
exactly once — never looping, never fighting a user seek.

#### Scenario: Chip appears inside the intro range

- **WHEN** playback passes into a chapter section whose title classifies as an intro
- **THEN** the chip «Пропустить вступление» renders over the video's bottom-right corner

#### Scenario: Activation seeks past the section end

- **WHEN** the chip is activated
- **THEN** the media seeks to the classified section's end using a standard media seek

#### Scenario: Chip fades and returns on seek

- **WHEN** the playhead leaves the classified range
- **THEN** the chip unmounts behind a short exit fade and the exiting chip accepts no clicks; and when a later seek lands inside the range again, the chip returns immediately — fully visible, nothing to re-arm

#### Scenario: Chip presents in the pre-roll window

- **WHEN** playback sits inside the ten-second window before a classified range's start
- **THEN** the chip renders with that range's copy — and activating it seeks past the range's end exactly as an in-range activation does

#### Scenario: Before the pre-roll window renders no chip

- **WHEN** playback sits earlier than ten seconds before the nearest classified range's start
- **THEN** no chip renders

#### Scenario: Chip holds for the whole in-range stay

- **WHEN** the playhead stays inside a classified range well past four seconds
- **THEN** the chip is still fully visible and a click at that moment still seeks past the range's end — no timeout, no fade, nothing to re-arm

#### Scenario: Seek within the range never hides the chip

- **WHEN** the chip has been visible for over four seconds and a seek lands within the same range
- **THEN** the chip stays visible and clickable — no fade state exists to re-arm

#### Scenario: Unclassified chapter renders no chip

- **WHEN** a chapter section's title classifies as neither intro nor credits
- **THEN** no chip renders while playback is inside that range

#### Scenario: Marker section drives the chip like a chapter

- **WHEN** playback passes into a marker-kind section whose served title classifies as credits
- **THEN** the chip «Пропустить титры» renders, and activating it seeks past the section's end — identical behavior to a chapter-kind credits range

#### Scenario: Landing back inside the range re-seeks once

- **WHEN** activation seeks past the section's end and the player's next playhead readout still sits inside the same range with no user seek in between
- **THEN** the player re-seeks past the end exactly once, and a readout still inside the range after that triggers nothing further

#### Scenario: User seek cancels the landing guard

- **WHEN** the landing guard is armed and a user-initiated seek happens within the guard window
- **THEN** the player performs no re-seek — the guard never fights the user

### Requirement: Auto-next card with served countdown

On the `ended` edge of an episode the watch view SHALL render the «Следующая серия» card naming the next episode — the series' served display title, the SxxEyy label, and the next episode's served `title` when present — with [Смотреть] and [Отмена]. The next-episode pick SHALL come from the pure next-up derivation core (the Home derivation's moved home). The countdown duration SHALL come from the served watch defaults shape (`auto_next_countdown_seconds`) — never a client-baked value; when the shape is unavailable the card SHALL render without a countdown and SHALL NOT autoplay. Reaching zero SHALL navigate into the next episode. [Отмена] SHALL stop the countdown and suppress the card for the rest of the browsing session. A film (an item with no parseable episode facts) SHALL never render the card.

#### Scenario: Ended episode renders the card

- **WHEN** an episode ends and the series' episode list resolves a next episode
- **THEN** the card renders the series title, the SxxEyy label and the served next-episode title with [Смотреть] and [Отмена]

#### Scenario: Countdown runs on the served value

- **WHEN** the card renders and the watch defaults shape answers `auto_next_countdown_seconds` N
- **THEN** the countdown shows N seconds and navigates into the next episode at zero

#### Scenario: Served shape unavailable means no autoplay

- **WHEN** the watch defaults request has not answered or failed when the card renders
- **THEN** the card renders without a countdown and never starts the next episode by itself

#### Scenario: Cancel persists for the session

- **WHEN** the operator presses [Отмена] and a later episode in the same browsing session ends
- **THEN** no auto-next card renders for that later episode (the durable per-user opt-out arrives with Layer 6)

#### Scenario: Films never auto-next

- **WHEN** a film — an item with no parseable episode facts — ends
- **THEN** no auto-next card renders

### Requirement: Player keyboard control and legend

The watch view SHALL answer the keyboard map: Space toggles play/pause; ←/→ step the playhead ∓/±10 seconds; ↑/↓ step the volume; F toggles fullscreen; N/P navigate to the next/previous episode item of the series when the series' episode list resolves an adjacent item; 0-9 seek to the matching tenth of the media. The map SHALL ignore keystrokes while a form field or contenteditable element owns focus. A legend row under the player SHALL render on fine-pointer (desktop) surfaces and SHALL be hidden on coarse-pointer (touch) surfaces.

#### Scenario: Transport keys act on the player

- **WHEN** the operator presses Space, ←, →, ↑, ↓ or F while focus sits outside form fields
- **THEN** the media toggles playback, steps ±10 seconds, steps volume, or toggles fullscreen accordingly

#### Scenario: N and P step through the series

- **WHEN** the operator presses N (or P) on an episode whose series' episode list resolves the adjacent item
- **THEN** the view navigates to that next (or previous) episode item

#### Scenario: Digits seek by tenths

- **WHEN** the operator presses a digit key 0–9
- **THEN** the media seeks to the matching tenth of its duration

#### Scenario: Legend is desktop-only

- **WHEN** the watch view renders on a coarse-pointer (touch) surface
- **THEN** the keyboard legend row under the player is not rendered

### Requirement: Watch defaults endpoint

The binary SHALL serve `GET /api/v1/watch-defaults` on the authenticated v1 group returning `{ "auto_next_countdown_seconds": <integer> }`. The value SHALL be the `MELLIFERA_AUTO_NEXT_COUNTDOWN_SECONDS` environment value when set and integral, else the default 10; a malformed value SHALL fall back to the default with a logged warning (the established env-knob pattern). The handler SHALL be pure delegation — the composition root reads the environment and wires the value; the handler serves exactly what it is given.

#### Scenario: Default without the environment knob

- **WHEN** the endpoint is requested with `MELLIFERA_AUTO_NEXT_COUNTDOWN_SECONDS` unset
- **THEN** the response body carries `auto_next_countdown_seconds` 10

#### Scenario: Environment override serves through

- **WHEN** `MELLIFERA_AUTO_NEXT_COUNTDOWN_SECONDS` is set to an integer
- **THEN** the response carries that integer verbatim

#### Scenario: Malformed value falls back

- **WHEN** `MELLIFERA_AUTO_NEXT_COUNTDOWN_SECONDS` is set to a non-integer value
- **THEN** the response carries the default 10 and a warning is logged

### Requirement: Embedded build carries the watch-flow surface

The committed embedded SPA dist and the committed OpenAPI documents SHALL be regenerated inside this change — the swag annotations of the new endpoint into `internal/web/api`, the vite build into `internal/web/dist` — via the `make web-build` path, and the result SHALL be reproducible: a fresh rebuild over the committed sources leaves `git diff` clean on both trees, and `go build ./...` succeeds with the embedded result.

#### Scenario: Regeneration is reproducible

- **WHEN** the committed sources are rebuilt through the make web-build path
- **THEN** `git diff` on internal/web/dist and internal/web/api is clean and `go build ./...` succeeds

### Requirement: Height-aware poster rows
The serial collection poster grid SHALL size its grid TRACKS from the viewport HEIGHT (a CSS calc over 100vh) so the active tier's rows plus the page header fit within 100vh, while the 2:3 poster ratio is preserved and every card fills its track (no per-card clamp inside a wider track).

#### Scenario: Tall viewport keeps two rows visible
- **WHEN** the collection page renders at a viewport height of at least 662 CSS px (where the two-row budget meets the 120px card floor)
- **THEN** track width follows the two-row budget — two full rows plus the header fit within 100vh

#### Scenario: Short viewport keeps one full row visible
- **WHEN** the viewport is shorter than 662 CSS px but at least 422 CSS px (e.g. the 633px-tall laptop window where the floor-bound clamp was reported)
- **THEN** the grid drops to the one-row tier: track width follows the one-row budget, so one full row plus the header fits and cards keep real width (≈261px at 633px) instead of collapsing to the 120px floor

#### Scenario: Degenerate viewport floors the track
- **WHEN** the viewport is shorter than 422 CSS px, so even the one-row budget falls under the floor
- **THEN** tracks floor at 120px — the documented degradation; the grid never collapses to zero

#### Scenario: Cards fill their tracks
- **WHEN** the height-aware track sizing applies at any tier
- **THEN** each card's width equals its track width (no dead space beside a clamped card), posters keep the 2:3 aspect ratio, and narrow containers (phones) still lay out two columns via the half-container track cap

#### Scenario: Tall viewport leaves the grid unconstrained
- **WHEN** the viewport is tall enough that the height bound exceeds the natural column width
- **THEN** the grid renders at its natural column widths (the budget never widens a card)

### Requirement: Single browse content cap
The Home and collection pages SHALL share one browse content cap (max-w-6xl); the item detail page SHALL keep its own reading cap (max-w-5xl) as the declared exception.

#### Scenario: Home and collection share the browse cap
- **WHEN** the Home page and a collection page render at a wide viewport
- **THEN** both constrain their content to the same 6xl (1152px) browse cap

#### Scenario: Detail keeps the reading cap
- **WHEN** an item detail page renders
- **THEN** its content cap stays max-w-5xl (the declared exception, not part of the browse-cap unification)

### Requirement: Card type floor
Card titles and photo tile footers SHALL render at 14px or larger everywhere.

#### Scenario: Series card titles meet the floor
- **WHEN** a series card renders its display title
- **THEN** the title renders at 14px (previously 12.5px)

#### Scenario: Photo tile footers meet the floor
- **WHEN** a photo tile renders its capture-date footer
- **THEN** the footer renders at 14px (previously 11px)

#### Scenario: Other micro-copy keeps its scale
- **WHEN** chips, sidebar links, or profile lines render
- **THEN** their existing font sizes are unchanged (the floor is scoped to card titles and photo tile footers)

### Requirement: Photo preview viewport cap
The item detail photo stage SHALL cap the preview image by the real chrome above it (calc(100vh - chrome)) so the image and the identity block below it never clip the viewport on desktop.

#### Scenario: Image and identity fit the viewport
- **WHEN** a photo page renders on the desktop viewport where the clip was measured (633 CSS px tall)
- **THEN** the image's bottom edge and the identity block below it stay within the viewport (the fixed 80vh overflow clip is gone)

#### Scenario: Degenerate chrome floors the stage
- **WHEN** the configured chrome approaches or exceeds the viewport height
- **THEN** the stage caps at a usable minimum height (320px) instead of collapsing toward zero

#### Scenario: Video lane untouched
- **WHEN** a video item renders its watch lane
- **THEN** the player surface is unchanged (the cap applies to the photo stage only)

### Requirement: Pack-on-play wiring

When the playback descriptor of a video item answers mode `direct` with state
`preparing` and `state_reason` `non_native_container`, the item page SHALL
fire the play verb `POST /play` with `{retry:false}` ONCE per preparing
descriptor instance (a mutation keyed on the descriptor — never per poll
tick), and SHALL NOT hand the descriptor's play URL to the player while the
preparing state stands: the preparing state renders an explicit "Preparing…"
surface in the player's place instead of attaching the raw original to the
media element. The page SHALL refetch the descriptor on a short interval
until the state leaves `preparing`: mode `hls` mounts the ordinary packaged
player, state `failed` hands over to the existing retry affordance, and a
bounded poll window without progress SHALL render an honest still-preparing
stall state — the poll stops, the page stays explorable, and the stall is
beaconed. An `unsupported` state SHALL render the honest not-playable banner
carrying the `state_reason`'s meaning — never a player attach, never a
spinner. The play POST's canonical error surfaces inline without auto-retry.

The page SHALL read the play POST's `queued` answer instead of ignoring it:
when the POST answers `queued:false` for a preparing descriptor — the server
deferred the enqueue under honest backpressure — the page SHALL render the
not-queued preparing state, a variant of the preparing surface that names
the deferral (the packaged version was not queued — the build queue is
busy) and carries a retry control that re-fires `POST /play {retry:false}`;
it SHALL NOT render the "the page updates itself" promise for a pack that
was never enqueued, and SHALL NOT poll as though a build were in flight.
`queued:true` keeps the bounded poll and the stall state exactly as before;
a successful re-queue from the retry control hands back to that poll.

#### Scenario: Preparing descriptor fires pack-on-play once and shows Preparing

- **WHEN** the item page opens on a video item whose descriptor answers mode `direct`, state `preparing`, `state_reason` `non_native_container`
- **THEN** the page POSTs `/play` with `{retry:false}` exactly once for that descriptor instance, renders the "Preparing…" surface instead of attaching the play URL to the media element, and starts polling the descriptor

#### Scenario: A deferred enqueue renders the retryable not-queued state

- **WHEN** the preparing play POST answers `queued:false` — the server deferred the enqueue
- **THEN** the page renders the not-queued preparing state naming the deferral with a retry control, does not promise the auto-update, and does not poll as though a build were in flight; activating the retry control re-fires `POST /play {retry:false}` once per activation, and a `queued:true` answer hands back to the ordinary preparing poll

#### Scenario: Flip to hls mounts the player; flip to failed shows retry

- **WHEN** a polled descriptor refetch answers mode `hls`, and separately a polled refetch answers state `failed` on the same item
- **THEN** the first mounts the ordinary packaged player from the new descriptor, and the second hands over to the existing retry affordance wired to `POST /play {retry:true}`

#### Scenario: Unsupported renders the honest reason banner

- **WHEN** the item page opens on a video item whose descriptor answers state `unsupported` with a `state_reason`
- **THEN** the page renders the not-playable banner naming the reason's meaning — no player attach, no spinner, no polling

#### Scenario: Poll window exhausts into an honest stall

- **WHEN** the descriptor keeps answering `preparing` past the bounded poll window after a `queued:true` play (for example the packaging lane is busy)
- **THEN** the polling stops, the page renders the still-preparing stall state naming what to do next, and the stall is reported through the beacon — the page never spins forever and never pretends progress

### Requirement: Playback failure surfacing

The player SHALL surface decode and stream failures as distinct actionable
banners instead of a silent eternal spinner: in the direct lane, the media
element's error event SHALL render a banner naming the media error class
(aborted / network / decode / source-not-supported — source-not-supported is
the undecodable-container case); in the hls lane, a fatal hls.js error SHALL
render a banner carrying the error type, the error details, and the HTTP
status of the failing request when one is present. A banner SHALL clear when
the player re-attaches (a repack swaps the play_url path; a token re-mint
with the same path deliberately does NOT re-attach — the descriptor's
identity is state + the tokenless path, tv-playback-unblock D6 as amended)
and SHALL NOT interrupt progress reporting.

#### Scenario: Direct-lane decode failure renders a distinct banner

- **WHEN** the direct floor's original is attached and the media element raises its error event with the source-not-supported class (a container the browser cannot decode)
- **THEN** the player renders the source-not-supported banner instead of spinning silently, and progress reporting keeps working

#### Scenario: Fatal hls error renders type, details, and status

- **WHEN** an hls build's playback raises a fatal hls.js error whose data names the error type and details and, for a network-class error, the failing request's HTTP status
- **THEN** the player renders the fatal banner carrying the type, the details, and the HTTP status when present — distinct from the direct-lane banner's wording

### Requirement: Playback event beacon client

On the playback failure edges it already observes — a fatal hls error, a
direct-lane media-element error, and the preparing-state stall — the SPA
SHALL send one best-effort beacon to `POST /api/v1/playback-events` with
`{item_id, mode, phase, code, detail}` through the authenticated fetch
wrapper (`phase` `fatal` / `video-error` / `stalled` matching the edge; the
payload carries data only — no token or credential material ever). A dropped
or rejected beacon SHALL be swallowed: no retry, no auto-requeue, and no
user-visible error — the beacon is never load-bearing.

#### Scenario: Failure edges send the beacon best-effort

- **WHEN** a fatal hls error fires during packaged playback, a media-element error fires during direct playback, and the preparing poll window exhausts
- **THEN** each edge sends one beacon with the matching `phase` and the observed code/detail, and a failed or rate-limited beacon send is swallowed without surfacing anything to the operator

### Requirement: Embedded build carries the playback unblock surface

The committed embedded build (`internal/web/dist/`) SHALL be regenerated
from this change's `web/src` via the dev-time `make web-build` path and
committed, and the committed OpenAPI contract
(`internal/web/api/openapi.{json,yaml}`) SHALL list `/playback-events`;
the Go embed directive and the node-free Go build gate stay untouched.

#### Scenario: Committed dist and OpenAPI carry the beacon route

- **WHEN** the committed `internal/web/dist` bundle and the OpenAPI contract are inspected
- **THEN** `dist/index.html` and hashed `assets/*.js` exist, the bundle carries the pack-on-play/beacon literals from this build, both OpenAPI files list `/playback-events`, and the committed tree stays clean after a fresh build — the committed dist IS the current build

### Requirement: Embedded build carries the capability-gate surface

The committed embedded build (`internal/web/dist/`) SHALL be regenerated
from this change's `web/src` via the dev-time `make web-build` path and
committed; the regenerated OpenAPI contract
(`internal/web/api/openapi.{json,yaml}`) SHALL list the playback
descriptor's `codecs` field; the Go embed directive and the node-free Go
build gate stay untouched.

#### Scenario: Committed dist is the fresh build of this change's SPA

- **WHEN** the committed `internal/web/dist` bundle is compared against a fresh build of this change's `web/src`
- **THEN** `dist/index.html` and hashed `assets/*.js` exist, the bundle carries the pre-mount capability probe, both OpenAPI files list the descriptor's `codecs` field, and the committed tree stays clean after a fresh `npm run build` — the committed dist IS the current build

### Requirement: Client relay loop

The authenticated SPA SHALL run a background relay worker: poll
`POST /api/v1/relay/claim` on a ~15 s interval with idle backoff (a longer
interval between consecutive empty polls), execute a claimed descriptor's
request verbatim — the served method, URL, and headers are never modified;
`timeout_seconds` aborts the attempt; redirects follow (parity with the
server's client); `min_interval_ms` paces between executions best-effort — and
POST the outcome to `POST /api/v1/relay/{id}/result` (the response body
base64-encoded when the descriptor is `binary_safe`). A `401` SHALL stop the
loop (the existing credential-clearing path owns the redirect); unmount SHALL
stop the loop; unauthenticated routes SHALL never start it. The worker SHALL
run concurrently with any pending user action — an in-flight identify search
is never blocked by it.

#### Scenario: The loop claims, executes, and posts

- **WHEN** the relay worker's claim returns a descriptor with a GET url, two
  headers, a `timeout_seconds`, and `binary_safe` set
- **THEN** the worker fetches exactly that request (method, url, headers
  verbatim, aborted at the timeout), and POSTs the outcome to the result
  route with the body base64-encoded

#### Scenario: A 401 stops the loop

- **WHEN** a claim poll answers 401 (a revoked credential)
- **THEN** the worker stops polling for good, and the SPA follows its
  existing 401 path back to the credential entry

#### Scenario: Empty polls back off

- **WHEN** consecutive claims answer 204 (nothing to do)
- **THEN** the polling interval lengthens (idle backoff) and returns to the
  ~15 s cadence once work appears again

### Requirement: Embedded build carries the relay surface

The committed embedded SPA dist and the committed OpenAPI documents SHALL be
regenerated inside this change — the swag annotations of the two relay routes
into `internal/web/api`, the vite build into `internal/web/dist` — via the
`make web-build` path, and the result SHALL be reproducible: a fresh rebuild
over the committed sources leaves `git diff` clean on both trees, and
`go build ./...` succeeds with the embedded result.

#### Scenario: Regeneration is reproducible

- **WHEN** the committed sources are rebuilt through the make web-build path
- **THEN** `git diff` on internal/web/dist and internal/web/api is clean and
  `go build ./...` succeeds

### Requirement: Plugin failures column and drill-down

The admin Plugins page SHALL render a «Ошибки» column reading the served
per-plugin `failures` count verbatim — `0` rendered muted with no link, any
positive count a click-through to the plugin's failures page. The failures
page (mounted at `/admin/plugins/:pluginId/failures`) SHALL render the
server-limited window for that plugin — the served rows verbatim — with
«Показать ещё» load-more advancing the offset, the honest empty state
«Ошибок нет» (an empty ledger is normal, not an error), canonical errors
inline, `retry: 0`, and Russian operator copy — consuming only the aggregate
and `GET /api/v1/enrich/failures`.

#### Scenario: The column reads the served count verbatim

- **WHEN** the plugins aggregate serves `failures: 3` for one plugin and
  `failures: 0` for another
- **THEN** the Plugins page shows «3» as a click-through to that plugin's
  failures page and «0» muted with no link

#### Scenario: The drill-down renders the served window with an honest empty state

- **WHEN** the failures page opens for a plugin whose scoped listing serves
  a full 50-row window, and for a plugin with no stored rows
- **THEN** the first renders those served rows with «Показать ещё»
  available, and the second renders «Ошибок нет» as a normal state — no
  error banner

### Requirement: Continue and Next up consume served scores

The served-scores rule SHALL hold on the surfaces that keep client
derivations. The watch page's Next up derivation SHALL order its entries by
the served `rec_score` of the series' progress rows, ties by recency,
through its `nextEpisodeAfter` derivation — the SPA SHALL NOT re-implement
the score model on any surface. Collection grids SHALL remain served-order
renderers (recommendation order by default) with no new affordances, no
score chips, and no sort toggles in v1. The home surface is superseded by
`GET /api/v1/home`: its Continue rail SHALL render the single `/home`
response (the single-request home contract above) instead of the served
`GET /progress` order — the `/progress`-ordering clause no longer applies
to the home surface.

#### Scenario: Continue follows the served order

- **WHEN** the home response carries continue rows whose served order
  differs from recency order
- **THEN** the Continue rail renders the served `/home` order and performs
  no client-side re-sorting — the score model stays server-side

#### Scenario: Next up orders by served score

- **WHEN** two started series hold next-up episodes and their progress rows
  carry different rec_scores
- **THEN** the watch page's nextEpisodeAfter derivation lists the
  higher-scored series' episode first, ties falling to recency, with no
  client-side scoring

#### Scenario: Grids change nothing client-side

- **WHEN** a collection grid renders against the reordered series listing
- **THEN** the component code is unchanged from today (it already renders
  served order) and no score value appears on any card

#### Scenario: Home renders the /home response, not the progress listing

- **WHEN** the home surface mounts with started series
- **THEN** the Continue rail renders the single `GET /api/v1/home` response
  per the single-request home contract and no `/progress` fetch backs the
  home rail

### Requirement: Watched element states

Every browsable element SHALL render a tri-state watch presentation derived
ONLY from served data, scoped TO THE VIEWER: `watched` (the DTO's
`watched: true`) renders a small ✓ mark in the library's pastel accent plus a
dimmed title (~0.55 opacity) and NO progress bar; an in-progress element (a
positive served position on an unwatched item) renders the progress bar as
today; a new element renders today's clean state. Each viewer's served rows
carry that viewer's own state — another user's watch never marks an element.
The SPA SHALL NOT derive watched client-side (a zero `rec_score` is not a
watched signal). The ✓ is a color-change mark — no pill or badge chrome.
Sites: the per-series episode cards and the collection item-flow cards
(MovieCard-hosted), series cards in the collection series grid (SeriesCard;
the series DTO's `watched`), the film/tv item grid's cards (ItemGrid — TV
mode is the same grids under the html.tv CSS layer), and the element page
heading beside the served display name. Continue-rail rows render no mark —
the rail composes at entity grain server-side and never renders a raw watched
progress row: watched elements reach the rail only through that composition
(a caught-up series' anchor card offering its next unwatched episode), and
another user's watch never changes a viewer's rail.

On exactly three mounted surfaces — the collection's item cards
(MovieCard-hosted movie and episode cards in the item flow and the
per-series flow), the film/tv item grid's cards (ItemGrid; TV mode is the
same grids under the html.tv CSS layer), and the element page heading beside
the served display name — the video element's watched affordance SHALL be a
`WatchedToggle` button — a real `<button>`, hence a focus-walker target in
tv mode — rendering a single ✓ glyph. One glyph, never a word: the string
`watched` never renders on a user surface; the state-distinct aria names
"Watched"/"Unwatched" and the progress bar's "<n>% watched" announcement are
the pinned accessibility seam and are untouched. On the two card surfaces
the toggle is a flow child of the card's meta row — a flex row BELOW the
link, inside the card's border box, carrying the meta text and the
in-progress bar with the toggle right-aligned at the row's end (an empty
meta renders the toggle alone at the same slot) — and it sits OUTSIDE the
link (a button never nests inside an anchor); the ⋯ trigger keeps the
top-right corner, its own slot, and its card-action disclosure law
untouched. On the element page heading the toggle stays the inline flow
variant beside the display name. The watched ✓ SHALL be visible at rest on
every pointer class; the unwatched ✓ SHALL be hidden at rest on fine
pointers — revealed by the card's hover/focus-within and by its own keyboard
focus, with pointer events disabled at rest so the invisible slot never
swallows a click — and persistently visible on coarse pointers and in tv
mode; the element page heading is exempt from the hide-at-rest: its ✓ stays
visible at rest in BOTH states — the pastel accent when watched, the muted
ghost when unwatched (today's heading behavior; the `.watched-mark`
precedent). A watched element renders the ✓ in the library's pastel accent,
clickable at rest, and one click writes `{"state": "unwatched"}`; an
unwatched element renders the ✓ as a muted ghost with no pill, badge, or
ring chrome and one click writes `{"state": "watched"}`. The hit twins the
label chip's inline sizing defeated are restored: the toggle measures at
least 28px on fine pointers, at least 40px on coarse pointers, and the tv
clamp twin governs in tv mode. The toggle SHALL NOT trigger the card's
navigation (the click never reaches the card) and SHALL refresh the served
state by invalidating the items/series/progress queries. The in-progress
presentation is unchanged: the progress bar stays, now seated on the card's
meta row beside the toggle. Series cards keep the PASSIVE filled ✓ mark —
the one-press all-episodes bulk toggle is deferred (v1.1). The player's own
completion signal (PUT /progress with `completed: true` at the ended/credits
edges) is untouched by the toggle.

#### Scenario: A finished episode renders watched

- **WHEN** an episode card's served DTO carries `watched: true`
- **THEN** the card renders the pastel-accent ✓ right-aligned on its meta
  row outside the link, the dimmed title, and no progress bar, while an
  in-progress sibling keeps its bar

#### Scenario: The Continue rail hides served-watched rows

- **WHEN** the `/home` response composes a caught-up series — every touched
  progress row ledgered-watched — beside in-progress rows
- **THEN** the Continue rail renders no watched progress row as a resume
  point: the caught-up series surfaces ONE anchor card (series name, artwork,
  its next unwatched episode) with no resume body — a fully-watched series
  still surfaces its next unwatched episode

#### Scenario: Watch state follows the viewer

- **WHEN** user A completes an episode while user B has not started it, and B's browser lists the same series
- **THEN** B's served rows carry no watched flag and no A-position progress bar — the states are per-viewer, never global

#### Scenario: One click toggles the state without navigating

- **WHEN** the operator clicks the ✓ toggle on a watched episode card and
  then on an unwatched sibling
- **THEN** the first click fires the item state write with `unwatched`, the
  second with `watched`, neither click navigates the card, and both surfaces
  re-render from the invalidated items/series/progress queries

#### Scenario: The unwatched affordance is persistent without hover on TV

- **WHEN** tv mode (or any `pointer: coarse` device) renders an unwatched
  card — bare or carrying an in-progress bar — and equally on a fine-pointer
  desktop before any hover or focus
- **THEN** on coarse pointers and in tv mode the ghost ✓ is persistently
  visible with its restored hit twin (at least 40px coarse, the tv clamp in
  tv mode), no hover and no learned gesture required, while on a
  fine-pointer desktop the same card hides the ✓ at rest and reveals it on
  card hover/focus-within or keyboard focus — the disclosure law governs the
  unwatched affordance on fine pointers only, and the ⋯ trigger keeps that
  law for itself on every pointer class

### Requirement: Completion intent writes

The player SHALL set `completed: true` on the progress write at exactly two
edges: the video `ended` edge (beside the auto-next card) and the SkipChip
credits activation (skipping the credits tail jumps to the end and finishes
the episode). No other write path sets the flag.

#### Scenario: Ending the video completes the episode

- **WHEN** playback reaches the native ended edge
- **THEN** the fired progress write carries `completed: true` with the final
  position, whatever fraction the position holds

#### Scenario: Skipping the credits completes the episode

- **WHEN** the credits SkipChip is activated and the playhead jumps past the
  classified credits range to the end
- **THEN** the fired progress write carries `completed: true`

### Requirement: Unified login surface

The SPA's `/login` SHALL be the unified credential entry: username +
password as the PRIMARY flow (posting `POST /api/v1/auth/login` and storing
the session token), the admin-token paste PRESERVED for the operator, and a
pairing link for TVs — the device-pairing deep-link pinning is unchanged.
The SPA SHALL render the flow appropriate to the credential it holds and
never require more than one credential kind at once.

#### Scenario: Password login is primary, paste preserved

- **WHEN** a user opens `/login`, submits username and password, and separately an operator pastes the admin token
- **THEN** the password flow stores a session credential and enters the app, and the paste flow keeps working exactly as today — both land in the same authenticated shell

#### Scenario: TVs keep the pairing entry

- **WHEN** a TV (or a browser following the pairing deep link) opens the SPA with no credential
- **THEN** the pairing entry renders as before — the unified login never displaces the pairing surface

### Requirement: Profile block served identity

The SPA SHALL render the caller's identity from `GET /api/v1/profile` —
display name, role label, groups — in a profile block, and SHALL NOT derive
identity any other way: the `/admin/status` role probe is REMOVED (an
operator surface check is never an identity oracle), and client-side
visibility logic stays absent (hidden = whatever served lists omit).

#### Scenario: The profile block reads the served identity

- **WHEN** a logged-in user loads the app shell
- **THEN** the profile block shows the name, role label, and groups exactly as `/profile` served them, with zero probing of `/admin/status`

#### Scenario: No client-side visibility derivation

- **WHEN** a scoped user's library list omits a library
- **THEN** no SPA code path asks whether the library exists — the omission IS the rendering truth

### Requirement: Per-user viewer preferences

The SPA SHALL read viewer preferences from the served profile document and
write changes through `PUT /api/v1/profile/prefs`: the auto-next playback
flag rides the per-user document (the served toggle edits prefs, not
localStorage); the env watch-defaults remain the fallback for any knob the
document does not override.

#### Scenario: The auto-next toggle persists per user

- **WHEN** a user flips the auto-next toggle off on one device, then loads the SPA on another device
- **THEN** the toggle reads off from the served prefs — the state is the user's, not the browser's

### Requirement: Admin accounts panels

The admin area SHALL gain the accounts panels behind the existing admin
auth: a users panel (create with the first-user notice, role select,
disable, password reset, delete with the last-user guard disabled),
a groups panel (member users, member Collections with display positions,
per-source mute toggles), the device bind affordance on the device list, the
one-shot legacy-row adoption action per user, and a visibility-explain
viewer answering what a named user sees for a named library. The panels
consume only the admin accounts endpoints; no client-side visibility
computation exists.

#### Scenario: The admin composes a group end to end

- **WHEN** the admin creates a group, adds two users, adds two Collections with positions, and mutes one metadata source
- **THEN** the panels persist each edit through the admin endpoints and a member user's listing and chain reflect exactly the composed scope — verified through the explain viewer, never client-side derivation

### Requirement: Title clamp law

Titles on user surfaces SHALL clamp at 2 lines with an ellipsis; the full
name SHALL ride the native `title` attribute on the same element; chrome
(size, layout, hit targets) SHALL never shrink to fit a title — a long name
consumes at most its clamped box and never pushes content down. The law
applies to: the series flow header heading, card titles (the poster-card
`.scard-title` rule in CSS — one point for every card carrying it — and the
inline Tailwind title spans on item cards and episode rows), the element
page heading, and the series flow header's Synopsis description (capped at
2 lines the same way so the header can never tower regardless). Text
smaller than 2 lines renders unchanged; the clamp is pure CSS
(`line-clamp`) with no JS measurement and no font step-down.

#### Scenario: A long series name clamps in the flow header

- **WHEN** a series whose served display name wraps more than two lines is
  opened in the series flow
- **THEN** the header heading renders exactly the clamped 2-line box with an
  ellipsis, the full name sits on the element's native `title` attribute,
  and the episode table below keeps its position

#### Scenario: Card titles never break the card budget

- **WHEN** a grid card's display name is long enough to wrap past two lines
- **THEN** the title clamps at 2 lines with an ellipsis inside the card's
  fixed body box — the card grows no taller and the grid's row rhythm holds

#### Scenario: The flow-header Synopsis caps at the same box

- **WHEN** a series carries a long scraped synopsis in the series flow
  header
- **THEN** the description clamps at 2 lines with an ellipsis and the full
  text rides the native `title` attribute, whatever the header's other
  content does

### Requirement: Honest file-missing playback surface

The item page SHALL treat a playback descriptor whose state reads `missing` (the file-missing answer, `state_reason` `file_missing`) as a not-playable answer rendered honestly: an explicit file-missing banner IN PLACE of the player mount — no video element, no raw-original source, never a spinner, never a codec or decoding claim — carrying NO retry affordance (nothing failed that a retry could fix — the file is gone) and sending no playback-event beacon (no playback is attempted). The banner's wording SHALL derive from the served state value itself, never a client-side guess about why play failed. The client's descriptor type SHALL grow the additive `file_missing` state-reason value as a union member, so the branch is exhaustive and type-checked — never a string cast. Every other descriptor answer — hls, a native direct, `preparing`, `unsupported`, `failed` — SHALL keep today's surface byte-identical: the missing branch adds one state and changes no other.

#### Scenario: Missing file renders the honest banner

- **WHEN** the descriptor for a video item answers state `missing` with `state_reason` `file_missing`
- **THEN** the item page renders the file-missing banner in the player's place — no video element mounts, no retry affordance renders, and no playback event is sent

#### Scenario: Every other answer keeps today's surface

- **WHEN** the descriptor answers hls, a native direct, `preparing`, `unsupported`, or `failed`
- **THEN** the page's player surface is unchanged — the missing state is a new branch, not a rework of the existing ones

### Requirement: Binding options editor

The Plugins surface SHALL offer a per-binding options editor on METADATA
bindings (scanner bindings carry none — the write endpoint refuses them):
a dialog that saves via `PUT /api/v1/admin/modules/{module_id}/sources/{plugin_id}/options`
with body `{"options": {...}}`, replacing exactly that binding's options.
For every secret name in the binding's served `required_secrets` verdicts
the editor SHALL render the verdict beside a WRITE-ONLY input that is never
pre-filled and never displays a stored secret value; the served options omit
secret values entirely (the redaction law), so presence is visible only
through the verdict. The editor SHALL present the non-secret options as
editable words seeded only from string-valued entries; keys the editor does
not present pass through the composed write untouched, and an empty secret
input composes the write WITHOUT that key — clearing the stored value under
the endpoint's whole-replacement contract, stated in plain words beside the
input. A successful `204` SHALL close the dialog and re-read the aggregate
so the verdicts and badges update from the server (the surface never
re-derives them); canonical errors — `404` unknown module, `400` unbound
plugin or malformed body, `503` unwired closure — SHALL surface inline in
the dialog without auto-retry, leaving it open. The mutation SHALL NOT
auto-retry.

#### Scenario: A saved secret re-reads from the server

- **WHEN** the operator enters the missing secret value for a binding whose
  verdict reads provided false and saves, and the endpoint answers `204`
- **THEN** the dialog closes, the aggregate re-reads, and the binding's
  verdict and badge update from the served data — the composed body carried
  the non-secret options plus the entered value, and no stored value was
  ever displayed on the way

#### Scenario: Secrets stay write-only

- **WHEN** the editor opens on a binding whose secret verdict reads provided
  true
- **THEN** the secret input renders EMPTY beside the provided verdict — the
  stored value is never displayed or pre-filled, and the plain-words copy
  states that an empty input clears the stored value on save

#### Scenario: Replace semantics preserve unpresented keys

- **WHEN** the operator edits a recognized option and saves while other
  non-secret keys (including non-string and vocabulary-unknown ones) sit in
  the served options
- **THEN** the composed `{"options": {...}}` body carries the served
  non-secret keys — the edited entry as entered, every untouched key
  byte-identical — plus only the non-empty secret inputs

#### Scenario: Canonical refusals surface inline without auto-retry

- **WHEN** the write answers `404` (unknown module), `400` (unbound plugin
  or malformed body), or `503` (unwired closure)
- **THEN** the canonical error surfaces inline in the dialog, the dialog
  stays open for correction, and the mutation does not auto-retry
