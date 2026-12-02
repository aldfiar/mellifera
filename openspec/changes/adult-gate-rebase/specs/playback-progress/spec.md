# Spec Delta

## MODIFIED Requirements

### Requirement: Progress write endpoint

The API SHALL expose `PUT /api/v1/progress/{item_id}` (browse role group —
admin+client) accepting `{"position_seconds": <integer >= 0>}`: a valid body
against a known, VISIBLE item upserts the row into the CALLER'S slot and
returns 200 `{item_id, position_seconds, updated_at}`; a negative or
non-integer value or a non-canonical body SHALL be 400 `bad_request`; an
unknown OR INVISIBLE item SHALL be 404 `not_found` (hidden ≡ unknown; a
restricted library's item is invisible to every non-admin caller — the floor
composes before this route, while an admin's write still lands in the legacy
slot). The
endpoint SHALL NOT be retried automatically. After a successful
`PutProgress` — after the response-relevant store call, before the response
is written — the handler SHALL invoke a nil-safe
`Deps.OnProgress(ctx, itemID, position, completed)` closure (the LIVE
4-arg signature incl. the watched-states `completed` flag; an
anti-corruption seam mirroring `Deps.Scan`/`Status`/`Play`;
`internal/api` SHALL NOT import `internal/plugin` or `internal/enrich`);
a nil closure SHALL be a no-op and existing responses SHALL be unchanged.
The request context SHALL carry the caller's Viewer (resolved ONCE per
request; the viewer-carrier pair `WithViewer`/`FromContext` lives in the
access package, and the api layer is the only production stasher), so the
cmd-side closure legs — the completion detector included — receive the
writing viewer with NO signature change. The handler SHALL pass the caller's
Viewer — the write lands in the caller's own slot, never another user's. The
unbound device's ledger reads and writes land in the legacy slot (`user_id`
0): pre-floor an unbound device read ALL slots on multi-user servers (its
viewer carried the Admin flag); the set-valued device viewer narrows it to
its own slot — the deliberate alignment to the accounts spec's legacy-slot
law.

#### Scenario: Write position for a known item

- **WHEN** `PUT /api/v1/progress/{item_id}` is called with `{"position_seconds": 3720}` for an existing item
- **THEN** the response is 200 with the stored position and stamp; a follow-up write of `-5` is 400 and leaves the stored value untouched

<!-- wf:probe id=25e5e695d3472138 -->
```bash
set -e
grep -q '/progress/' internal/api/router.go
go test ./internal/api -run TestProgressPut
```
<!-- /wf:probe -->

#### Scenario: The OnProgress seam fires after a saved write and is nil-safe

- **WHEN** a valid `PUT /api/v1/progress/{item_id}` lands with the `OnProgress` closure wired, and again with the closure left nil
- **THEN** the wired closure receives exactly the saved write's item id, position, and completed flag — after the store upsert, before the response — both requests return the same 200 body, and the nil closure is a silent no-op

<!-- wf:probe id=1608b918d4ca992a -->
```bash
set -e
go test ./internal/api -run TestProgressOnProgress
```
<!-- /wf:probe -->

#### Scenario: The write lands in the caller's own slot

- **WHEN** user A and user B PUT different positions for the same item, then each GETs the item's progress
- **THEN** each reads back exactly the position they wrote — one item, two independent slots, neither viewer observing the other's row

#### Scenario: An invisible item answers unknown

- **WHEN** a scoped user PUTs progress for an item inside a library their groups do not carry
- **THEN** the answer is 404 `not_found` — identical to the unknown-item answer, with no row written

#### Scenario: A restricted item's progress answers unknown and the device reads its own slot

- **WHEN** a non-admin principal PUTs progress for an item inside a restricted library, and an unbound device GETs the progress listing on a multi-user server
- **THEN** the PUT answers 404 `not_found` with no row written (the admin's PUT stays 200 into the legacy slot), and the device's listing carries only the legacy slot's rows — never another user's

### Requirement: Progress read endpoints

The API SHALL expose `GET /api/v1/progress` (browse role group) returning
`{items:[{item_id, position_seconds, updated_at, rec_score?}]}` — THE
CALLER'S rows with `position_seconds > 0` joined to existing, VISIBLE,
NON-DELETED items, ordered by `rec_score` descending then `updated_at`
descending by default, with `sort=recent` restoring pure `updated_at`
descending order, limited by `limit` (default 20, max 100, non-integer → 400)
— and `GET /api/v1/progress/{item_id}` returning the caller's single record
or 404 `not_found` when absent (or the item is gone, tombstoned, or
invisible — a restricted library's items are invisible to every non-admin
caller: the floor rides the same visible set). Every read SHALL be
viewer-scoped (the caller's own slot) AND
visibility-conjunct in SQL BEFORE the limit window (no short pages).
`rec_score` SHALL be the entity's recommendation score (recommendation-sorting
capability) carried additively, omitted when scoring is not computable. Reads
SHALL NOT require or imply playback capability. A tombstoned item's rows SHALL
drop from the served reads while REMAINING stored — retained for identity
adoption and audit, never deleted; while tombstoned, the progress feeds no
served read and no scoring input (the shipped non-deleted joins), and adoption
re-keys the state onto a live identity match within one rescan.

#### Scenario: Recent progress list

- **WHEN** three items hold positive positions and `GET /api/v1/progress` is called
- **THEN** the response lists exactly those items scored-first with recency
  as the tiebreak, `sort=recent` lists them newest-first, an item without a
  record is absent from the list and yields 404 on its single-item route,
  and `limit=abc` is 400

#### Scenario: Continue rows follow the viewer

- **WHEN** user A holds an in-progress row on item X and user B has never touched X, and B calls `GET /api/v1/progress`
- **THEN** B's listing omits X entirely — A's position never surfaces in B's Continue rows, and B's own in-progress items still list

#### Scenario: Visibility filters before the limit window

- **WHEN** a scoped user holds many progress rows, several inside libraries their groups do not carry, and requests `GET /api/v1/progress?limit=5`
- **THEN** the served page holds 5 VISIBLE rows — the invisible rows are filtered in SQL before the limit is applied, never as a post-page shave

#### Scenario: A tombstoned item's progress stops serving but survives

- **WHEN** an item's row advances to `deleted` while its positive progress row remains stored, and the caller fetches the listing and the single-item route
- **THEN** the row is absent from the served listing while the stored row remains untouched in storage — retained for identity adoption and audit; while tombstoned it feeds no served read and no scoring input, and adoption re-keys it onto a live identity match within one rescan — and the single-item route answers 404 `not_found`

#### Scenario: A restricted item's row stops serving the moment the flag lands

- **WHEN** a viewer holds a positive progress row inside a library that flips restricted, and fetches the listing and the single-item route
- **THEN** the row is absent from the served page (filtered before the limit window) and the single route answers 404 `not_found` — the same one-request staleness semantics as a grant revocation, no restart needed
