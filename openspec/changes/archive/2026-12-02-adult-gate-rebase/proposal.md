# Proposal

## Why

The adult-collection gate needs a per-library visibility floor, and the L6 accounts work changed the ground it stands on: every gated read already rides a resolved `access.Viewer` visible-set instead of literal-true scopes and trailing booleans. Re-basing the gate onto that mechanism delivers admin-only restricted-library visibility with one column, two resolution-site terms, and zero boolean plumbing — instead of the obsolete 17-gated-reads / 78-call-site sweep the pre-accounts draft planned.

## What Changes

- A per-library `restricted` flag (additive `libraries.restricted` column, dual-site migration: CREATE TABLE + `ensureColumn` ALTER) marks adult-content libraries; photo and video libraries gate identically.
- Default visibility: only admin sees restricted libraries at all — restricted ≡ unknown (404, never 403) across listing, items, series, facets, search, home, playback, artwork, progress, recommendations, and relay claims (vanish-never-locked).
- The floor composes at exactly TWO resolution sites: a `NOT restricted` term inside the user-principal set query (`identity.ResolveViewer`'s libraries join) and the legacy-device clause realized as a set-valued `access.LegacyDevice(visibleLibraryIDs)` fed by a new `identity.ResolveDeviceViewer` — no boolean visibility parameter anywhere (the spec-foreclosed trailing `allowRestricted bool` SHALL NOT land).
- Relay claim pool amendment (R2 — the change's ONE store-SQL change): restricted-library enrich jobs are claimable only by Admin-scope claimants, and identify-search jobs (`library_id = 0`) become Admin-scope-only — the `= 0` disjunct drops for non-Admin claimants (the descriptor bytes carry the query text and device browsers run relay loops).
- nil-Identity fail-closed ruling (R3): with no identity service, the admin principal keeps `Admin()` and every non-admin principal resolves to the zero Viewer.
- Legacy-mode ruling (b): the floor is UNCONDITIONAL — device viewers resolve non-restricted sets in both modes; the byte-identity of the legacy clause is surrendered exactly where the accounts commitment names it.
- The toggle rides `PATCH /api/v1/libraries/{id}` (admin-only, optional `restricted` field, COALESCE) plus a SPA per-library switch on the admin Collections panel; a flip changes visibility live on the next request (sets resolve per request, no restart).
- Visibility-explain floor-reason contract (R4): the grant walk runs on invisible-but-EXISTING libraries, reporting granting groups plus a restricted-floor marker (today the walk is skipped when invisible, so a granted-but-restricted library would falsely answer "no group carries it").
- Out of scope: adult plugins (separate ext repo, shipped), performer entity, any adult-access grant lift mechanism (deliberate future change — normal membership never lifts the floor by accident).

## Capabilities

### New Capabilities

(none — every delta amends an existing capability)

### Modified Capabilities

- `accounts`: the floor commitment realized (two resolution sites, set-valued legacy clause, nil-Identity zero-Viewer arm); legacy-mode scenario amended (the restricted exception); "Legacy principals keep see-all" amended to the non-restricted see-all (R5); the device-bind unbind residual resolves; the visibility-explain floor-reason contract (R4).
- `device-pairing`: the two see-all phrases amended (R5 — they pin the opposite today): client-role tokens never see restricted, pinned at authN.
- `client-relayed-fetch`: claim pool floor + search-job Admin-scope ruling (R2); the give-up scenario corrected to the failed-only rounds truth; the starvation mechanism text corrected (R1) and the enqueue-side round counter/dedup seeded as a named relay follow-up.
- `web-ui`: libraries PATCH carries the optional `restricted` field; the admin edit overlay gains the per-library Restricted switch; the list endpoint DTO gains the additive field.
- `scan-library`: library model + PATCH gain the flag; the restricted ≡ unknown law for listing/summary/folders/items answers; internal System-scope processing unaffected.
- `serial-library`: series reads compose the floor (one amendment over the existing viewer-scoped requirement).
- `playback-progress`: floor composition on reads and writes + the unbound-device ledger slot-0 alignment (the deliberate spec alignment).
- `media-serving`: media 404 for restricted items; the pre-flip media-token and pre-learned art-oid residuals named.
- `recommendation-sorting`: filtered composition on scored surfaces; the global tag-weight residual (order may nudge, never content).
- `artwork`: composition hiding for restricted libraries; the pre-known-oid residual.
- `home-continue`: the rail omits restricted rows (serve-time filter over the post-floor set; the shared/full index law unchanged).
- `global-search`: hits in restricted libraries drop at serve; the shared/full index law unchanged.
- `library-facets`: facet counts sum over non-restricted sets; a restricted-only genre yields no chip.
- `android-tv-client`: restricted libraries never render on the paired TV (device-principal law, client-side consequence).
- `watch-scan`: fsnotify rescans of restricted libraries proceed server-side (System scope), unaffected by any viewer.

## Impact

- **Store** (`internal/store`): `libraries.restricted` column (CREATE TABLE beside `streams_enabled` + `ensureLibrariesRestricted` guarded ALTER); `Library.Restricted`; `ListLibraries`/`GetLibrary` SELECT + scan lists; `UpdateLibrary` gains a `restricted *bool` COALESCE param; `relayClaimWhere` non-Admin branch amendment.
- **Identity** (`internal/identity`): `ResolveViewer` join gains the floor term; new `ResolveDeviceViewer`.
- **Access** (`internal/access`): `LegacyDevice` becomes set-valued (signature change; exactly two call sites, both in `internal/api/viewer.go`, re-pointed).
- **API** (`internal/api`): resolution arms + nil-Identity arm, PATCH handler field, DTO field, swag annotations.
- **Web** (`web/src`): `api.ts updateLibrary`, the per-library Restricted switch on the admin Collections panel; contract + dist regen via `PATH="$HOME/go/bin:$PATH" make web-build` (swag writes `internal/web/api/openapi.{json,yaml}`).
- **Itests** (`internal/itest`): the AC matrix extends the `acMatrix*` harness over the real pairing flow (admin / user session / unbound device / bound device / zero-user legacy legs).
- **Zero churn by construction**: every internal control-plane caller already constructs `access.System()` explicitly — scan, enrich, watch-scan, recs learning, art settle keep seeing restricted libraries with no edits; `System()` is untouched.
