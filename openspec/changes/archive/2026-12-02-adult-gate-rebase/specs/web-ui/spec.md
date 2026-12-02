# Spec Delta

## MODIFIED Requirements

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
