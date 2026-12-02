# Spec Delta

## MODIFIED Requirements

### Requirement: Client-role authentication for devices

`authMiddleware` SHALL resolve a bearer credential that misses the admin
compare against the unified credentials store (`kind='device'` — the
post-migration mint target, seeded by the one-time guarded copy from the
dormant `device_tokens` table); a hit SHALL mint `Principal{Role:
RoleClient}` carrying the device's resolved Viewer: a device bound to a user
resolves THAT user's Viewer, an unbound device resolves the legacy device
Viewer as a RESOLVED SET — the non-restricted see-all (a client-role token
NEVER sees restricted libraries, pinned at authN in both legacy and account
modes; restricted ≡ unknown on every device surface). A device
token SHALL be accepted by the browse route group (playback, progress,
libraries/items/series views) and SHALL be rejected with 403 on every admin
route; a credential matching neither the admin token nor any credentials row
SHALL be rejected with 401. Handlers SHALL NOT fork on role; the route group
remains the only authZ gate.

#### Scenario: Device token plays
- **WHEN** a device token calls `GET /api/v1/items/{id}/playback` (or another browse route)
- **THEN** the call succeeds under `RoleClient`

#### Scenario: Device token cannot administer
- **WHEN** a device token calls an admin route (e.g. `POST /api/v1/libraries`)
- **THEN** the call is rejected with 403

#### Scenario: Garbage token is unauthenticated
- **WHEN** a request carries a bearer credential that matches neither the admin token nor any credentials row
- **THEN** the request is rejected with 401 before any handler runs

#### Scenario: A bound device sees its user's scope

- **WHEN** a device bound to a user whose groups carry two libraries calls `GET /api/v1/libraries`
- **THEN** the listing contains exactly those two libraries — the device rides the bound user's post-floor Viewer; an unbound device on the same server still lists every NON-RESTRICTED library (restricted ≡ unknown, never a locked marker)

#### Scenario: An unbound device never sees restricted

- **WHEN** an unbound device token lists libraries on a server holding a restricted library, in legacy mode (zero users) and in account mode alike
- **THEN** the restricted library is absent in both modes — the device resolves the non-restricted set at authN, and its direct routes answer the unknown-404 family
